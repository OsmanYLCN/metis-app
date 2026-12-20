use super::*;
use crate::storage::{files,inbox,portable};
use std::{sync::Mutex,time::{SystemTime,UNIX_EPOCH}};

static ACCESS:Mutex<()>=Mutex::new(());
#[derive(Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
struct Policy {
    hours:u32,keep:usize,checked:u64,digest:String,ids:Vec<String>,last:Option<String>
}
impl Default for Policy {
 fn default()->Self{Self{hours:24,keep:7,checked:0,digest:String::new(),ids:vec![],last:None}}
}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Status{
    hours:u32,keep:usize,ids:Vec<String>,last:Option<String>,checked:u64,created:bool,verified:bool,paused:bool
}
fn load(dir:&Path,context:&[u8])->Result<Policy,TaskError>{
    let path=dir.join("schedule.bin");
    if !path.try_exists().map_err(io_err)?{return Ok(Policy::default())}
    let mut bytes=Vec::new();
    fs::File::open(path).map_err(io_err)?.take(65537).read_to_end(&mut bytes).map_err(io_err)?;
    let plain=crypt_limited(&bytes,context,false,65536).map_err(|_|err())?;
    let p:Policy=serde_json::from_slice(plain.bytes()).map_err(|_|err())?;
    if !valid(p.hours,p.keep)||p.ids.iter().any(|id|!valid_id(id)){return Err(err())}
    Ok(p)
}
fn valid(hours:u32,keep:usize)->bool{matches!(hours,0|1|6|24|168)&&matches!(keep,3|7|14|30)}
fn save(dir:&Path,context:&[u8],p:&Policy)->Result<(),TaskError>{
    fs::create_dir_all(dir).map_err(io_err)?;
    let plain=serde_json::to_vec(p).map_err(|_|err())?;
    let protected=crypt_limited(&plain,context,true,65536).map_err(|_|err())?;
    let temp=dir.join(format!("schedule-{}.tmp",getrandom::u64().map_err(|_|err())?));
    let mut file=OpenOptions::new().write(true).create_new(true).open(&temp).map_err(io_err)?;
    file.write_all(protected.bytes()).map_err(io_err)?;
    file.sync_all().map_err(io_err)?;
    drop(file);
    portable::replace(&temp,&dir.join("schedule.bin"))
}

pub fn run(path:&Path,o:&TaskOwner,action:&str,hours:u32,keep:usize)->Result<Status,TaskError>{
    o.validate()?;
    let _guard=ACCESS.lock().map_err(|_|err())?;
    let dir=directory(path,o)?;
    let scope=format!("metis.backup.schedule.v1:{}:{}",o.project_ref,o.user_id);
    let mut p=load(&dir,scope.as_bytes())?;
    let now=SystemTime::now().duration_since(UNIX_EPOCH).map_err(|_|err())?.as_secs();
    let mut created=false;
    let mut paused=false;
    let mut verified=false;
    match action{
        "set" if valid(hours,keep)=>{
            if p.hours==0&&hours!=0{p.checked=0}
            p.hours=hours;p.keep=keep;
            save(&dir,scope.as_bytes(),&p)?;
        }
        "verify"=>{
            let cache=inbox::open(path)?;
            let ct=Transaction::begin(&cache)?;
            let (db,_)=connect(path)?;
            let tx=Transaction::begin(&db)?;
            for store in [&db,&cache]{
                if store.scalar("PRAGMA integrity_check")?!="ok"||
                   !store.query("PRAGMA cipher_integrity_check",&[])?.is_empty()||
                   !store.query("PRAGMA foreign_key_check",&[])?.is_empty(){return Err(err())}
            }
            files::validate_storage(&db,o)?;
            tx.commit()?;ct.commit()?;
            if let Some(id)=p.ids.first(){
                if digest(&read(path,o,id)?.0)?!=p.digest{return Err(err())}
            }
            verified=true;
        }
        "due"|"now"=>{
            let due=p.hours!=0&&(now<p.checked||now-p.checked>=u64::from(p.hours)*3600);
            if due||action=="now"{
                let (db,_)=connect(path)?;
                let tx=Transaction::begin(&db)?;
                match ensure_send_allowed(&db,o){
                    Err(TaskError::RecoveryRequired)=>paused=true,
                    Err(e)=>return Err(e),
                    Ok(())=>{
                        let s=collect(&db,o)?;
                        let hash=digest(&s)?;
                        let intact=p.ids.first().is_some_and(|id|read(path,o,id).and_then(|(s,_)|digest(&s)).is_ok_and(|d|d==hash));
                        if !intact||hash!=p.digest{
                            // A snapshot with an unresolved delivery would be refused by restore.
                            if s.tables[9].iter().any(|r|r[5]=="pending"&&r[6]=="1")||s.deliveries.iter().any(|r|r[1].is_empty()){
                                return Err(TaskError::Conflict)
                            }
                            files::validate_storage(&db,o)?;
                            let info=write(path,&db,o,&s)?;
                            p.ids.insert(0,info.id);p.last=Some(info.created_at);p.digest=hash;
                            created=true;
                        }
                        p.checked=now;
                    }
                }
                tx.commit()?;
                if !paused{
                    // Only rotate IDs from this account's protected automatic history.
                    // Unreadable copies and manual/safety snapshots never enter the deletion set.
                    save(&dir,scope.as_bytes(),&p)?;
                    if p.ids.len()>p.keep{
                        let mut retained=p.ids[..p.keep].to_vec();
                        for id in &p.ids[p.keep..]{
                            let target=dir.join(format!("{id}.metisbackup"));
                            if !target.try_exists().map_err(io_err)?{continue}
                            if read(path,o,id).is_err()||fs::remove_file(target).is_err(){retained.push(id.clone())}
                        }
                        p.ids=retained;
                        save(&dir,scope.as_bytes(),&p)?;
                    }
                }
            }
        }
        "status"=>{crate::storage::open_storage(path)?;},
        _=>return Err(TaskError::InvalidInput)
    }
    Ok(Status{hours:p.hours,keep:p.keep,ids:p.ids,last:p.last,checked:p.checked,created,verified,paused})
}

#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn long_schedule_path_allows_atomic_replacement(){
    let root=std::env::temp_dir().join(format!("metis-long-{}",getrandom::u64().unwrap()));
    let dir=root.join("x".repeat(125)).join("y".repeat(125));
    let mut p=Policy::default();
    save(&dir,b"long-schedule",&p).unwrap();
    p.keep=14;
    save(&dir,b"long-schedule",&p).unwrap();
    assert_eq!(load(&dir,b"long-schedule").unwrap().keep,14);
    fs::remove_dir_all(root).unwrap();
 }
 #[test]
 fn rotation_is_scoped_and_preserves_manual_backups(){
    let root=std::env::temp_dir().join(format!("metis-auto-{}",getrandom::u64().unwrap()));
    let path=root.join("personal-os.sqlite3");
    let o=TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()};
    let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};
    let manual=create(&path,&o).unwrap();
    run(&path,&o,"set",6,3).unwrap();
    assert!(run(&path,&o,"due",0,0).unwrap().created);
    assert!(!run(&path,&o,"now",0,0).unwrap().created);
    for n in 1..=4{
        crate::storage::tasks::create(&path,&o,&format!("{n:032x}"),"example").unwrap();
        assert!(run(&path,&o,"now",0,0).unwrap().created);
    }
    assert_eq!(list(&path,&o).unwrap().items.len(),4);
    assert!(read(&path,&o,&manual.id).is_ok());
    assert!(run(&path,&other,"status",0,0).unwrap().ids.is_empty());
    assert!(run(&path,&o,"verify",0,0).unwrap().verified);
    run(&path,&o,"set",0,3).unwrap();
    assert!(!run(&path,&o,"due",0,0).unwrap().created);
    fs::remove_dir_all(root).unwrap();
 }
}
