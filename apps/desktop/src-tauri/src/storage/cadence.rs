
use super::{connect,inbox,planning,sqlite::{Connection,Transaction},tasks::{TaskError,TaskOwner}};
use serde::{Serialize,Deserialize};use serde_json::{Value,json};use sha2::{Digest,Sha256};use jiff::{civil::Date,Span};use std::path::Path;
fn bad()->TaskError{TaskError::InvalidInput}
#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Step{pub id:String,pub title:String}
#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Practice{
 pub title:String,pub details:String,pub mode:String,pub start_date:String,pub time_zone:String,pub recurrence:planning::Recurrence,
 pub steps:Vec<Step>,pub target:u16,pub unit:String,pub goal_id:Option<String>,pub project_id:Option<String>,pub paused:bool
}
#[derive(Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Checkin{pub title:String,pub rule_id:String,pub day:String,pub step_id:String,pub value:u16,pub target:u16}
fn shape(p:&Value,keys:&[&str])->bool{p.as_object().is_some_and(|m|m.len()==keys.len()&&keys.iter().all(|k|m.contains_key(*k)))}
fn text(s:&str,max:usize,multi:bool)->bool{(multi||!s.trim().is_empty()&&s.trim()==s)&&s.chars().count()<=max&&!s.chars().any(|c|c.is_control()&&!(multi&&[char::from(10),char::from(13),char::from(9)].contains(&c)))}
fn day(s:&str)->Result<Date,TaskError>{if !inbox::valid_day(s){return Err(bad())}s.parse().map_err(|_|bad())}
pub(super) fn rule(p:&Value)->Result<Practice,TaskError>{
 if !shape(p,&["title","details","mode","startDate","timeZone","recurrence","steps","target","unit","goalId","projectId","paused"])||p.to_string().len()>20000{return Err(bad())}
 let r:Practice=serde_json::from_value(p.clone()).map_err(|_|bad())?;
 if !text(&r.title,200,false)||!text(&r.details,5000,true)||!matches!(r.mode.as_str(),"habit"|"routine"|"task")||r.target<1||r.target>10000||!text(&r.unit,40,false)
 ||r.goal_id.as_ref().is_some_and(|id|!planning::id(id))||r.project_id.as_ref().is_some_and(|id|!planning::id(id))||r.steps.len()>30
 ||r.steps.iter().any(|s|!planning::id(&s.id)||!text(&s.title,200,false))||r.steps.iter().map(|s|&s.id).collect::<std::collections::HashSet<_>>().len()!=r.steps.len()
 ||(r.mode=="routine"&&(r.steps.is_empty()||r.target!=1))||(r.mode!="routine"&&!r.steps.is_empty())||(r.mode=="task"&&r.target!=1)||(r.mode!="task"&&r.project_id.is_some())
 ||r.time_zone=="floating"{return Err(bad())}
 let mut ep=planning::empty("event");ep["timeZone"]=json!(r.time_zone);ep["recurrence"]=p["recurrence"].clone();
 planning::valid_event(&ep,&r.start_date,None,None)?;Ok(r)
}
pub(super) fn validate(kind:&str,p:&Value)->Result<(),TaskError>{match kind{
 "practice"=>{rule(p)?;},
 "checkin"=>{if !shape(p,&["title","ruleId","day","stepId","value","target"]){return Err(bad())}let c:Checkin=serde_json::from_value(p.clone()).map_err(|_|bad())?;
 if !text(&c.title,200,false)||!planning::id(&c.rule_id)||(c.step_id!="habit"&&!planning::id(&c.step_id))||c.target<1||c.target>10000||c.value>10000||(c.step_id!="habit"&&(c.value>1||c.target>30)){return Err(bad())}day(&c.day)?;},
 _=>return Err(bad())
 }Ok(())}
fn stable(o:&TaskOwner,kind:&str,rule:&str,date:&str,step:&str)->String{
 format!("{:x}",Sha256::digest(format!("metis-{kind}-v1:{}:{rule}:{date}:{step}",o.user_id).as_bytes()))[..32].into()
}
pub(super) fn identity(o:&TaskOwner,kind:&str,id:&str,p:&Value)->Result<(),TaskError>{
 if !planning::id(id){return Err(bad())}
 if kind=="checkin"&&stable(o,"log",p["ruleId"].as_str().ok_or_else(bad)?,p["day"].as_str().ok_or_else(bad)?,p["stepId"].as_str().ok_or_else(bad)?)!=id{return Err(bad())}Ok(())
}
pub(super) fn local(db:&Connection,o:&TaskOwner,kind:&str,id:&str)->Result<Option<Value>,TaskError>{
 let rows=db.query("SELECT payload FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND id=?4",&[&o.project_ref,&o.user_id,kind,id])?;
 rows.first().map(|r|serde_json::from_str(&r[0]).map_err(|_|bad())).transpose()
}
pub(super) fn write(db:&Connection,o:&TaskOwner,kind:&str,id:&str,p:&Value,deleted:bool)->Result<(),TaskError>{
 validate(kind,p)?;identity(o,kind,id,p)?;
 if deleted{db.query("DELETE FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND id=?4",&[&o.project_ref,&o.user_id,kind,id])?;}else{
 db.query("INSERT INTO cadence_records(project_ref,user_id,kind,id,payload,source_id,day) VALUES(?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(project_ref,user_id,kind,id) DO UPDATE SET payload=excluded.payload,source_id=excluded.source_id,day=excluded.day,revision=revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')",&[&o.project_ref,&o.user_id,kind,id,&p.to_string(),p["ruleId"].as_str().unwrap_or(""),p["day"].as_str().unwrap_or("")])?;}Ok(())
}
fn record(db:&Connection,o:&TaskOwner,kind:&str,id:&str)->Result<Value,TaskError>{
 let row=db.query("SELECT payload,revision,created_at,updated_at FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND id=?4",&[&o.project_ref,&o.user_id,kind,id])?;
 let r=row.first().ok_or(TaskError::NotFound)?;let p:Value=serde_json::from_str(&r[0]).map_err(|_|bad())?;
 Ok(json!({"id":id,"payload":p,"digest":inbox::digest(&p)?,"revision":r[1].parse::<i64>().map_err(|_|bad())?,"createdAt":r[2],"updatedAt":r[3]}))
}
pub fn save(path:&Path,o:&TaskOwner,id:&str,digest:&str,p:&Value)->Result<Value,TaskError>{
 o.validate()?;identity(o,"practice",id,p)?;let next=rule(p)?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 let old=local(&db,o,"practice",id)?;if let Some(v)=&old{if v!=p&&inbox::digest(v)?!=digest{return Err(TaskError::Conflict)}}else if !digest.is_empty(){return Err(TaskError::NotFound)}
 if let Some(ref previous)=old{if previous["mode"]!=p["mode"]{return Err(bad())}}
 for(kind,key)in [("goal",next.goal_id.as_deref()),("project",next.project_id.as_deref())]{if let Some(key)=key{
 if old.as_ref().is_some_and(|v|v[if kind=="goal"{"goalId"}else{"projectId"}]==key){continue}
 let sql=if kind=="goal"{"SELECT id FROM goals WHERE project_ref=?1 AND user_id=?2 AND id=?3"}else{"SELECT id FROM active_workspace_entries WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND kind='project'"};
 if db.query(sql,&[&o.project_ref,&o.user_id,key])?.is_empty(){return Err(TaskError::NotFound)}
 }}
 if old.as_ref()!=Some(p){write(&db,o,"practice",id,p,false)?}let result=record(&db,o,"practice",id)?;tx.commit()?;Ok(result)
}
fn today(r:&Practice)->Result<Date,TaskError>{Ok(jiff::Timestamp::now().to_zoned(planning::zone(&r.time_zone)?).date())}
fn scheduled(r:&Practice,d:Date)->Result<bool,TaskError>{planning::is_occurrence(day(&r.start_date)?,&r.recurrence,d)}
pub fn check(path:&Path,o:&TaskOwner,id:&str,date:&str,step:&str,value:u16,expected:&str)->Result<Value,TaskError>{
 o.validate()?;let d=day(date)?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let p=local(&db,o,"practice",id)?.ok_or(TaskError::NotFound)?;let r=rule(&p)?;
 if d>today(&r)?||r.mode=="task"{return Err(bad())}
 let key=stable(o,"log",id,date,step);let old=local(&db,o,"checkin",&key)?;
 if old.is_none()&&(!scheduled(&r,d)?||r.paused){return Err(bad())}
 let (title,target)=if let Some(old)=&old{(old["title"].as_str().ok_or_else(bad)?.to_owned(),old["target"].as_u64().ok_or_else(bad)?as u16)}
 else if r.mode=="habit"&&step=="habit"{(r.title.clone(),r.target)}
 else if r.mode=="routine"{let s=r.steps.iter().find(|s|s.id==step).ok_or_else(bad)?;{let previous=db.query("SELECT payload FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind='checkin' AND source_id=?3 AND day=?4 ORDER BY id",&[&o.project_ref,&o.user_id,id,date])?;
 let target=previous.iter().filter_map(|row|serde_json::from_str::<Value>(&row[0]).ok()).find(|v|v["ruleId"]==id&&v["day"]==date).and_then(|v|v["target"].as_u64()).unwrap_or(r.steps.len()as u64)as u16;
 (s.title.clone(),target)}}else{return Err(bad())};
 if value>10000||(step!="habit"&&value>1){return Err(bad())}
 let next=json!({"title":title,"ruleId":id,"day":date,"stepId":step,"value":value,"target":target});
 if let Some(old)=&old{if *old!=next&&inbox::digest(old)?!=expected{return Err(TaskError::Conflict)}}else if !expected.is_empty(){return Err(TaskError::Conflict)}
 if old.as_ref()!=Some(&next){write(&db,o,"checkin",&key,&next,false)?}
 let result=record(&db,o,"checkin",&key)?;tx.commit()?;Ok(result)
}
pub fn list(path:&Path,o:&TaskOwner,date:&str,query:&str,mode:&str,offset:u32,goal_id:Option<&str>,scheduled_only:bool)->Result<Value,TaskError>{
 o.validate()?;let d=day(date)?;if query.chars().count()>100||!matches!(mode,"all"|"habit"|"routine"|"task")||offset>100000{return Err(bad())}
 let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 let history_from=d.checked_sub(Span::new().days(365)).map_err(|_|bad())?.to_string();
 let logs=db.query("SELECT id,payload FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind='checkin' AND day>=?3 AND day<=?4 ORDER BY id",&[&o.project_ref,&o.user_id,&history_from,date])?.into_iter().map(|r|{let p:Value=serde_json::from_str(&r[1]).map_err(|_|bad())?;Ok((r[0].clone(),p))}).collect::<Result<Vec<_>,TaskError>>()?;
 let mut items=Vec::new();let mut total=0usize;let fold=|s:&str|s.replace('I',"ı").replace('İ',"i").to_lowercase();
 for row in db.query("SELECT id,payload FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind='practice' ORDER BY created_at DESC,id",&[&o.project_ref,&o.user_id])?{
 let p:Value=serde_json::from_str(&row[1]).map_err(|_|bad())?;let r=rule(&p)?;if scheduled_only&&(r.paused||!scheduled(&r,d)?){continue}if goal_id.is_some_and(|id|r.goal_id.as_deref()!=Some(id)){continue}if mode!="all"&&mode!=r.mode||!fold(&format!("{} {}",r.title,r.details)).contains(&fold(query)){continue}
 total+=1;if total<=offset as usize||items.len()>=50{continue}
 let relevant:Vec<_>=logs.iter().filter(|(_,v)|v["ruleId"]==row[0]).collect();
 let count_day=|date:&str|->(u32,u32){
  let records:Vec<_>=relevant.iter().filter(|(_,v)|v["day"]==date).collect();
  if r.mode=="task"{return (0,0)}if r.mode=="habit"{return records.first().map(|(_,v)|(v["value"].as_u64().unwrap_or(0)as u32,v["target"].as_u64().unwrap_or(1)as u32)).unwrap_or((0,r.target as u32))}
  let done=records.iter().filter(|(_,v)|v["value"].as_u64().unwrap_or(0)>0).count()as u32;
  let total=records.first().map(|(_,v)|v["target"].as_u64().unwrap_or(1)as u32).unwrap_or(r.steps.len()as u32);
  (done,total)
 };
 let lo=d.checked_sub(Span::new().days(365)).unwrap_or(d);let scheduled_days=planning::dates(day(&r.start_date)?,&r.recurrence,lo,d)?;
 let mut history=Vec::new();for n in (0..30).rev(){let date=d.checked_sub(Span::new().days(n)).map_err(|_|bad())?.to_string();let(a,b)=count_day(&date);history.push(json!({"day":date,"scheduled":scheduled_days.iter().any(|v|v.to_string()==date),"value":a,"target":b,"done":b>0&&a>=b}));}
 let mut streak=0;for dt in scheduled_days.iter().rev(){let(a,b)=count_day(&dt.to_string());if b>0&&a>=b{streak+=1}else if *dt==d&&d==today(&r)?{continue}else{break}}
 let day_logs=relevant.iter().filter(|(_,v)|v["day"]==date).map(|(id,p)|Ok(json!({"id":id,"payload":p,"digest":inbox::digest(p)?}))).collect::<Result<Vec<_>,TaskError>>()?;
 let mut item=record(&db,o,"practice",&row[0])?;item["scheduled"]=json!(scheduled(&r,d)?);item["today"]=json!(today(&r)?.to_string());item["logs"]=json!(day_logs);item["history"]=json!(history);item["streak"]=json!(streak);
 let task_id=stable(o,"task",&row[0],date,"task");let task=db.query("SELECT id,title,completed FROM tasks WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,&task_id])?;
 item["task"]=task.first().map(|t|json!({"id":t[0],"title":t[1],"completed":t[2]=="1"})).unwrap_or(Value::Null);
 item["generated"]=json!(!db.query("SELECT task_id FROM cadence_generated WHERE project_ref=?1 AND user_id=?2 AND rule_id=?3 AND day=?4",&[&o.project_ref,&o.user_id,&row[0],date])?.is_empty());
 items.push(item);
 }
 let auto=db.query("SELECT enabled FROM cadence_settings WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?.first().is_some_and(|r|r[0]=="1");
 let result=json!({"items":items,"total":total,"hasMore":total.saturating_sub(offset as usize)>50,"automatic":auto});
 tx.commit()?;Ok(result)
}
pub fn set_auto(path:&Path,o:&TaskOwner,enabled:bool)->Result<(),TaskError>{o.validate()?;let(db,_)=connect(path)?;db.query("INSERT INTO cadence_settings VALUES(?1,?2,?3) ON CONFLICT(project_ref,user_id) DO UPDATE SET enabled=excluded.enabled",&[&o.project_ref,&o.user_id,if enabled{"1"}else{"0"}])?;Ok(())}
pub fn generate(path:&Path,o:&TaskOwner,selected:Option<&str>,date:Option<&str>,automatic:bool)->Result<Value,TaskError>{
 o.validate()?;let cache=inbox::open(path)?;let ct=Transaction::begin(&cache)?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 if automatic&&!db.query("SELECT enabled FROM cadence_settings WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?.first().is_some_and(|r|r[0]=="1"){return Ok(json!({"created":0,"skipped":0,"blocked":0}))}
 super::backup::ensure_send_allowed(&db,o)?;let mut created=0;let mut skipped=0;let mut blocked=0;
 for row in db.query("SELECT id,payload FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind='practice' AND (?3='' OR id=?3)",&[&o.project_ref,&o.user_id,selected.unwrap_or("")])?{
 let p:Value=serde_json::from_str(&row[1]).map_err(|_|bad())?;let r=rule(&p)?;if r.mode!="task"||r.paused{continue}let now=today(&r)?;let date=date.map(day).transpose()?.unwrap_or(now);if date>now||date<now.checked_sub(Span::new().days(90)).map_err(|_|bad())?||!scheduled(&r,date)?{continue}
 let d=date.to_string();let task_id=stable(o,"task",&row[0],&d,"task");
 if !db.query("SELECT task_id FROM cadence_generated WHERE project_ref=?1 AND user_id=?2 AND rule_id=?3 AND day=?4",&[&o.project_ref,&o.user_id,&row[0],&d])?.is_empty(){skipped+=1;continue}
 // A known cloud tombstone also counts as generated; never resurrect a deleted occurrence.
 let existing=!db.query("SELECT id FROM tasks WHERE project_ref=?1 AND user_id=?2 AND id=?3 UNION ALL SELECT id FROM cloud_bindings WHERE project_ref=?1 AND user_id=?2 AND entity='task' AND id=?3",&[&o.project_ref,&o.user_id,&task_id])?.is_empty();
 if !existing{
 if r.project_id.as_ref().is_some_and(|id|db.query("SELECT id FROM active_workspace_entries WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND kind='project'",&[&o.project_ref,&o.user_id,id]).map_or(true,|v|v.is_empty())){blocked+=1;continue}
 if !cache.query("SELECT id FROM sync_conflicts WHERE project=?1 AND user_id=?2 AND entity='practice' AND id=?3",&[&o.project_ref,&o.user_id,&row[0]])?.is_empty(){blocked+=1;continue}
 db.query("INSERT INTO tasks(id,project_ref,user_id,title) VALUES(?1,?2,?3,?4)",&[&task_id,&o.project_ref,&o.user_id,&r.title])?;
 db.query("INSERT INTO task_attributes(task_id,project_ref,user_id,project_id,due_date,priority) VALUES(?1,?2,?3,NULLIF(?4,''),?5,0)",&[&task_id,&o.project_ref,&o.user_id,r.project_id.as_deref().unwrap_or(""),&d])?;
 db.query("INSERT INTO task_outbox(project_ref,user_id,operation_id,task_id,kind,expected_revision,title) VALUES(?1,?2,lower(hex(randomblob(16))),?3,'create',0,?4)",&[&o.project_ref,&o.user_id,&task_id,&r.title])?;
 let mut work=super::work::empty();work["description"]=json!(r.details);if let Some(goal)=&r.goal_id{work["links"]=json!([{"kind":"goal","id":goal}]);}super::work::put(&db,o,"task",&task_id,&work,false)?;
 created+=1;
 }else{skipped+=1}
 db.query("INSERT INTO cadence_generated VALUES(?1,?2,?3,?4,?5)",&[&o.project_ref,&o.user_id,&row[0],&d,&task_id])?;
 }
 tx.commit()?;ct.commit()?;Ok(json!({"created":created,"skipped":skipped,"blocked":blocked}))
}

pub fn get(path:&Path,o:&TaskOwner,id:&str)->Result<Value,TaskError>{o.validate()?;let(db,_)=connect(path)?;record(&db,o,"practice",id)}

#[cfg(test)]
mod tests{
 use super::*;
 struct Temp(std::path::PathBuf);impl Temp{fn new()->Self{let p=std::env::temp_dir().join(format!("metis-cadence-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));std::fs::create_dir(&p).unwrap();Self(p)}fn db(&self)->std::path::PathBuf{self.0.join("data.sqlite3")}}impl Drop for Temp{fn drop(&mut self){let _=std::fs::remove_dir_all(&self.0);}}
 fn owner()->TaskOwner{TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}
 fn base(mode:&str)->Value{json!({"title":"Daily plan","details":"","mode":mode,"startDate":"2026-01-01","timeZone":"UTC","recurrence":{"frequency":"daily","interval":1,"weekdays":[],"until":null,"count":null},"steps":[],"target":if mode=="habit"{2}else{1},"unit":"kez","goalId":null,"projectId":null,"paused":false})}
 fn current()->String{jiff::Timestamp::now().to_zoned(jiff::tz::TimeZone::UTC).date().to_string()}
 #[test]fn checkins_cas_history_ownership_and_backup(){
 let t=Temp::new();let path=t.db();let o=owner();let id="a".repeat(32);let mut p=base("habit");let date=current();let r=save(&path,&o,&id,"",&p).unwrap();
 let first=check(&path,&o,&id,&date,"habit",1,"").unwrap();assert_eq!(check(&path,&o,&id,&date,"habit",1,"").unwrap()["digest"],first["digest"]);
 assert_eq!(check(&path,&o,&id,&date,"habit",2,"").unwrap_err(),TaskError::Conflict);
 p["target"]=json!(5);save(&path,&o,&id,r["digest"].as_str().unwrap(),&p).unwrap();
 let done=check(&path,&o,&id,&date,"habit",2,first["digest"].as_str().unwrap()).unwrap();assert_eq!(done["payload"]["target"],2);
 let page=list(&path,&o,&date,"","all",0,None,false).unwrap();assert_eq!(page["items"][0]["streak"],1);assert_eq!(page["items"][0]["history"][29]["done"],true);
 let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};
 assert_eq!(list(&path,&other,&date,"","all",0,None,false).unwrap()["total"],0);assert!(check(&path,&other,&id,&date,"habit",1,"").is_err());
 let(db,_)=connect(&path).unwrap();assert!(identity(&other,"checkin",done["id"].as_str().unwrap(),&done["payload"]).is_err());
 set_auto(&path,&o,true).unwrap();let snapshot=super::super::backup::collect(&db,&o).unwrap();let tx=Transaction::begin(&db).unwrap();super::super::backup::install(&db,&o,&snapshot).unwrap();tx.commit().unwrap();
 let page=list(&path,&o,&date,"","all",0,None,false).unwrap();assert_eq!(page["automatic"],false);assert_eq!(page["items"][0]["logs"][0]["payload"]["value"],2);
 }
 #[test]fn routines_preserve_steps_and_tasks_generate_once(){
 let t=Temp::new();let path=t.db();let o=owner();let id="b".repeat(32);let a="c".repeat(32);let b="d".repeat(32);let date=current();let mut p=base("routine");p["steps"]=json!([{"id":a,"title":"First"},{"id":b,"title":"Second"}]);
 let r=save(&path,&o,&id,"",&p).unwrap();check(&path,&o,&id,&date,&a,1,"").unwrap();check(&path,&o,&id,&date,&b,1,"").unwrap();p["steps"]=json!([{"id":a,"title":"Renamed"}]);save(&path,&o,&id,r["digest"].as_str().unwrap(),&p).unwrap();
 let page=list(&path,&o,&date,"","routine",0,None,false).unwrap();assert_eq!(page["items"][0]["history"][29]["value"],2);assert_eq!(page["items"][0]["history"][29]["target"],2);
 let key="e".repeat(32);save(&path,&o,&key,"",&base("task")).unwrap();
 assert_eq!(generate(&path,&o,Some(&key),Some(&date),false).unwrap()["created"],1);
 assert_eq!(generate(&path,&o,Some(&key),Some(&date),false).unwrap()["skipped"],1);
 let(db,_)=connect(&path).unwrap();assert_eq!(db.scalar("SELECT count(*) FROM tasks").unwrap(),"1");assert_eq!(db.scalar("SELECT count(*) FROM task_outbox").unwrap(),"1");
 let second=Temp::new();save(&second.db(),&o,&key,"",&base("task")).unwrap();generate(&second.db(),&o,Some(&key),Some(&date),false).unwrap();let(other_db,_)=connect(&second.db()).unwrap();
 assert_eq!(db.scalar("SELECT id FROM tasks").unwrap(),other_db.scalar("SELECT id FROM tasks").unwrap());
 assert_ne!(db.scalar("SELECT operation_id FROM task_outbox").unwrap(),other_db.scalar("SELECT operation_id FROM task_outbox").unwrap());
 let task=db.scalar("SELECT id FROM tasks").unwrap();db.query("DELETE FROM tasks WHERE id=?1",&[&task]).unwrap();
 assert_eq!(generate(&path,&o,Some(&key),Some(&date),false).unwrap()["skipped"],1);assert_eq!(db.scalar("SELECT count(*) FROM tasks").unwrap(),"0");
 assert_eq!(generate(&path,&o,None,None,true).unwrap()["created"],0);
 }
 #[test]fn cadence_sync_keeps_later_edits_and_imports_logs(){
 let t=Temp::new();let path=t.db();let o=owner();let key="f".repeat(32);let date=current();let p=base("habit");save(&path,&o,&key,"",&p).unwrap();let log=check(&path,&o,&key,&date,"habit",1,"").unwrap();
 let op=super::super::outbound::prepare(&path,&o,"practice",&key,&inbox::digest(&p).unwrap(),"","").unwrap();super::super::outbound::acknowledge(&path,&o,"practice",&key,&op.operation_id,1).unwrap();
 let log_id=log["id"].as_str().unwrap();let op=super::super::outbound::prepare(&path,&o,"checkin",log_id,log["digest"].as_str().unwrap(),"","").unwrap();
 check(&path,&o,&key,&date,"habit",2,log["digest"].as_str().unwrap()).unwrap();super::super::outbound::acknowledge(&path,&o,"checkin",log_id,&op.operation_id,1).unwrap();
 assert!(super::super::outbound::list(&path,&o,0).unwrap().iter().any(|v|v.entity=="checkin"&&v.dirty));
 let second=Temp::new();let(db,_)=connect(&second.db()).unwrap();let tx=Transaction::begin(&db).unwrap();inbox::write_local(&db,&o,"practice",&key,&p,false,false).unwrap();inbox::write_local(&db,&o,"checkin",log_id,&log["payload"],false,false).unwrap();tx.commit().unwrap();
 assert_eq!(list(&second.db(),&o,&date,"","all",0,None,false).unwrap()["items"][0]["logs"][0]["payload"]["value"],1);
 }
}
