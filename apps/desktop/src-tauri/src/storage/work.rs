
#[derive(Clone,Serialize,Deserialize,PartialEq,Debug)]
#[serde(deny_unknown_fields)]
pub struct Step { pub title:String, pub done:bool }

#[derive(Clone,Serialize,Deserialize,PartialEq,Debug)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct TaskPlan {
    pub start_date:String, pub status:String, pub group:String,
    pub checklist:Vec<Step>, pub attachments:Vec<String>,
}
impl TaskPlan {
    fn valid(&self)->bool {
        (self.start_date.is_empty() || inbox::valid_day(&self.start_date))
        && [&self.status,&self.group].iter().all(|s|text(s,60,true,false)&&s.trim()==s.as_str())
        && self.checklist.len()<=100 && self.checklist.iter().all(|c|text(&c.title,200,false,false))
        && self.attachments.len()<=20 && self.attachments.iter().all(|i|id(i)) && unique(self.attachments.iter().cloned())
    }
}

#[derive(Deserialize,PartialEq)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Schedule { project_id:String,due_date:String,priority:u8 }
#[derive(Deserialize)]
pub struct Reschedule { before:Schedule,after:Schedule }

fn schedule(db:&Connection,o:&TaskOwner,key:&str)->Result<Schedule,TaskError>{
    let rows=db.query("SELECT COALESCE(project_id,''),COALESCE(due_date,''),priority FROM task_attributes WHERE project_ref=?1 AND user_id=?2 AND task_id=?3",&[&o.project_ref,&o.user_id,key])?;
    Ok(match rows.first(){
        Some(r)=>Schedule{project_id:r[0].clone(),due_date:r[1].clone(),priority:r[2].parse().map_err(|_|bad())?},
        None=>Schedule{project_id:String::new(),due_date:String::new(),priority:0}
    })
}

// Work metadata shares the source record's cloud revision. No separate sync journal.
use super::{connect, sqlite::{Connection,Transaction}, tasks::{TaskOwner,TaskError}, inbox};
use serde::{Serialize,Deserialize};
use serde_json::{Value,json};
use std::{path::Path,collections::HashSet};

#[derive(Clone,Serialize,Deserialize,PartialEq,Debug)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Field {pub id:String,pub label:String,pub kind:String,pub value:String}
#[derive(Clone,Serialize,Deserialize,PartialEq,Debug)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Milestone {pub id:String,pub title:String,pub due_date:Option<String>,pub completed:bool}
#[derive(Clone,Serialize,Deserialize,PartialEq,Debug)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Link {pub kind:String,pub id:String}
#[derive(Clone,Serialize,Deserialize,PartialEq,Debug)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Work {
 pub description:String,pub stage:String,pub parent_id:Option<String>,pub dependencies:Vec<String>,
 pub labels:Vec<String>,pub fields:Vec<Field>,pub milestones:Vec<Milestone>,pub links:Vec<Link>,
 pub lifecycle:String,pub estimate_minutes:u32,
 #[serde(default,skip_serializing_if="Option::is_none")] pub task_plan:Option<TaskPlan>,
}
impl Default for Work {fn default()->Self {Self{description:String::new(),stage:"todo".into(),parent_id:None,dependencies:vec![],labels:vec![],fields:vec![],milestones:vec![],links:vec![],lifecycle:"active".into(),estimate_minutes:0,task_plan:None}}}
pub(super) fn empty()->Value{json!(Work::default())}
fn bad()->TaskError{TaskError::InvalidInput}
fn id(s:&str)->bool{s.len()==32&&s!="0".repeat(32)&&s.bytes().all(|b|b.is_ascii_digit()||(b'a'..=b'f').contains(&b))}
fn text(s:&str,max:usize,blank:bool,multi:bool)->bool{(blank||!s.trim().is_empty())&&s.chars().count()<=max&&!s.chars().any(|c|c.is_control()&&!(multi&&matches!(c,'\n'|'\r'|'\t')))}
fn unique(v:impl Iterator<Item=String>)->bool{let mut seen=HashSet::new();v.into_iter().all(|s|seen.insert(s))}
pub(super) fn parse(kind:&str,p:&Value)->Result<Work,TaskError>{
 if p.to_string().len()>30000{return Err(bad())}
 let w:Work=serde_json::from_value(p.clone()).map_err(|_|bad())?;
 if p.get("taskPlan").is_some() && (kind!="task" || w.task_plan.as_ref().is_none_or(|v|!v.valid())){return Err(bad())}
 if !matches!(kind,"task"|"project")||!text(&w.description,10000,true,true)||!matches!(w.stage.as_str(),"todo"|"doing"|"blocked")
 ||!matches!(w.lifecycle.as_str(),"active"|"archived"|"trashed")||w.estimate_minutes>525600
 ||w.parent_id.as_ref().is_some_and(|s|!id(s))||w.dependencies.len()>50||w.dependencies.iter().any(|s|!id(s))||!unique(w.dependencies.iter().cloned())
 ||w.labels.len()>20||w.labels.iter().any(|s|s.trim()!=s||!text(s,40,false,false))||!unique(w.labels.iter().map(|s|s.to_lowercase()))
 ||w.fields.len()>30||!unique(w.fields.iter().map(|f|f.id.clone()))||!unique(w.fields.iter().map(|f|f.label.to_lowercase()))
 ||w.milestones.len()>50||!unique(w.milestones.iter().map(|m|m.id.clone()))
 ||w.links.len()>50||!unique(w.links.iter().map(|l|format!("{}:{}",l.kind,l.id)))
 ||(kind=="project"&&(w.parent_id.is_some()||!w.dependencies.is_empty()||w.stage!="todo"))
 ||(kind=="task"&&!w.milestones.is_empty()){return Err(bad())}
 for f in &w.fields {if !id(&f.id)||!text(&f.label,60,false,false)||!text(&f.value,500,true,false)||!match f.kind.as_str(){"text"=>true,"number"=>f.value.is_empty()||f.value.parse::<f64>().is_ok_and(|n|n.is_finite()&&n.abs()<=1e15),"date"=>f.value.is_empty()||super::inbox::valid_day(&f.value),"checkbox"=>matches!(f.value.as_str(),"true"|"false"),_=>false}{return Err(bad())}}
 for m in &w.milestones {if !id(&m.id)||!text(&m.title,200,false,false)||m.due_date.as_ref().is_some_and(|d|!super::inbox::valid_day(d)){return Err(bad())}}
 for l in &w.links {if !id(&l.id)||!matches!(l.kind.as_str(),"task"|"project"|"note"|"goal"|"event"|"finance"){return Err(bad())}}
 Ok(w)
}
pub(super) fn value(db:&Connection,o:&TaskOwner,kind:&str,key:&str)->Result<Value,TaskError>{
 let rows=db.query("SELECT payload FROM work_details WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND id=?4",&[&o.project_ref,&o.user_id,kind,key])?;
 if let Some(r)=rows.first(){let p:Value=serde_json::from_str(&r[0]).map_err(|_|bad())?;parse(kind,&p)?;Ok(p)}else{Ok(empty())}
}
fn source(db:&Connection,o:&TaskOwner,kind:&str,key:&str)->Result<Option<String>,TaskError>{
 let sql=match kind {"task"=>"SELECT title FROM tasks WHERE project_ref=?1 AND user_id=?2 AND id=?3","project"=>"SELECT title FROM workspace_entries WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND kind='project'","note"=>"SELECT title FROM workspace_entries WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND kind='note'","goal"=>"SELECT title FROM goals WHERE project_ref=?1 AND user_id=?2 AND id=?3","event"=>"SELECT title FROM calendar_events WHERE project_ref=?1 AND user_id=?2 AND id=?3","finance"=>"SELECT title FROM finance_entries WHERE project_ref=?1 AND user_id=?2 AND id=?3",_=>return Err(bad())};
 Ok(db.query(sql,&[&o.project_ref,&o.user_id,key])?.first().map(|r|r[0].clone()))
}
// Validate each directed graph independently. Following both relations could prohibit valid parent/dependency use.
fn acyclic(db:&Connection,o:&TaskOwner,key:&str,w:&Work,parent:bool)->Result<(),TaskError>{
 let mut todo=if parent {w.parent_id.iter().cloned().collect()}else{w.dependencies.clone()};let mut seen=HashSet::new();
 while let Some(next)=todo.pop(){if next==key{return Err(bad())}if !seen.insert(next.clone()){continue}if seen.len()>20000{return Err(bad())}
  let child=parse("task",&value(db,o,"task",&next)?)?;
  if parent{todo.extend(child.parent_id)}else{todo.extend(child.dependencies)}
 }Ok(())
}
pub(super) fn check_refs(db:&Connection,o:&TaskOwner,kind:&str,key:&str,w:&Work,strict:bool)->Result<(),TaskError>{
 for target in w.parent_id.iter().chain(w.dependencies.iter()) {
  if target==key{return Err(bad())}if strict&&source(db,o,"task",target)?.is_none(){return Err(TaskError::NotFound)}
 }
 for l in &w.links {if l.kind==kind&&l.id==key{return Err(bad())}if strict&&source(db,o,&l.kind,&l.id)?.is_none(){return Err(TaskError::NotFound)}}
 if kind=="task" {acyclic(db,o,key,w,true)?;acyclic(db,o,key,w,false)?;}
 Ok(())
}
pub(super) fn put(db:&Connection,o:&TaskOwner,kind:&str,key:&str,p:&Value,strict:bool)->Result<(),TaskError>{
 let w=parse(kind,p)?;check_refs(db,o,kind,key,&w,strict)?;
 let old=value(db,o,kind,key)?;if old==*p{return Ok(())}
 db.query("INSERT INTO work_details(project_ref,user_id,kind,id,payload,revision,lifecycle,stage,parent_id) VALUES(?1,?2,?3,?4,?5,1,?6,?7,?8) ON CONFLICT(project_ref,user_id,kind,id) DO UPDATE SET payload=excluded.payload,revision=work_details.revision+1,lifecycle=excluded.lifecycle,stage=excluded.stage,parent_id=excluded.parent_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')",&[&o.project_ref,&o.user_id,kind,key,&p.to_string(),&w.lifecycle,&w.stage,w.parent_id.as_deref().unwrap_or("")])?;
 let fields=["description","stage","parentId","dependencies","labels","fields","milestones","links","lifecycle","estimateMinutes","taskPlan"].into_iter().filter(|k|old[*k]!=p[*k]).collect::<Vec<_>>().join(",");
 db.query("INSERT INTO work_history(project_ref,user_id,kind,record_id,action,summary) VALUES(?1,?2,?3,?4,'details',?5)",&[&o.project_ref,&o.user_id,kind,key,&fields])?;Ok(())
}
// Parent, inherited project, task and durable create request commit together.
pub fn create_child(path:&Path,o:&TaskOwner,parent:&str,key:&str,title:&str)->Result<(),TaskError>{
 o.validate()?;let title=title.trim();if !id(parent)||!id(key)||parent==key||!text(title,200,false,false){return Err(bad())}
 let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 if source(&db,o,"task",parent)?.is_none(){return Err(TaskError::NotFound)}
 if value(&db,o,"task",parent)?["lifecycle"]!="active"{return Err(TaskError::Conflict)}
 let existing=db.query("SELECT title,project_ref,user_id FROM tasks WHERE id=?1",&[key])?;
 if let Some(row)=existing.first(){
  if row[0]!=title||row[1]!=o.project_ref||row[2]!=o.user_id||value(&db,o,"task",key)?["parentId"]!=parent{return Err(TaskError::Conflict)}
  tx.commit()?;return Ok(())
 }
 db.query("INSERT INTO tasks(id,project_ref,user_id,title) VALUES(?1,?2,?3,?4)",&[key,&o.project_ref,&o.user_id,title])?;
 db.query("INSERT INTO task_outbox(project_ref,user_id,operation_id,task_id,kind,expected_revision,title) VALUES(?1,?2,?3,?3,'create',0,?4)",&[&o.project_ref,&o.user_id,key,title])?;
 db.query("INSERT INTO task_attributes(task_id,project_ref,user_id,project_id,due_date,priority) SELECT ?1,?2,?3,project_id,NULL,0 FROM task_attributes WHERE task_id=?4 AND project_ref=?2 AND user_id=?3",&[key,&o.project_ref,&o.user_id,parent])?;
 let mut work=empty();work["parentId"]=json!(parent);put(&db,o,"task",key,&work,true)?;
 tx.commit()?;Ok(())
}
// Freeze only after linked records exist remotely; local-only targets remain safely pending.
pub(super) fn cloud_refs(db:&Connection,o:&TaskOwner,kind:&str,p:&Value)->Result<(),TaskError>{
 let w=parse(kind,p)?;
 for (k,id) in w.parent_id.iter().chain(w.dependencies.iter()).map(|id|("task",id)).chain(w.links.iter().map(|l|(l.kind.as_str(),&l.id))){
  if k=="task" {if super::outbox::latest_revision(db,o,id)?.is_none(){return Err(TaskError::Conflict)}
   let rows=db.query("SELECT snapshot FROM cloud_bindings WHERE project_ref=?1 AND user_id=?2 AND entity='task' AND id=?3",&[&o.project_ref,&o.user_id,id])?;
   if let Some(row)=rows.first(){let s:Value=serde_json::from_str(&row[0]).map_err(|_|bad())?;if !s["deletedAt"].is_null(){return Err(TaskError::Conflict)}}}else{
   let rows=db.query("SELECT snapshot FROM cloud_bindings WHERE project_ref=?1 AND user_id=?2 AND entity=?3 AND id=?4",&[&o.project_ref,&o.user_id,k,id])?;
   let v:Value=serde_json::from_str(&rows.first().ok_or(TaskError::Conflict)?[0]).map_err(|_|bad())?;
   if !v["deletedAt"].is_null(){return Err(TaskError::Conflict)}
  }
 }Ok(())
}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Detail{pub work:Value,pub digest:String,pub history:Vec<Value>,pub related:Vec<Value>}
pub fn get(path:&Path,o:&TaskOwner,kind:&str,key:&str)->Result<Detail,TaskError>{
 o.validate()?;if !id(key)||!matches!(kind,"task"|"project"){return Err(bad())}let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 if source(&db,o,kind,key)?.is_none(){return Err(TaskError::NotFound)}
 let p=value(&db,o,kind,key)?;let w=parse(kind,&p)?;let mut related=vec![];
 for (relation,k,i) in w.parent_id.iter().map(|i|("parent","task",i)).chain(w.dependencies.iter().map(|i|("dependency","task",i))).chain(w.links.iter().map(|l|("link",l.kind.as_str(),&l.id))){
  let title=source(&db,o,k,i)?;let completed=if k=="task"{db.query("SELECT completed FROM tasks WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,i])?.first().is_some_and(|r|r[0]=="1")}else{false};
  related.push(json!({"relation":relation,"kind":k,"id":i,"title":title,"completed":completed}));
 }
 if kind=="task"{for r in db.query("SELECT t.id,t.title,t.completed FROM tasks t JOIN work_details w ON w.project_ref=t.project_ref AND w.user_id=t.user_id AND w.kind='task' AND w.id=t.id WHERE t.project_ref=?1 AND t.user_id=?2 AND w.parent_id=?3 ORDER BY t.created_at LIMIT 201",&[&o.project_ref,&o.user_id,key])?{related.push(json!({"relation":"child","kind":"task","id":r[0],"title":r[1],"completed":r[2]=="1"}));}}

 if kind=="task" {
   for r in db.query("SELECT e.id,e.title,e.event_date,e.start_time FROM calendar_events e JOIN planning_details p ON p.project_ref=e.project_ref AND p.user_id=e.user_id AND p.kind='event' AND p.id=e.id WHERE e.project_ref=?1 AND e.user_id=?2 AND json_extract(p.payload,'$.taskId')=?3 AND json_extract(p.payload,'$.category')='reminder' ORDER BY e.event_date,e.start_time",&[&o.project_ref,&o.user_id,key])?{
      related.push(json!({"relation":"reminder","kind":"event","id":r[0],"title":r[1],"date":r[2],"time":r[3],"completed":false}));
   }
 }
 let history=db.query("SELECT action,summary,created_at FROM work_history WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND record_id=?4 ORDER BY created_at DESC,rowid DESC LIMIT 50",&[&o.project_ref,&o.user_id,kind,key])?.into_iter().map(|r|json!({"action":r[0],"summary":r[1],"at":r[2]})).collect();
 let result=Detail{digest:inbox::digest(&p)?,work:p,history,related};tx.commit()?;Ok(result)
}
pub fn save(path:&Path,o:&TaskOwner,kind:&str,key:&str,expected:&str,p:&Value)->Result<(),TaskError>{
 save_scheduled(path,o,kind,key,expected,p,None)
}
pub fn save_scheduled(path:&Path,o:&TaskOwner,kind:&str,key:&str,expected:&str,p:&Value,change:Option<&Reschedule>)->Result<(),TaskError>{
 o.validate()?;if !id(key){return Err(bad())}let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 if source(&db,o,kind,key)?.is_none(){return Err(TaskError::NotFound)}
 let old=value(&db,o,kind,key)?;if old!=*p&&inbox::digest(&old)?!=expected{return Err(TaskError::Conflict)}

 if kind=="task" {
    let current=schedule(&db,o,key)?;
    let mut due=current.due_date.as_str();
    if let Some(Reschedule{before,after})=change {
        if *before!=current && *after!=current{return Err(TaskError::Conflict)}
        if after.priority>3 || (!after.due_date.is_empty()&&!inbox::valid_day(&after.due_date))
          || (!after.project_id.is_empty() && after.project_id!=current.project_id && (!id(&after.project_id)||source(&db,o,"project",&after.project_id)?.is_none())){return Err(bad())}
        if *after!=current {
            db.query("INSERT INTO task_attributes(task_id,project_ref,user_id,project_id,due_date,priority) VALUES(?1,?2,?3,NULLIF(?4,''),NULLIF(?5,''),?6) ON CONFLICT(task_id) DO UPDATE SET project_id=excluded.project_id,due_date=excluded.due_date,priority=excluded.priority",
              &[key,&o.project_ref,&o.user_id,&after.project_id,&after.due_date,&after.priority.to_string()])?;
        }
        due=&after.due_date;
    }
    if !due.is_empty() && p["taskPlan"]["startDate"].as_str().is_some_and(|start| start>due){return Err(bad())}
    if let Some(attachments)=p["taskPlan"]["attachments"].as_array(){
        for file in attachments {
            if old["taskPlan"]["attachments"].as_array().is_some_and(|a|a.contains(file)){continue}
            if super::files::local(&db,o,"file",file.as_str().ok_or_else(bad)?)?.is_none_or(|f|f["lifecycle"]!="active"){return Err(TaskError::NotFound)}
        }
    }
 } else if change.is_some(){return Err(bad())}
 put(&db,o,kind,key,p,true)?;tx.commit()?;Ok(())
}
#[derive(Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Filter{pub kind:String,pub query:String,pub lifecycle:String,pub stage:String,pub label:String,pub project_id:String,pub offset:u32}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Catalog{pub items:Vec<Value>,pub has_more:bool}
pub fn catalog(path:&Path,o:&TaskOwner,f:&Filter)->Result<Catalog,TaskError>{
 o.validate()?;if f.offset>20000||f.query.len()>400||f.label.len()>160||!matches!(f.lifecycle.as_str(),"active"|"archived"|"trashed"|"all")||!matches!(f.stage.as_str(),"all"|"todo"|"doing"|"blocked"|"done")||(!f.project_id.is_empty()&&!id(&f.project_id)){return Err(bad())}
 let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 let sql=match f.kind.as_str(){
 "task"=>"SELECT t.id,t.title,t.completed,COALESCE(a.project_id,''),COALESCE(a.due_date,''),COALESCE(a.priority,0) FROM tasks t LEFT JOIN task_attributes a ON a.task_id=t.id WHERE t.project_ref=?1 AND t.user_id=?2 ORDER BY t.created_at DESC,t.id",
 "project"=>"SELECT id,title,CASE WHEN state='done' THEN 1 ELSE 0 END,'','',0 FROM workspace_entries WHERE project_ref=?1 AND user_id=?2 AND kind='project' ORDER BY updated_at DESC,id",
 "note"=>"SELECT id,title,0,'','',0 FROM workspace_entries WHERE project_ref=?1 AND user_id=?2 AND kind='note' ORDER BY updated_at DESC,id",
 "goal"=>"SELECT id,title,0,'','',0 FROM goals WHERE project_ref=?1 AND user_id=?2 ORDER BY updated_at DESC,id",
 "event"=>"SELECT id,title,0,'',event_date,0 FROM calendar_events WHERE project_ref=?1 AND user_id=?2 ORDER BY event_date DESC,id",
 "finance"=>"SELECT id,title,0,'',entry_date,0 FROM finance_entries WHERE project_ref=?1 AND user_id=?2 ORDER BY entry_date DESC,id",_=>return Err(bad())};
 let mut result=vec![];let mut matched=0u32;
 // One metadata read, no per-record query on large boards. Filtering precedes pagination.
 let details:std::collections::HashMap<String,Value>=db.query("SELECT id,payload FROM work_details WHERE project_ref=?1 AND user_id=?2 AND kind=?3",&[&o.project_ref,&o.user_id,&f.kind])?.into_iter().map(|r|Ok((r[0].clone(),serde_json::from_str(&r[1]).map_err(|_|bad())?))).collect::<Result<_,TaskError>>()?;
 for r in db.query(sql,&[&o.project_ref,&o.user_id])?{
  let p=details.get(&r[0]).cloned().unwrap_or_else(empty);let stage=if r[2]=="1"{"done"}else{p["stage"].as_str().unwrap_or("todo")};
  if (f.lifecycle!="all"&&p["lifecycle"]!=f.lifecycle)||(f.stage!="all"&&stage!=f.stage)||(!f.project_id.is_empty()&&r[3]!=f.project_id)
   ||(!f.label.is_empty()&&!p["labels"].as_array().is_some_and(|a|a.iter().any(|v|v.as_str().is_some_and(|s|s.to_lowercase()==f.label.to_lowercase()))))
   ||(!f.query.is_empty()&&!r[1].to_lowercase().contains(&f.query.to_lowercase())){continue}
  if matched>=f.offset{result.push(json!({"id":r[0],"kind":f.kind,"title":r[1],"completed":r[2]=="1","projectId":r[3],"dueDate":r[4],"priority":r[5].parse::<u8>().unwrap_or(0),"work":p,"stage":stage}));if result.len()==101{break}}matched+=1;
 }
 let has_more=result.len()>100;result.truncate(100);tx.commit()?;Ok(Catalog{items:result,has_more})
}

#[cfg(test)]
mod tests {
 use super::*;
 struct Temp(std::path::PathBuf);impl Temp{fn new()->Self{let p=std::env::temp_dir().join(format!("metis-work-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));std::fs::create_dir(&p).unwrap();Self(p)}fn db(&self)->std::path::PathBuf{self.0.join("local.sqlite3")}}impl Drop for Temp{fn drop(&mut self){let _=std::fs::remove_dir_all(&self.0);}}
 fn owner()->TaskOwner{TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}
 fn change(path:&Path,o:&TaskOwner,k:&str,id:&str,key:&str,v:Value){let d=get(path,o,k,id).unwrap();let mut p=d.work;p[key]=v;save(path,o,k,id,&d.digest,&p).unwrap();}

 #[test] fn work_task_plan_roundtrip_and_atomic_schedule(){
    let t=Temp::new();let path=t.db();let o=owner();let a="a".repeat(32);
    super::super::tasks::create(&path,&o,&a,"Read").unwrap();
    let d=get(&path,&o,"task",&a).unwrap();
    assert!(d.work.get("taskPlan").is_none());
    let mut w=d.work.clone();
    w["taskPlan"]=json!({"group":"Ev","status":"Kontrol","startDate":"2026-12-12","checklist":[{"title":"Kitap","done":true}],"attachments":[]});
    let schedule=|day:&str|Schedule{project_id:"".into(),due_date:day.into(),priority:0};
    let change=|day:&str|Reschedule{before:schedule(""),after:schedule(day)};
    assert!(save_scheduled(&path,&o,"task",&a,&d.digest,&w,Some(&change("2026-12-11"))).is_err());
    assert_eq!(super::super::tasks::list(&path,&o,0).unwrap().items[0].due_date,None);
    save_scheduled(&path,&o,"task",&a,&d.digest,&w,Some(&change("2026-12-14"))).unwrap();
    let tasks=super::super::tasks::list(&path,&o,0).unwrap();
    assert_eq!(tasks.items[0].planning["done"],1);
    assert_eq!(tasks.items[0].planning["group"],"Ev");
    let next=get(&path,&o,"task",&a).unwrap();
    assert_eq!(next.work,w);
    assert!(save_scheduled(&path,&o,"task",&a,&next.digest,&w,Some(&change("2026-12-18"))).is_err());
    w["taskPlan"]["attachments"]=json!(["a".repeat(32)]);
    assert!(save(&path,&o,"task",&a,&next.digest,&w).is_err());
    let b="b".repeat(32);
    let create=|plan:Value|super::super::tasks::create_from_template(&path,&o,&b,"Template",None,2,None,Some(&json!({"taskPlan":plan})));
    assert!(create(w["taskPlan"].clone()).is_err());
    assert!(super::super::tasks::get_record(&path,&o,&b).is_err());
    let plan=json!({"startDate":"","status":"Kontrol","group":"Ev","checklist":[{"title":"Oku","done":false}],"attachments":[]});
    assert_eq!(create(plan.clone()).unwrap().planning["steps"],1);
    assert!(create(plan).is_ok());
    w["taskPlan"]["checklist"][0]["title"]=json!("");
    assert!(parse("task",&w).is_err());
 }
 #[test] fn work_owner_cycles_cas_archive_and_restore(){
  let t=Temp::new();let path=t.db();let o=owner();let a="a".repeat(32);let b="b".repeat(32);
  super::super::tasks::create(&path,&o,&a,"Parent").unwrap();super::super::tasks::create(&path,&o,&b,"Child").unwrap();
  change(&path,&o,"task",&b,"parentId",json!(a));
  let d=get(&path,&o,"task",&a).unwrap();assert_eq!(d.related[0]["relation"],"child");let mut w=d.work.clone();w["parentId"]=json!(b);assert!(save(&path,&o,"task",&a,&d.digest,&w).is_err());
  change(&path,&o,"task",&b,"dependencies",json!([a]));let mut w=d.work.clone();w["dependencies"]=json!([b]);assert!(save(&path,&o,"task",&a,&d.digest,&w).is_err());
  change(&path,&o,"task",&a,"stage",json!("doing"));let mut w=d.work;w["description"]=json!("stale");assert!(save(&path,&o,"task",&a,&d.digest,&w).is_err());
  let other=TaskOwner{user_id:"22222222-2222-4222-8222-222222222222".into(),..owner()};assert!(get(&path,&other,"task",&a).is_err());
  change(&path,&o,"task",&a,"lifecycle",json!("trashed"));assert_eq!(super::super::tasks::list(&path,&o,0).unwrap().items.len(),1);
  let f=Filter{kind:"task".into(),query:"Parent".into(),lifecycle:"trashed".into(),stage:"all".into(),label:String::new(),project_id:String::new(),offset:0};assert_eq!(catalog(&path,&o,&f).unwrap().items.len(),1);
  change(&path,&o,"task",&a,"lifecycle",json!("active"));assert_eq!(super::super::tasks::list(&path,&o,0).unwrap().items.len(),2);
  assert!(get(&path,&o,"task",&a).unwrap().history.len()>=4);
 }
 #[test] fn work_sync_projection_conflicts_and_snapshot_restore(){
  use super::super::{workspace,backup,merge,outbound};let t=Temp::new();let path=t.db();let o=owner();let id="a".repeat(32);
  workspace::create(&path,&o,&id,"project","Project","","active",false).unwrap();
  change(&path,&o,"project",&id,"milestones",json!([{"id":"b".repeat(32),"title":"Ship","dueDate":"2026-12-10","completed":false}]));
  change(&path,&o,"project",&id,"fields",json!([{"id":"c".repeat(32),"label":"Budget","kind":"number","value":"1500"}]));
  let (db,_)=connect(&path).unwrap();let tx=Transaction::begin(&db).unwrap();let snapshot=backup::collect(&db,&o).unwrap();let base=inbox::local(&db,&o,"project",&id,&json!({})).unwrap().unwrap();tx.commit().unwrap();drop(db);
  let item=outbound::list(&path,&o,0).unwrap().remove(0);let op=outbound::prepare(&path,&o,"project",&id,&item.digest,"","").unwrap();assert_eq!(op.payload["work"],base["work"]);
  change(&path,&o,"project",&id,"labels",json!(["Local"]));outbound::acknowledge(&path,&o,"project",&id,&op.operation_id,1).unwrap();assert!(outbound::list(&path,&o,0).unwrap()[0].dirty);
  let local={let mut p=base.clone();p["work"]["labels"]=json!(["Local"]);p};let remote={let mut p=base.clone();p["title"]=json!("Remote title");p};
  assert_eq!(merge::combine("project",&Some(base.clone()),&Some(local.clone()),&Some(remote.clone()),true).unwrap().unwrap()["work"],local["work"]);
  let mut conflicting=remote;conflicting["work"]["labels"]=json!(["Remote"]);assert!(merge::combine("project",&Some(base.clone()),&Some(local),&Some(conflicting),true).is_err());
  let(db,_)=connect(&path).unwrap();let tx=Transaction::begin(&db).unwrap();backup::install(&db,&o,&snapshot).unwrap();assert_eq!(backup::digest(&snapshot).unwrap(),backup::digest(&backup::collect(&db,&o).unwrap()).unwrap());tx.commit().unwrap();drop(db);
  assert_eq!(get(&path,&o,"project",&id).unwrap().work,base["work"]);
 }
 #[test] fn work_child_atomic_retry_and_mutual_project_link_bootstrap(){
  use super::super::{tasks,workspace,outbound};let t=Temp::new();let path=t.db();let o=owner();let a="a".repeat(32);let b="b".repeat(32);let parent="c".repeat(32);let child="d".repeat(32);
  workspace::create(&path,&o,&a,"project","A","","active",false).unwrap();workspace::create(&path,&o,&b,"project","B","","active",false).unwrap();
  tasks::create(&path,&o,&parent,"Parent").unwrap();tasks::set_planning(&path,&o,&parent,Some(&a),None,0).unwrap();
  create_child(&path,&o,&parent,&child,"Child").unwrap();create_child(&path,&o,&parent,&child,"Child").unwrap();
  assert_eq!(tasks::get_record(&path,&o,&child).unwrap().project_id,Some(a.clone()));
  assert!(create_child(&path,&o,&parent,&child,"Wrong retry").is_err());
  change(&path,&o,"project",&a,"links",json!([{"kind":"project","id":b}]));change(&path,&o,"project",&b,"links",json!([{"kind":"project","id":a}]));
  for key in [&a,&b]{let item=outbound::list(&path,&o,0).unwrap().into_iter().find(|c|&c.id==key).unwrap();let op=outbound::prepare(&path,&o,"project",key,&item.digest,"","").unwrap();assert_eq!(op.payload["work"]["links"],json!([]));outbound::acknowledge(&path,&o,"project",key,&op.operation_id,1).unwrap();}
  let item=outbound::list(&path,&o,0).unwrap().into_iter().find(|c|c.id==a).unwrap();let op=outbound::prepare(&path,&o,"project",&a,&item.digest,"","").unwrap();assert_eq!(op.payload["work"]["links"][0]["id"],b);
 }
 #[test] fn work_incoming_metadata_is_applied_and_conflicting_edits_stay_visible(){
  use super::super::merge;let t=Temp::new();let path=t.db();let o=owner();let id="a".repeat(32);
  let mut remote=empty();remote["labels"]=json!(["Cloud"]);remote["lifecycle"]=json!("archived");
  let page=|pos:i64,work:Value|inbox::Page{contract_version:1,has_more:false,next_cursor:format!("{}.{}.{}","b".repeat(32),o.user_id.replace('-',""),pos),items:vec![inbox::Change{position:pos.to_string(),entity:"project".into(),entity_id:id.clone(),revision:pos,deleted:false,snapshot:json!({"id":id,"revision":pos,"deletedAt":null,"title":"Project","body":"","state":"active","pinned":false,"work":work})}]};
  let first=inbox::stage(&path,&o,"",page(1,remote.clone())).unwrap();assert_eq!(merge::run(&path,&o,0).unwrap().applied,1);assert_eq!(get(&path,&o,"project",&id).unwrap().work,remote);
  assert!(super::super::workspace::list(&path,&o,"project","",0).unwrap().items.is_empty());
  change(&path,&o,"project",&id,"labels",json!(["Local"]));remote["labels"]=json!(["Other device"]);
  inbox::stage(&path,&o,&first.cursor,page(2,remote.clone())).unwrap();assert_eq!(merge::run(&path,&o,0).unwrap().conflicts,1);
  assert_eq!(get(&path,&o,"project",&id).unwrap().work["labels"],json!(["Local"]));
  let c=merge::conflicts(&path,&o,0).unwrap().remove(0);merge::resolve(&path,&o,"project",&id,&c.digest,"cloud").unwrap();assert_eq!(get(&path,&o,"project",&id).unwrap().work,remote);
 }
 #[test] fn work_invalid_types_and_cross_account_links_are_rejected(){
  let t=Temp::new();let path=t.db();let o=owner();let id="a".repeat(32);super::super::tasks::create(&path,&o,&id,"Task").unwrap();
  let d=get(&path,&o,"task",&id).unwrap();let mut p=d.work;p["links"]=json!([{"kind":"note","id":"b".repeat(32)}]);assert!(save(&path,&o,"task",&id,&d.digest,&p).is_err());p["links"]=json!([]);
  p["fields"]=json!([{"id":"c".repeat(32),"label":"Date","kind":"date","value":"2026-02-30"}]);assert!(parse("task",&p).is_err());p["fields"]=json!([]);p["stage"]=Value::Null;assert!(parse("task",&p).is_err());
 }
}
