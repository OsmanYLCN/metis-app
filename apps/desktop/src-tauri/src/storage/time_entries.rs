use super::{connect,inbox,planning,sqlite::{Connection,Transaction},tasks::{TaskError,TaskOwner}};
use serde::{Deserialize,Serialize};
use std::path::Path;

#[derive(Debug,Deserialize,Serialize,PartialEq)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Entry {
    id:String, day:String, seconds:u32, mode:String, task_id:String, project_id:String, label:String,
}
impl Entry {
    fn valid(&self)->bool {
        planning::id(&self.id) && inbox::valid_day(&self.day) && (1..=86400).contains(&self.seconds)
        && matches!(self.mode.as_str(),"manual"|"focus"|"watch"|"countdown")
        && [&self.task_id,&self.project_id].iter().all(|id|id.is_empty()||planning::id(id))
        && !self.label.trim().is_empty() && self.label.chars().count()<=200 && !self.label.chars().any(char::is_control)
    }
}

pub(super) fn read(db:&Connection,o:&TaskOwner)->Result<Vec<Entry>,TaskError>{
    db.query("SELECT id,payload FROM time_entries WHERE project_ref=?1 AND user_id=?2 ORDER BY rowid DESC",&[&o.project_ref,&o.user_id])?
        .into_iter().map(|row|{
            let entry:Entry=serde_json::from_str(&row[1]).map_err(|_|TaskError::InvalidInput)?;
            if !entry.valid()||entry.id!=row[0]{return Err(TaskError::InvalidInput)}
            Ok(entry)
        }).collect()
}

pub fn run(path:&Path,o:&TaskOwner,entry:Option<Entry>,remove:Option<String>)->Result<Vec<Entry>,TaskError>{
    o.validate()?;
    let (db,_)=connect(path)?;
    let tx=Transaction::begin(&db)?;
    if let Some(e)=entry {
        if !e.valid()||remove.is_some(){return Err(TaskError::InvalidInput)}
        let json=serde_json::to_string(&e).map_err(|_|TaskError::InvalidInput)?;
        let params=[o.project_ref.as_str(),o.user_id.as_str(),e.id.as_str()];
        let old=db.query("SELECT payload FROM time_entries WHERE project_ref=?1 AND user_id=?2 AND id=?3",&params)?;
        if let Some(row)=old.first(){
            if row[0]!=json{return Err(TaskError::Conflict)}
        }else{
            for (key,sql) in [
                (&e.task_id,"SELECT id FROM tasks WHERE project_ref=?1 AND user_id=?2 AND id=?3"),
                (&e.project_id,"SELECT id FROM workspace_entries WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND kind='project'")
            ]{
                if !key.is_empty()&&db.query(sql,&[&o.project_ref,&o.user_id,key])?.is_empty(){return Err(TaskError::NotFound)}
            }
            db.query("INSERT INTO time_entries VALUES(?1,?2,?3,?4)",&[&o.project_ref,&o.user_id,&e.id,&json])?;
        }
    }else if let Some(id)=remove{
        if !planning::id(&id){return Err(TaskError::InvalidInput)}
        db.query("DELETE FROM time_entries WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,&id])?;
    }
    let entries=read(&db,o)?;
    tx.commit()?;
    Ok(entries)
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]
    fn c2_duration_retry_and_account_scope(){
        let path=std::env::temp_dir().join(format!("metis-time-{}-{:?}.sqlite3",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        let owner=TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()};
        let other=TaskOwner{project_ref:"test-project".into(),user_id:"22222222-2222-4222-8222-222222222222".into()};
        let entry=|seconds|Entry{id:"a".repeat(32),day:"2026-12-15".into(),mode:"watch".into(),seconds,project_id:String::new(),task_id:String::new(),label:"Test".into()};
        assert!(run(&path,&owner,Some(entry(0)),None).is_err());
        for _ in 0..2{assert_eq!(run(&path,&owner,Some(entry(60)),None).unwrap().len(),1)}
        assert!(run(&path,&owner,Some(entry(61)),None).is_err());
        assert!(run(&path,&other,None,Some(entry(60).id)).unwrap().is_empty());
        let (db,_)=connect(&path).unwrap();
        let snap=super::super::backup::collect(&db,&owner).unwrap();
        assert_eq!(snap.tables.last().unwrap().len(),1);
        assert!(run(&path,&owner,None,Some(entry(60).id)).unwrap().is_empty());
        drop(db);
        let _=std::fs::remove_file(path);
    }
}
