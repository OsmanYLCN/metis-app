use super::{connect,inbox,planning,sqlite::{Connection,Transaction},tasks::{TaskOwner,TaskError}};
use serde::{Deserialize,Serialize};
use serde_json::{Value,json};
use sha2::{Digest,Sha256};
use std::{path::Path,collections::HashSet};
#[path="automation_conditions.rs"]
pub(super) mod conditions;
fn bad()->TaskError{TaskError::InvalidInput}
#[derive(Clone,Deserialize,Serialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Rule{pub title:String,pub enabled:bool,pub trigger:String,pub at:String,pub time_zone:String,pub start_date:String,pub weekdays:Vec<u8>,pub project_id:Option<String>,pub action:String,pub action_title:String,pub body:String,pub lifecycle:String,
 #[serde(default,skip_serializing_if="Option::is_none")] pub threshold:Option<u8>,
 #[serde(default,skip_serializing_if="Option::is_none")] pub end_date:Option<String>}
fn text(s:&str,max:usize)->bool{!s.is_empty()&&s==s.trim()&&s.chars().count()<=max&&!s.chars().any(char::is_control)}
pub(super) fn parse(p:&Value)->Result<Rule,TaskError>{
 let r:Rule=serde_json::from_value(p.clone()).map_err(|_|bad())?;
 let valid=match r.trigger.as_str(){
   "daily"|"weekly"=>r.threshold.is_none(),
   "taskDue"=>r.threshold.is_none()&&r.action=="notify",
   "goalDue"=>matches!(r.threshold,Some(0..=30))&&r.project_id.is_none(),
   "projectProgress"=>matches!(r.threshold,Some(1..=100))&&r.project_id.is_some(),
   "budget"=>matches!(r.threshold,Some(1..=100))&&r.project_id.is_none()&&r.action=="notify",
   "billDue"=>matches!(r.threshold,Some(0..=30))&&r.project_id.is_none()&&r.action=="notify",
   _=>false
 };
 if !valid||p.get("projectId").is_none()||p.get("threshold")==Some(&Value::Null)||p.get("endDate")==Some(&Value::Null)||
 r.end_date.as_ref().is_some_and(|d|!inbox::valid_day(d)||d<&r.start_date)||!text(&r.title,200)||!text(&r.action_title,200)||r.body.chars().count()>3000||r.body.contains('\0')||!matches!(r.action.as_str(),"notify"|"task"|"note")||!matches!(r.lifecycle.as_str(),"active"|"trashed")||!inbox::valid_day(&r.start_date)||r.at.len()!=5||format!("{}:00",r.at).parse::<jiff::civil::Time>().is_err()||r.weekdays.is_empty()||r.weekdays.len()>7||r.weekdays.iter().any(|n|*n<1||*n>7)||r.weekdays.iter().collect::<HashSet<_>>().len()!=r.weekdays.len()||r.project_id.as_deref().is_some_and(|v|!planning::id(v)){return Err(bad())}
 planning::zone(&r.time_zone)?;Ok(r)
}
pub(super) fn local(db:&Connection,o:&TaskOwner,id:&str)->Result<Option<Value>,TaskError>{db.query("SELECT payload FROM automation_rules WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?.first().map(|r|serde_json::from_str(&r[0]).map_err(|_|bad())).transpose()}
pub(super) fn write(db:&Connection,o:&TaskOwner,id:&str,p:&Value,deleted:bool)->Result<(),TaskError>{parse(p)?;if !planning::id(id)||deleted{return Err(bad())}db.query("INSERT INTO automation_rules VALUES(?1,?2,?3,?4) ON CONFLICT(project_ref,user_id,id) DO UPDATE SET payload=excluded.payload",&[&o.project_ref,&o.user_id,id,&p.to_string()])?;Ok(())}
pub fn save(path:&Path,o:&TaskOwner,id:&str,expected:&str,p:&Value)->Result<Value,TaskError>{
 o.validate()?;let rule=parse(p)?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 match local(&db,o,id)?{Some(old)=>if old!=*p&&inbox::digest(&old)?!=expected{return Err(TaskError::Conflict)},None=>{if !expected.is_empty(){return Err(TaskError::NotFound)}if db.query("SELECT id FROM automation_rules WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?.len()>=500{return Err(bad())}}}
 if let Some(project)=rule.project_id{if rule.enabled&&rule.lifecycle=="active"&&!project_exists(&db,o,&project)?{return Err(TaskError::NotFound)}}write(&db,o,id,p,false)?;tx.commit()?;Ok(json!({"id":id,"payload":p,"digest":inbox::digest(p)?}))
}
fn project_exists(db:&Connection,o:&TaskOwner,id:&str)->Result<bool,TaskError>{Ok(!db.query("SELECT id FROM active_workspace_entries WHERE project_ref=?1 AND user_id=?2 AND kind='project' AND id=?3",&[&o.project_ref,&o.user_id,id])?.is_empty())}
pub fn settings(path:&Path,o:&TaskOwner,enabled:bool)->Result<(),TaskError>{o.validate()?;let(db,_)=connect(path)?;db.query("INSERT INTO automation_settings VALUES(?1,?2,?3) ON CONFLICT(project_ref,user_id) DO UPDATE SET enabled=excluded.enabled",&[&o.project_ref,&o.user_id,if enabled{"1"}else{"0"}])?;Ok(())}
pub fn list(path:&Path,o:&TaskOwner,offset:u32)->Result<Value,TaskError>{filtered(path,o,offset,"","")}
pub fn filtered(path:&Path,o:&TaskOwner,offset:u32,status:&str,rule:&str)->Result<Value,TaskError>{o.validate()?;if !matches!(status,""|"blocked"|"done"|"existing")||(!rule.is_empty()&&!planning::id(rule))||offset>200000{return Err(bad())}let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let mut rules=vec![];
 for r in db.query("SELECT id,payload FROM automation_rules WHERE project_ref=?1 AND user_id=?2 ORDER BY json_extract(payload,'$.title'),id",&[&o.project_ref,&o.user_id])?{let p:Value=serde_json::from_str(&r[1]).map_err(|_|bad())?;parse(&p)?;rules.push(json!({"id":r[0],"digest":inbox::digest(&p)?,"payload":p}))}
 let history=db.query("SELECT id,rule_id,status,output_kind,output_id,title,message,created_at,event_key FROM automation_runs WHERE project_ref=?1 AND user_id=?2 AND (?4='' OR status=?4) AND (?5='' OR rule_id=?5) ORDER BY created_at DESC,id LIMIT 51 OFFSET ?3",&[&o.project_ref,&o.user_id,&offset.to_string(),status,rule])?;
 let logs=history.iter().take(50).map(|r|json!({"id":r[0],"ruleId":r[1],"status":r[2],"outputKind":r[3],"outputId":r[4],"title":r[5],"message":r[6],"at":r[7],"event":r[8]})).collect::<Vec<_>>();let enabled=db.query("SELECT enabled FROM automation_settings WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?.first().is_some_and(|r|r[0]=="1");
 let projects=db.query("SELECT id,title FROM active_workspace_entries WHERE project_ref=?1 AND user_id=?2 AND kind='project' ORDER BY title,id LIMIT 500",&[&o.project_ref,&o.user_id])?.iter().map(|r|json!({"id":r[0],"title":r[1]})).collect::<Vec<_>>();tx.commit()?;Ok(json!({"projects":projects,"rules":rules,"history":logs,"hasMore":history.len()>50,"automatic":enabled}))}
pub fn messages(path:&Path,o:&TaskOwner,offset:u32,unread:bool)->Result<Value,TaskError>{o.validate()?;if offset>200000{return Err(bad())}let(db,_)=connect(path)?;let rows=db.query("SELECT id,title,body,source_kind,source_id,is_read,created_at,COUNT(*) OVER() FROM automation_messages WHERE project_ref=?1 AND user_id=?2 AND (?3='0' OR is_read=0) ORDER BY created_at DESC,id LIMIT 51 OFFSET ?4",&[&o.project_ref,&o.user_id,if unread{"1"}else{"0"},&offset.to_string()])?;Ok(json!({"total":rows.first().and_then(|r|r[7].parse::<usize>().ok()).unwrap_or(0),"hasMore":rows.len()>50,"items":rows.iter().take(50).map(|r|json!({"id":r[0],"title":r[1],"body":r[2],"sourceKind":r[3],"sourceId":r[4],"read":r[5]=="1","at":r[6]})).collect::<Vec<_>>()}))}
pub fn read_message(path:&Path,o:&TaskOwner,id:&str,read:bool)->Result<(),TaskError>{o.validate()?;if !planning::id(id){return Err(bad())}let(db,_)=connect(path)?;db.query("UPDATE automation_messages SET is_read=?4 WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id,if read{"1"}else{"0"}])?;Ok(())}
fn stable(o:&TaskOwner,rule:&str,event:&str)->String{format!("{:x}",Sha256::digest(format!("metis.automation.v1:{}:{}:{rule}:{event}",o.project_ref,o.user_id)))[..32].to_string()}
fn reason(r:&Rule,now:jiff::Timestamp)->Result<(&'static str,jiff::civil::Date),TaskError>{
 let local=now.to_zoned(planning::zone(&r.time_zone)?);
 let day=local.date().to_string();
 let clock=format!("{:02}:{:02}",local.hour(),local.minute());
 let why=if r.lifecycle!="active"{"Kural çöp kutusunda."}
 else if !r.enabled{"Kural duraklatıldı."}
 else if day<r.start_date{"Başlangıç tarihi henüz gelmedi."}
 else if r.end_date.as_ref().is_some_and(|end|day>*end){"Bitiş tarihi geçti."}
 else if !r.weekdays.contains(&(local.weekday().to_monday_one_offset() as u8)){"Bugün seçili çalışma günlerinden biri değil."}
 else if clock<r.at{"Kontrol saati henüz gelmedi."}
 else{""};
 Ok((why,local.date()))
}
pub fn simulate(path:&Path,o:&TaskOwner,id:&str,p:&Value)->Result<Value,TaskError>{
 o.validate()?;if !planning::id(id){return Err(bad())}
 let r=parse(p)?;let (db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 let (why,today)=reason(&r,jiff::Timestamp::now())?;
 let missing=match &r.project_id{Some(key)=>!project_exists(&db,o,key)?,None=>false};
 let mut output=vec![];
 for c in conditions::evaluate(&db,o,id,&r,today)?{
   let title=c.render(&r.action_title,&today.to_string(),200);
   let body=c.render(&r.body,&today.to_string(),3000);
   output.push(json!({"id":stable(o,id,&c.event),"title":title,"body":body,"event":c.event,"action":r.action,"problem":if title.is_empty(){"Başlık boş."}else{""}}));
 }
 tx.commit()?;
 Ok(json!({"candidates":output,"simulation":true,"reason":if missing{"Bağlı proje bulunamadı."}else{why},"created":0,"blocked":0,"existing":0}))
}
pub fn run(path:&Path,o:&TaskOwner,selected:Option<&str>,expected:Option<&str>,preview:bool,automatic:bool)->Result<Value,TaskError>{run_at(path,o,selected,expected,preview,automatic,jiff::Timestamp::now())}
fn run_at(path:&Path,o:&TaskOwner,selected:Option<&str>,expected:Option<&str>,preview:bool,automatic:bool,now:jiff::Timestamp)->Result<Value,TaskError>{
 evaluate_run(path,o,selected,expected,preview,automatic,now,None)
}
pub fn reviewed(path:&Path,o:&TaskOwner,id:&str,digest:&str,preview:bool,ticket:Option<&str>)->Result<Value,TaskError>{
 if !preview&&ticket.is_none(){return Err(bad())}
 evaluate_run(path,o,Some(id),Some(digest),preview,false,jiff::Timestamp::now(),ticket)
}
fn evaluate_run(path:&Path,o:&TaskOwner,selected:Option<&str>,expected:Option<&str>,preview:bool,automatic:bool,now:jiff::Timestamp,ticket:Option<&str>)->Result<Value,TaskError>{
 o.validate()?;if selected.is_some_and(|s|!planning::id(s))||!automatic&&!preview&&(selected.is_none()||expected.is_none()){return Err(bad())}
 let cache=inbox::open(path)?;let ct=Transaction::begin(&cache)?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 if automatic&&!db.query("SELECT enabled FROM automation_settings WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?.first().is_some_and(|r|r[0]=="1"){return Ok(json!({"created":0,"blocked":0,"existing":0,"candidates":[]}))}
 if !preview{super::backup::ensure_send_allowed(&db,o)?;}
 let mut explanation="Koşula uyan yeni kayıt yok.";let mut found=false;
 let mut output=vec![];let mut created=0;let mut blocked=0;let mut existing=0;
 'rules:for row in db.query("SELECT id,payload FROM automation_rules WHERE project_ref=?1 AND user_id=?2 AND (?3='' OR id=?3) ORDER BY id",&[&o.project_ref,&o.user_id,selected.unwrap_or("")])?{
 let p:Value=serde_json::from_str(&row[1]).map_err(|_|bad())?;let r=parse(&p)?;if expected.is_some_and(|s|inbox::digest(&p).map_or(true,|d|d!=s)){return Err(TaskError::Conflict)}
 found=true;
 let (why,today)=reason(&r,now)?;
 if !why.is_empty(){explanation=why;continue}
 let day=today.to_string();
 let conflict=!cache.query("SELECT id FROM sync_conflicts WHERE project=?1 AND user_id=?2 AND entity='automation' AND id=?3",&[&o.project_ref,&o.user_id,&row[0]])?.is_empty();let missing=if let Some(v)=&r.project_id{!project_exists(&db,o,v)?}else{false};
 if missing{explanation="Bağlı proje bulunamadı veya arşivde."}
 for candidate in conditions::evaluate(&db,o,&row[0],&r,today)?{
 let event=&candidate.event;
 let source=&candidate.source;
 let key=stable(o,&row[0],&event);if db.query("SELECT id FROM automation_runs WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND status IN('done','existing')",&[&o.project_ref,&o.user_id,&key])?.len()>0{explanation="Bu dönem için işlem zaten tamamlandı.";continue}if created+existing>=100||preview&&output.len()>=100{break 'rules}
 let title=candidate.render(&r.action_title,&day,200);let body=candidate.render(&r.body,&day,3000);let problem=if title.is_empty(){"Oluşacak başlık boş; kural başlığını düzelt."}else if conflict{"Önce kuralın eşitleme çakışmasını çöz."}else if missing{"Bağlı proje bulunamadı veya arşivde."}else{""};if !automatic{output.push(json!({"id":key,"title":title,"body":body,"action":r.action,"event":event,"problem":problem}))}if preview{continue}
 let kind=if r.action=="notify"{"notification"}else{r.action.as_str()};let mut status="done";let mut message="İşlem tamamlandı.";
 if !problem.is_empty(){blocked+=1;status="blocked";message=problem;}else if kind=="notification"{
 db.query("INSERT INTO automation_messages VALUES(?1,?2,?3,?4,?5,?6,?7,0,?8) ON CONFLICT(project_ref,user_id,id) DO NOTHING",&[&o.project_ref,&o.user_id,&key,&title,&body,match r.trigger.as_str(){"taskDue"=>"task","goalDue"=>"goal","projectProgress"=>"project",_=>"automation"},if source.is_empty(){&row[0]}else{&source},&now.to_string()])?;created+=1;
 }else{
 let known=!db.query("SELECT id FROM cloud_bindings WHERE project_ref=?1 AND user_id=?2 AND entity=?3 AND id=?4 UNION ALL SELECT id FROM tasks WHERE project_ref=?1 AND user_id=?2 AND ?3='task' AND id=?4 UNION ALL SELECT id FROM workspace_entries WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND id=?4",&[&o.project_ref,&o.user_id,kind,&key])?.is_empty();
 if known{existing+=1;status="existing";message="Kayıt veya bulut silme kaydı zaten var; yeniden oluşturulmadı.";}else if kind=="task"{
 db.query("INSERT INTO tasks(id,project_ref,user_id,title) VALUES(?1,?2,?3,?4)",&[&key,&o.project_ref,&o.user_id,&title])?;db.query("INSERT INTO task_attributes(task_id,project_ref,user_id,project_id,due_date,priority) VALUES(?1,?2,?3,NULLIF(?4,''),?5,0)",&[&key,&o.project_ref,&o.user_id,r.project_id.as_deref().unwrap_or(""),&day])?;
 db.query("INSERT INTO task_outbox(project_ref,user_id,operation_id,task_id,kind,expected_revision,title) VALUES(?1,?2,lower(hex(randomblob(16))),?3,'create',0,?4)",&[&o.project_ref,&o.user_id,&key,&title])?;let mut work=super::work::empty();work["description"]=json!(body);super::work::put(&db,o,"task",&key,&work,false)?;created+=1;
 }else{let note=json!({"title":title,"body":body,"state":"active","pinned":false,"library":super::notes::empty()});inbox::write_local(&db,o,"note",&key,&note,false,false)?;created+=1;}}
 db.query("INSERT INTO automation_runs VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11) ON CONFLICT(project_ref,user_id,id) DO UPDATE SET status=excluded.status,output_kind=excluded.output_kind,output_id=excluded.output_id,title=excluded.title,message=excluded.message,created_at=excluded.created_at",&[&o.project_ref,&o.user_id,&key,&row[0],&event,status,kind,&key,&title,message,&now.to_string()])?;
 }}
 if selected.is_some()&&!found{return Err(TaskError::NotFound)}
 let fingerprint=inbox::digest(&json!([expected,output]))?;
 if ticket.is_some_and(|expected|expected!=fingerprint){return Err(TaskError::Conflict)}
 tx.commit()?;ct.commit()?;Ok(json!({"created":created,"blocked":blocked,"existing":existing,"candidates":output,"ticket":fingerprint,"reason":if output.is_empty(){explanation}else{""}}))
}
pub(super) fn validate_storage(db:&Connection,o:&TaskOwner)->Result<(),TaskError>{for row in db.query("SELECT id,payload FROM automation_rules WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?{if !planning::id(&row[0]){return Err(bad())}parse(&serde_json::from_str::<Value>(&row[1]).map_err(|_|bad())?)?;}Ok(())}

#[cfg(test)]mod tests{
 use super::*;use super::super::{tasks,backup};
 struct Temp(std::path::PathBuf);impl Temp{fn new()->Self{let p=std::env::temp_dir().join(format!("metis-automation-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));std::fs::create_dir(&p).unwrap();Self(p)}fn db(&self)->std::path::PathBuf{self.0.join("data.sqlite3")}}impl Drop for Temp{fn drop(&mut self){let _=std::fs::remove_dir_all(&self.0);}}
 fn owner()->TaskOwner{TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}
 fn base(action:&str)->Value{json!({"title":"Daily","enabled":true,"trigger":"daily","at":"09:00","timeZone":"Europe/Istanbul","startDate":"2026-12-01","weekdays":[1,2,3,4,5],"projectId":null,"action":action,"actionTitle":"Plan {date}","body":"Details","lifecycle":"active"})}
 fn when(s:&str)->jiff::Timestamp{s.parse().unwrap()}
 #[test]fn schedule_preview_once_cas_and_backup(){
 let t=Temp::new();let path=t.db();let o=owner();let id="a".repeat(32);let p=base("task");let r=save(&path,&o,&id,"",&p).unwrap();let digest=r["digest"].as_str();
 assert_eq!(run_at(&path,&o,Some(&id),digest,true,false,when("2026-12-02T05:59:00Z")).unwrap()["candidates"],json!([]));let now=when("2026-12-02T06:00:00Z");assert_eq!(run_at(&path,&o,Some(&id),digest,true,false,now).unwrap()["candidates"].as_array().unwrap().len(),1);
 let(db,_)=connect(&path).unwrap();assert_eq!(db.scalar("SELECT count(*) FROM tasks").unwrap(),"0");assert_eq!(run_at(&path,&o,None,None,false,true,now).unwrap()["created"],0);
 assert_eq!(run_at(&path,&o,Some(&id),digest,false,false,now).unwrap()["created"],1);assert_eq!(run_at(&path,&o,Some(&id),digest,false,false,now).unwrap()["created"],0);assert_eq!(db.scalar("SELECT count(*) FROM task_outbox").unwrap(),"1");assert_eq!(db.scalar("SELECT title FROM tasks").unwrap(),"Plan 2026-12-02");
 let key=db.scalar("SELECT id FROM tasks").unwrap();db.query("DELETE FROM tasks WHERE id=?1",&[&key]).unwrap();assert_eq!(run_at(&path,&o,Some(&id),digest,false,false,now).unwrap()["created"],0);
 let mut edited=p.clone();edited["title"]=json!("Edited");save(&path,&o,&id,digest.unwrap(),&edited).unwrap();assert!(run_at(&path,&o,Some(&id),digest,false,false,now).is_err());
 settings(&path,&o,true).unwrap();let snapshot=backup::collect(&db,&o).unwrap();let tx=Transaction::begin(&db).unwrap();backup::install(&db,&o,&snapshot).unwrap();tx.commit().unwrap();assert_eq!(list(&path,&o,0).unwrap()["automatic"],false);assert_eq!(list(&path,&o,0).unwrap()["history"].as_array().unwrap().len(),1);
 let mut legacy=backup::collect(&db,&o).unwrap();let count=legacy.tables.len();legacy.schema=21;legacy.tables.truncate(24);backup::normalize(&mut legacy);assert_eq!(legacy.schema,super::super::VERSION);assert_eq!(legacy.tables.len(),count);
 let second=Temp::new();save(&second.db(),&o,&id,"",&p).unwrap();run_at(&second.db(),&o,Some(&id),digest,false,false,now).unwrap();let(db2,_)=connect(&second.db()).unwrap();assert_eq!(db2.scalar("SELECT id FROM tasks").unwrap(),key);
 }
 #[test]fn task_due_notifications_retry_and_owner_isolation(){
 let t=Temp::new();let path=t.db();let o=owner();let id="b".repeat(32);let task="c".repeat(32);tasks::create(&path,&o,&task,"Source").unwrap();tasks::set_planning(&path,&o,&task,None,Some("2026-12-01"),0).unwrap();let mut p=base("notify");p["trigger"]=json!("taskDue");p["actionTitle"]=json!("Due: {source}");let r=save(&path,&o,&id,"",&p).unwrap();let digest=r["digest"].as_str();let now=when("2026-12-02T06:00:00Z");
 let cache=inbox::open(&path).unwrap();cache.query("INSERT INTO sync_conflicts VALUES(?1,?2,'automation',?3,'test')",&[&o.project_ref,&o.user_id,&id]).unwrap();assert_eq!(run_at(&path,&o,Some(&id),digest,false,false,now).unwrap()["blocked"],1);assert_eq!(messages(&path,&o,0,true).unwrap()["items"],json!([]));cache.query("DELETE FROM sync_conflicts WHERE id=?1",&[&id]).unwrap();
 assert_eq!(run_at(&path,&o,Some(&id),digest,false,false,now).unwrap()["created"],1);assert_eq!(run_at(&path,&o,Some(&id),digest,false,false,when("2026-12-03T06:00:00Z")).unwrap()["created"],0);let m=messages(&path,&o,0,true).unwrap();assert_eq!(m["items"][0]["title"],"Due: Source");read_message(&path,&o,m["items"][0]["id"].as_str().unwrap(),true).unwrap();assert_eq!(messages(&path,&o,0,true).unwrap()["items"],json!([]));
 let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};assert_eq!(list(&path,&other,0).unwrap()["rules"],json!([]));assert_eq!(messages(&path,&other,0,false).unwrap()["items"],json!([]));p["action"]=json!("task");assert!(parse(&p).is_err());
 let n="d".repeat(32);let note=save(&path,&o,&n,"",&base("note")).unwrap();run_at(&path,&o,Some(&n),note["digest"].as_str(),false,false,now).unwrap();let(db,_)=connect(&path).unwrap();assert_eq!(db.scalar("SELECT count(*) FROM workspace_entries WHERE kind='note'").unwrap(),"1");assert_eq!(db.scalar("SELECT count(*) FROM note_history").unwrap(),"1");
 }

 #[test]fn extended_conditions_preview_replay_and_expiry(){
  let t=Temp::new();let path=t.db();let o=owner();let now=when("2026-12-02T06:01:00Z");
  let task="a".repeat(32);let project="b".repeat(32);
  super::super::workspace::create(&path,&o,&project,"project","Project","","active",false).unwrap();
  tasks::create(&path,&o,&task,"Task one").unwrap();
  tasks::set_planning(&path,&o,&task,Some(&project),Some("2026-12-04"),0).unwrap();
  super::super::goals::create(&path,&o,&"c".repeat(32),"Goal","","active",Some("2026-12-05"),50).unwrap();
  super::super::finance::set_budget(&path,&o,"2026-12","A",10000).unwrap();
  super::super::finance::create(&path,&o,&"e".repeat(32),"expense","Test","A",8000,"2026-12-01").unwrap();
  let (db,_)=connect(&path).unwrap();
  for (i,(trigger,n)) in [("weekly",0),("goalDue",3),("budget",80),("projectProgress",100)].iter().enumerate(){
    let id=format!("{:032x}",i+1);let mut p=base("notify");p["trigger"]=json!(trigger);
    if *trigger=="weekly"{p["body"]=json!("{plan}")}else{p["threshold"]=json!(n)}
    if *trigger=="projectProgress"{
      p["projectId"]=json!(project);
      assert!(conditions::evaluate(&db,&o,&id,&parse(&p).unwrap(),"2026-12-02".parse().unwrap()).unwrap().is_empty());
      db.query("UPDATE tasks SET completed=1 WHERE id=?1",&[&task]).unwrap();
    }
    assert_eq!(inbox::canonical("automation",&p).unwrap(),p);
    let r=save(&path,&o,&id,"",&p).unwrap();let d=r["digest"].as_str();
    let report=run_at(&path,&o,Some(&id),d,true,false,now).unwrap();
    assert_eq!(report["candidates"].as_array().unwrap().len(),1,"{trigger}");
    if *trigger=="weekly"{assert!(report["candidates"][0]["body"].as_str().unwrap().contains("Task one"))}
    assert!(evaluate_run(&path,&o,Some(&id),d,false,false,now,Some("stale")).is_err());
    assert_eq!(evaluate_run(&path,&o,Some(&id),d,false,false,now,report["ticket"].as_str()).unwrap()["created"],1);
    assert_eq!(run_at(&path,&o,Some(&id),d,false,false,now).unwrap()["created"],0);
    p["endDate"]=json!("2026-12-01");assert!(!reason(&parse(&p).unwrap(),now).unwrap().0.is_empty());
  }
  assert_eq!(filtered(&path,&o,0,"done",&format!("{:032x}",1)).unwrap()["history"].as_array().unwrap().len(),1);
 }
}
