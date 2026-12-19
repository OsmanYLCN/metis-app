use super::{connect,inbox,planning,sqlite::{Connection,Transaction},tasks::{TaskOwner,TaskError}};
use serde::{Deserialize,Serialize};use serde_json::{Value,json};use std::path::Path;
fn bad()->TaskError{TaskError::InvalidInput}
#[derive(Clone,Serialize,Deserialize)]#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Reference{pub kind:String,pub id:String}
#[derive(Clone,Serialize,Deserialize)]#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Context{pub kind:String,pub id:String,pub title:String,pub text:String}
#[derive(Clone,Serialize,Deserialize)]#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct History{pub role:String,pub content:String}
#[derive(Clone,Serialize,Deserialize)]#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Turn{pub id:String,pub day:String,pub prompt:String,pub context:Vec<Context>,pub history:Vec<History>,pub provider:String,pub state:String,pub reply:String,pub model:String,pub input_tokens:u32,pub output_tokens:u32,pub truncated:bool,pub at:String}
#[derive(Clone,Serialize,Deserialize)]#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Thread{pub title:String,pub archived:bool,pub turns:Vec<Turn>,#[serde(default)]pub actions:Vec<Action>}
#[derive(Clone,Serialize,Deserialize)]#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Action{pub turn_id:String,pub kind:String,pub target_id:String,pub title:String,pub body:String,pub at:String}
fn action_valid(a:&Action)->bool{planning::id(&a.turn_id)&&planning::id(&a.target_id)&&matches!(a.kind.as_str(),"task"|"note")&&title(&a.title,200)&&a.title==a.title.trim()&&!a.title.chars().any(char::is_control)&&a.body.chars().count()<=6000&&!a.body.chars().any(|c|c.is_control()&&!matches!(c,'\n'|'\r'|'\t'))&&a.at.parse::<jiff::Timestamp>().is_ok()}
pub(super) fn parse(p:&Value)->Result<Thread,TaskError>{let t:Thread=serde_json::from_value(p.clone()).map_err(|_|bad())?;valid(&t)?;Ok(t)}
fn title(s:&str,max:usize)->bool{!s.trim().is_empty()&&s.chars().count()<=max&&!s.contains('\0')}
fn kind(s:&str)->bool{matches!(s,"task"|"note"|"project"|"goal"|"event"|"file")}
fn valid(t:&Thread)->Result<(),TaskError>{
 if !title(&t.title,120)||t.actions.len()>100||t.turns.len()>50{return Err(bad())}let mut ids=std::collections::HashSet::new();
 for r in &t.turns{if !planning::id(&r.id)||!ids.insert(&r.id)||!inbox::valid_day(&r.day)||r.at.parse::<jiff::Timestamp>().is_err()||!title(&r.prompt,4000)||r.context.len()>5||r.history.len()>6||r.reply.contains('\0')||r.input_tokens>1000000||r.output_tokens>1000000||r.reply.chars().count()>6000||r.model.len()>100||!matches!(r.provider.as_str(),"demo"|"openai"|"personal"|"ollama")||!matches!(r.state.as_str(),"pending"|"done")||r.state=="done"&&r.reply.is_empty(){return Err(bad())}
 for c in &r.context{if !kind(&c.kind)||!planning::id(&c.id)||!title(&c.title,200)||c.text.chars().count()>3000||c.text.contains('\0'){return Err(bad())}}
 for h in &r.history{if !matches!(h.role.as_str(),"user"|"assistant")||!title(&h.content,6000){return Err(bad())}}
 }let mut actions=std::collections::HashSet::new();for a in &t.actions{if !action_valid(a)||!actions.insert((&a.turn_id,&a.kind))||!t.turns.iter().any(|r|r.id==a.turn_id&&r.state=="done"){return Err(bad())}}
 if serde_json::to_vec(t).map_err(|_|bad())?.len()>1024*1024{return Err(bad())}Ok(())
}
fn read(db:&Connection,o:&TaskOwner,id:&str)->Result<Thread,TaskError>{let rows=db.query("SELECT payload FROM assistant_threads WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?;let r=rows.first().ok_or(TaskError::NotFound)?;let t=serde_json::from_str(&r[0]).map_err(|_|bad())?;valid(&t)?;Ok(t)}
fn packet(db:&Connection,o:&TaskOwner,id:&str,t:&Thread)->Result<Value,TaskError>{let p=serde_json::to_value(t).map_err(|_|bad())?;Ok(json!({"id":id,"payload":p,"digest":inbox::digest(&p)?,"shared":shared(db,o,id)?}))}
fn write(db:&Connection,o:&TaskOwner,id:&str,t:&Thread)->Result<Value,TaskError>{valid(t)?;db.query("INSERT INTO assistant_threads VALUES(?1,?2,?3,?4) ON CONFLICT(project_ref,user_id,id) DO UPDATE SET payload=excluded.payload",&[&o.project_ref,&o.user_id,id,&serde_json::to_string(t).map_err(|_|bad())?])?;packet(db,o,id,t)}
fn cas(t:&Thread,digest:&str)->Result<(),TaskError>{if inbox::digest(&serde_json::to_value(t).map_err(|_|bad())?)?!=digest{return Err(TaskError::Conflict)}Ok(())}
pub fn list(path:&Path,o:&TaskOwner,archived:bool,offset:u32)->Result<Value,TaskError>{o.validate()?;if offset>10000{return Err(bad())}let(db,_)=connect(path)?;
 let rows=db.query("SELECT id,payload FROM assistant_threads WHERE project_ref=?1 AND user_id=?2 AND json_extract(payload,'$.archived')=CAST(?3 AS INTEGER) ORDER BY COALESCE(json_extract(payload,'$.turns[#-1].at'),'') DESC,id LIMIT 51 OFFSET ?4",&[&o.project_ref,&o.user_id,if archived{"1"}else{"0"},&offset.to_string()])?;
 let mut items=vec![];for r in rows.iter().take(50){let t:Thread=serde_json::from_str(&r[1]).map_err(|_|bad())?;valid(&t)?;items.push(json!({"id":r[0],"title":t.title,"turns":t.turns.len(),"at":t.turns.last().map(|v|v.at.clone())}));}Ok(json!({"items":items,"hasMore":rows.len()>50}))}
pub fn get(path:&Path,o:&TaskOwner,id:&str)->Result<Value,TaskError>{o.validate()?;let(db,_)=connect(path)?;packet(&db,o,id,&read(&db,o,id)?)}
pub fn update(path:&Path,o:&TaskOwner,id:&str,digest:&str,name:&str,archived:bool)->Result<Value,TaskError>{o.validate()?;if !planning::id(id)||!title(name,120){return Err(bad())}let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let mut t=match read(&db,o,id){Ok(t)=>{cas(&t,digest)?;t},Err(TaskError::NotFound)if digest.is_empty()=>{if db.query("SELECT id FROM assistant_threads WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?.len()>=200{return Err(bad())}Thread{title:name.into(),archived,turns:vec![],actions:vec![]}},Err(e)=>return Err(e)};t.title=name.trim().into();t.archived=archived;let value=write(&db,o,id,&t)?;tx.commit()?;Ok(value)}
pub fn preview(path:&Path,o:&TaskOwner,refs:&[Reference])->Result<Vec<Context>,TaskError>{o.validate()?;let(db,_)=connect(path)?;context(&db,o,refs)}
fn context(db:&Connection,o:&TaskOwner,refs:&[Reference])->Result<Vec<Context>,TaskError>{
 if refs.len()>5{return Err(bad())}let mut seen=std::collections::HashSet::new();let mut out=vec![];
 for r in refs{if !kind(&r.kind)||!planning::id(&r.id)||!seen.insert((&r.kind,&r.id)){return Err(bad())}
 let sql=match r.kind.as_str(){
 "file"=>"SELECT json_extract(f.payload,'$.title'),substr(json_extract(d.payload,'$.ocr'),1,3000)
 FROM file_records f JOIN directory_items d ON d.project_ref=f.project_ref AND d.user_id=f.user_id AND d.id=f.id
 WHERE f.project_ref=?1 AND f.user_id=?2 AND f.id=?3 AND f.kind='file' AND json_extract(f.payload,'$.lifecycle')='active'
 AND length(trim(json_extract(d.payload,'$.ocr')))>0",
 "task"=>"SELECT title,COALESCE((SELECT json_extract(payload,'$.description') FROM work_details WHERE project_ref=?1 AND user_id=?2 AND kind='task' AND id=?3),'') FROM active_tasks WHERE project_ref=?1 AND user_id=?2 AND id=?3", "note"=>"SELECT title,body FROM active_workspace_entries WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND kind='note'", "project"=>"SELECT title,body FROM active_workspace_entries WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND kind='project'", "goal"=>"SELECT title,description FROM goals WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND state='active'",_=>"SELECT title,details FROM calendar_events WHERE project_ref=?1 AND user_id=?2 AND id=?3"};
 let rows=db.query(sql,&[&o.project_ref,&o.user_id,&r.id])?;let row=rows.first().ok_or(TaskError::NotFound)?;out.push(Context{kind:r.kind.clone(),id:r.id.clone(),title:row[0].chars().take(200).collect(),text:row[1].chars().take(3000).collect()});
 }Ok(out)
}
pub fn begin(path:&Path,o:&TaskOwner,id:&str,digest:&str,request:&str,prompt:&str,refs:&[Reference],expected_context:&str,with_history:bool,provider:&str)->Result<Value,TaskError>{
 o.validate()?;
 let (provider,model)=match provider.split_once(':'){
   Some((p,m)) if crate::assistant_device::valid_model(p,m)=>(p,m),
   None if matches!(provider,"demo"|"openai")=>(provider,""),
   _=>return Err(bad())
 };
 if !planning::id(id)||!planning::id(request)||!title(prompt,4000){return Err(bad())}
 let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;
 // A fresh conversation is only persisted with its first validated message.
 let fresh=||Thread{title:"Metis".into(),archived:false,turns:vec![],actions:vec![]};
 let mut t=if digest.is_empty(){fresh()}else{
   let existing=read(&db,o,id)?;
   cas(&existing,digest)?;
   existing
 };
 if t.archived||t.turns.iter().any(|r|r.id==request){return Err(TaskError::Conflict)}
 let ctx=context(&db,o,refs)?;if inbox::digest(&serde_json::to_value(&ctx).map_err(|_|bad())?)?!=expected_context{return Err(TaskError::Conflict)}
 let history=if with_history{t.turns.iter().filter(|r|r.state=="done").rev().take(3).collect::<Vec<_>>().into_iter().rev().flat_map(|r|vec![History{role:"user".into(),content:r.prompt.clone()},History{role:"assistant".into(),content:r.reply.clone()}]).collect()}else{vec![]};
 let now=jiff::Timestamp::now();let turn=Turn{id:request.into(),day:now.to_zoned(jiff::tz::TimeZone::UTC).date().to_string(),prompt:prompt.trim().into(),context:ctx,history,provider:provider.into(),state:"pending".into(),reply:String::new(),model:model.into(),input_tokens:0,output_tokens:0,truncated:false,at:now.to_string()};
 let body=json!({"requestId":turn.id,"day":turn.day,"prompt":turn.prompt,"context":turn.context,"history":turn.history,"consent":true});if serde_json::to_vec(&body).map_err(|_|bad())?.len()>32000{return Err(bad())}
 // Keep the wire format and reserve room for a reply and action receipts.
 // Compute history before rolling over. New storage segments are local by default.
 let rollover=t.turns.len()>=50 || serde_json::to_vec(&t).map_err(|_|bad())?.len()>896*1024;
 let key=if rollover{
   t=fresh();
   inbox::digest(&json!(["assistant-continuation-v1",o.project_ref,o.user_id,id,request]))?[..32].to_string()
 }else{id.to_owned()};
 if digest.is_empty()||rollover{
   let rows=db.query("SELECT id FROM assistant_threads WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?;
   if rows.len()>=200{return Err(bad())}
   if rows.iter().any(|row|row[0]==key){return Err(TaskError::Conflict)}
 }
 t.turns.push(turn);let value=write(&db,o,&key,&t)?;tx.commit()?;Ok(value)
}
pub fn finish(path:&Path,o:&TaskOwner,id:&str,request:&str,reply:&str,model:&str,input:u32,output:u32,truncated:bool)->Result<Value,TaskError>{o.validate()?;if !title(reply,6000)||model.len()>100||input>1000000||output>1000000{return Err(bad())}let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let mut t=read(&db,o,id)?;let r=t.turns.iter_mut().find(|r|r.id==request).ok_or(TaskError::NotFound)?;
 if r.state=="done"{if r.reply!=reply||r.model!=model||r.input_tokens!=input||r.output_tokens!=output||r.truncated!=truncated{return Err(TaskError::Conflict)}}else{r.state="done".into();r.reply=reply.into();r.model=model.into();r.input_tokens=input;r.output_tokens=output;r.truncated=truncated;}
 let value=write(&db,o,id,&t)?;tx.commit()?;Ok(value)
}
pub fn context_packet(path:&Path,o:&TaskOwner,refs:&[Reference])->Result<Value,TaskError>{let items=preview(path,o,refs)?;let value=serde_json::to_value(&items).map_err(|_|bad())?;Ok(json!({"items":items,"digest":inbox::digest(&value)?}))}
pub(super) fn validate_storage(db:&Connection,o:&TaskOwner)->Result<(),TaskError>{
 for r in db.query("SELECT id,payload FROM assistant_receipts WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?{let a:Action=serde_json::from_str(&r[1]).map_err(|_|bad())?;if !planning::id(&r[0])||r[0]!=a.target_id||!action_valid(&a){return Err(bad())}}
 for r in db.query("SELECT id FROM assistant_permissions WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?{if !planning::id(&r[0]){return Err(bad())}}
for r in db.query("SELECT id,payload FROM assistant_threads WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?{if !planning::id(&r[0]){return Err(bad())}valid(&serde_json::from_str(&r[1]).map_err(|_|bad())?)?;}Ok(())}


pub(super) fn shared(db:&Connection,o:&TaskOwner,id:&str)->Result<bool,TaskError>{Ok(!db.query("SELECT id FROM assistant_permissions WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?.is_empty())}
pub fn share(path:&Path,o:&TaskOwner,id:&str,digest:&str,consent:bool)->Result<Value,TaskError>{
 o.validate()?;if !consent{return Err(bad())}let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let t=read(&db,o,id)?;cas(&t,digest)?;super::backup::ensure_send_allowed(&db,o)?;
 db.query("INSERT OR IGNORE INTO assistant_permissions VALUES(?1,?2,?3)",&[&o.project_ref,&o.user_id,id])?;let result=packet(&db,o,id,&t)?;tx.commit()?;Ok(result)
}
pub(super) fn local(db:&Connection,o:&TaskOwner,id:&str)->Result<Option<Value>,TaskError>{match read(db,o,id){Ok(t)=>Ok(Some(serde_json::to_value(t).map_err(|_|bad())?)),Err(TaskError::NotFound)=>Ok(None),Err(e)=>Err(e)}}
pub(super) fn import(db:&Connection,o:&TaskOwner,id:&str,p:&Value,deleted:bool)->Result<(),TaskError>{
 if deleted{return Err(bad())}let t=parse(p)?;
 if db.query("SELECT id FROM assistant_threads WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?.is_empty()&&db.query("SELECT id FROM assistant_threads WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?.len()>=200{return Err(bad())}
 write(db,o,id,&t)?;db.query("INSERT OR IGNORE INTO assistant_permissions VALUES(?1,?2,?3)",&[&o.project_ref,&o.user_id,id])?;
 // Imported receipts are audit history only. Never execute a remote or provider action.
 for a in &t.actions{db.query("INSERT OR IGNORE INTO assistant_receipts VALUES(?1,?2,?3,?4)",&[&o.project_ref,&o.user_id,&a.target_id,&serde_json::to_string(a).map_err(|_|bad())?])?;}Ok(())
}
pub fn apply_action(path:&Path,o:&TaskOwner,id:&str,digest:&str,turn:&str,kind:&str,name:&str,body:&str,consent:bool)->Result<Value,TaskError>{
 o.validate()?;if !consent{return Err(bad())}
 let key=inbox::digest(&json!(["assistant-action-v1",o.project_ref,o.user_id,id,turn,kind]))?[..32].to_string();
 let a=Action{turn_id:turn.into(),kind:kind.into(),target_id:key.clone(),title:name.into(),body:body.into(),at:jiff::Timestamp::now().to_string()};if !action_valid(&a){return Err(bad())}
 let cache=inbox::open(path)?;let ct=Transaction::begin(&cache)?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let mut t=read(&db,o,id)?;
 let prior=db.query("SELECT payload FROM assistant_receipts WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,&key])?;
 if let Some(r)=prior.first(){let prior:Action=serde_json::from_str(&r[0]).map_err(|_|bad())?;if prior.kind!=kind||prior.turn_id!=turn||prior.title!=name||prior.body!=body{return Err(TaskError::Conflict)}let result=json!({"thread":packet(&db,o,id,&t)?,"action":prior,"replay":true});tx.commit()?;ct.commit()?;return Ok(result)}
 cas(&t,digest)?;if t.archived||!t.turns.iter().any(|r|r.id==turn&&r.state=="done")||t.actions.iter().any(|a|a.turn_id==turn&&a.kind==kind){return Err(TaskError::Conflict)}
 super::backup::ensure_send_allowed(&db,o)?;super::merge::ensure_clear(&cache,o,"assistant",id)?;
 if !db.query("SELECT id FROM cloud_bindings WHERE project_ref=?1 AND user_id=?2 AND entity=?3 AND id=?4 UNION ALL SELECT id FROM tasks WHERE project_ref=?1 AND user_id=?2 AND id=?4 UNION ALL SELECT id FROM workspace_entries WHERE project_ref=?1 AND user_id=?2 AND id=?4",&[&o.project_ref,&o.user_id,kind,&key])?.is_empty(){return Err(TaskError::Conflict)}
 if kind=="task"{
 db.query("INSERT INTO tasks(id,project_ref,user_id,title) VALUES(?1,?2,?3,?4)",&[&key,&o.project_ref,&o.user_id,name])?;
 db.query("INSERT INTO task_outbox(project_ref,user_id,operation_id,task_id,kind,expected_revision,title) VALUES(?1,?2,lower(hex(randomblob(16))),?3,'create',0,?4)",&[&o.project_ref,&o.user_id,&key,name])?;
 let mut work=super::work::empty();work["description"]=json!(body);super::work::put(&db,o,"task",&key,&work,false)?;
 }else{inbox::write_local(&db,o,"note",&key,&json!({"title":name,"body":body,"state":"active","pinned":false,"library":super::notes::empty()}),false,false)?;}
 db.query("INSERT INTO assistant_receipts VALUES(?1,?2,?3,?4)",&[&o.project_ref,&o.user_id,&key,&serde_json::to_string(&a).map_err(|_|bad())?])?;
 t.actions.push(a.clone());let result=json!({"thread":write(&db,o,id,&t)?,"action":a,"replay":false});tx.commit()?;ct.commit()?;Ok(result)
}

#[cfg(test)]mod tests{
 use super::*;
 struct Temp(std::path::PathBuf);impl Temp{fn new()->Self{let p=std::env::temp_dir().join(format!("metis-assistant-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));std::fs::create_dir(&p).unwrap();Self(p)}fn db(&self)->std::path::PathBuf{self.0.join("data.sqlite3")}}impl Drop for Temp{fn drop(&mut self){let _=std::fs::remove_dir_all(&self.0);}}
 fn owner()->TaskOwner{TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}
 #[test]fn selected_context_cas_account_and_pending_recovery(){
  let t=Temp::new();let path=t.db();let o=owner();let task="a".repeat(32);let chat="b".repeat(32);let request="c".repeat(32);super::super::tasks::create(&path,&o,&task,"First").unwrap();let refs=vec![Reference{kind:"task".into(),id:task.clone()}];
  let p=context_packet(&path,&o,&refs).unwrap();assert_eq!(p["items"][0]["title"],"First");assert_eq!(context_packet(&path,&o,&[]).unwrap()["items"],json!([]));
  let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};assert!(preview(&path,&other,&refs).is_err());assert!(preview(&path,&o,&[Reference{kind:"finance".into(),id:task.clone()}]).is_err());
  let thread=update(&path,&o,&chat,"","Chat",false).unwrap();super::super::tasks::rename(&path,&o,&task,"Changed","First").unwrap();assert!(begin(&path,&o,&chat,thread["digest"].as_str().unwrap(),&request,"Plan",&refs,p["digest"].as_str().unwrap(),false,"demo").is_err());
  let ctx=context_packet(&path,&o,&refs).unwrap();begin(&path,&o,&chat,thread["digest"].as_str().unwrap(),&request,"Plan",&refs,ctx["digest"].as_str().unwrap(),false,"demo").unwrap();assert_eq!(get(&path,&o,&chat).unwrap()["payload"]["turns"][0]["state"],"pending");assert!(get(&path,&other,&chat).is_err());
  finish(&path,&o,&chat,&request,"A suggestion","local-demo",0,0,false).unwrap();finish(&path,&o,&chat,&request,"A suggestion","local-demo",0,0,false).unwrap();assert!(finish(&path,&o,&chat,&request,"Overwrite","local-demo",0,0,false).is_err());
  let(db,_)=connect(&path).unwrap();assert_eq!(db.scalar("SELECT count(*) FROM tasks").unwrap(),"1");assert_eq!(db.scalar("SELECT title FROM tasks").unwrap(),"Changed");
  let snapshot=super::super::backup::collect(&db,&o).unwrap();let tx=Transaction::begin(&db).unwrap();super::super::backup::install(&db,&o,&snapshot).unwrap();tx.commit().unwrap();assert_eq!(get(&path,&o,&chat).unwrap()["payload"]["turns"][0]["reply"],"A suggestion");
 }
 #[test]fn continuous_chat_preserves_older_messages_and_consent(){
  let tmp=Temp::new();let path=tmp.db();let o=owner();let chat="a".repeat(32);
  let ctx=context_packet(&path,&o,&[]).unwrap();
  let mut digest=String::new();
  for n in 1..=51{
   let request=format!("{n:032x}");
   let current=begin(&path,&o,&chat,&digest,&request,"Question",&[],ctx["digest"].as_str().unwrap(),true,"demo").unwrap();
   let key=current["id"].as_str().unwrap();
   if n==51{
    assert_ne!(key,chat);assert_eq!(current["payload"]["turns"][0]["history"].as_array().unwrap().len(),6);
    assert_eq!(current["shared"],false);
   }
   let done=finish(&path,&o,key,&request,"OK","demo",0,0,false).unwrap();
   digest=done["digest"].as_str().unwrap().into();
  }
  assert_eq!(get(&path,&o,&chat).unwrap()["payload"]["turns"].as_array().unwrap().len(),50);
  assert!(begin(&path,&o,&chat,"",&"b".repeat(32),"overwrite",&[],ctx["digest"].as_str().unwrap(),false,"demo").is_err());
 }
 #[test]fn history_is_explicit_bounded_and_archive_blocks_send(){
  let t=Temp::new();let path=t.db();let o=owner();let chat="a".repeat(32);let mut record=update(&path,&o,&chat,"","History",false).unwrap();let ctx=context_packet(&path,&o,&[]).unwrap();
  for n in 1..=5{let req=format!("{n:032x}");record=begin(&path,&o,&chat,record["digest"].as_str().unwrap(),&req,"Question",&[],ctx["digest"].as_str().unwrap(),n==5,"demo").unwrap();assert_eq!(record["payload"]["turns"][n-1]["history"].as_array().unwrap().len(),if n==5{6}else{0});record=finish(&path,&o,&chat,&req,"Answer","local-demo",0,0,false).unwrap();}
  record=update(&path,&o,&chat,record["digest"].as_str().unwrap(),"Archived",true).unwrap();assert!(begin(&path,&o,&chat,record["digest"].as_str().unwrap(),&"e".repeat(32),"Question",&[],ctx["digest"].as_str().unwrap(),false,"demo").is_err());assert_eq!(list(&path,&o,false,0).unwrap()["items"],json!([]));assert_eq!(list(&path,&o,true,0).unwrap()["items"].as_array().unwrap().len(),1);
  let(db,_)=connect(&path).unwrap();let mut legacy=super::super::backup::collect(&db,&o).unwrap();let count=legacy.tables.len();legacy.schema=23;legacy.tables.truncate(28);super::super::backup::normalize(&mut legacy);assert_eq!(legacy.schema,super::super::VERSION);assert_eq!(legacy.tables.len(),count);
 }
 #[test]fn device_providers_round_trip(){
  let t=Temp::new();let path=t.db();let o=owner();
  let ctx=context_packet(&path,&o,&[]).unwrap();
  for (i,p) in ["ollama:local:1b","personal:example"].iter().enumerate(){
   let id=format!("{:032x}",i+1);let request="e".repeat(32);
   let turn=begin(&path,&o,&id,"",&request,"Question",&[],ctx["digest"].as_str().unwrap(),false,p).unwrap();
   let (provider,model)=p.split_once(':').unwrap();
   assert_eq!(turn["payload"]["turns"][0]["model"],model);
   assert_eq!(turn["payload"]["turns"][0]["provider"],provider);
   finish(&path,&o,&id,&request,"Answer",model,1,2,false).unwrap();
  }
 }
 #[test]fn approved_actions_sync_consent_receipts_and_conflicts(){
  let temp=Temp::new();let other=Temp::new();let path=temp.db();let o=owner();let chat="b".repeat(32);let turn="c".repeat(32);let ctx=context_packet(&path,&o,&[]).unwrap();
  let t=update(&path,&o,&chat,"","Shared chat",false).unwrap();begin(&path,&o,&chat,t["digest"].as_str().unwrap(),&turn,"Plan",&[],ctx["digest"].as_str().unwrap(),false,"demo").unwrap();let t=finish(&path,&o,&chat,&turn,"Suggested work","demo",0,0,false).unwrap();
  assert!(!super::super::outbound::list(&path,&o,0).unwrap().iter().any(|r|r.entity=="assistant"));
  let args=(&path,&o,chat.as_str(),t["digest"].as_str().unwrap(),turn.as_str());
  assert!(apply_action(args.0,args.1,args.2,args.3,args.4,"task","Approved task","Details",false).is_err());
  assert!(apply_action(args.0,args.1,args.2,"stale",args.4,"task","Approved task","Details",true).is_err());
  let result=apply_action(args.0,args.1,args.2,args.3,args.4,"task","Approved task","Details",true).unwrap();let target=result["action"]["targetId"].as_str().unwrap();
  assert_eq!(apply_action(args.0,args.1,args.2,args.3,args.4,"task","Approved task","Details",true).unwrap()["replay"],true);
  assert!(apply_action(args.0,args.1,args.2,args.3,args.4,"task","Changed title","Details",true).is_err());
  let current=result["thread"].clone();let note=apply_action(&path,&o,&chat,current["digest"].as_str().unwrap(),&turn,"note","Saved thought","Approved note body",true).unwrap();let current=note["thread"].clone();
  let(db,_)=connect(&path).unwrap();assert_eq!(db.scalar("SELECT count(*) FROM tasks").unwrap(),"1");assert_eq!(db.scalar("SELECT count(*) FROM task_outbox").unwrap(),"1");assert_eq!(db.scalar("SELECT count(*) FROM workspace_entries").unwrap(),"1");
  assert!(share(&path,&o,&chat,current["digest"].as_str().unwrap(),false).is_err());share(&path,&o,&chat,current["digest"].as_str().unwrap(),true).unwrap();
  let candidate=super::super::outbound::list(&path,&o,0).unwrap().into_iter().find(|r|r.entity=="assistant").unwrap();let op=super::super::outbound::prepare(&path,&o,"assistant",&chat,&candidate.digest,"","").unwrap();super::super::outbound::acknowledge(&path,&o,"assistant",&chat,&op.operation_id,1).unwrap();
  let mut snapshot=op.payload.clone();snapshot["id"]=json!(chat);snapshot["revision"]=json!(1);snapshot["deletedAt"]=Value::Null;
  let page=|pos:i64,revision:i64,p:Value|inbox::Page{contract_version:1,has_more:false,next_cursor:format!("{}.{}.{pos}","a".repeat(32),o.user_id.replace('-',"")),items:vec![inbox::Change{position:pos.to_string(),entity:"assistant".into(),entity_id:chat.clone(),revision,deleted:false,snapshot:p}]};
  inbox::stage(&other.db(),&o,"",page(1,1,snapshot.clone())).unwrap();let diff=inbox::compare(&other.db(),&o,0).unwrap().items.remove(0);inbox::apply(&other.db(),&o,"assistant",&chat,&diff.local_digest,&diff.cloud_digest).unwrap();
  let remote=get(&other.db(),&o,&chat).unwrap();assert_eq!(remote["shared"],true);assert_eq!(remote["payload"]["actions"].as_array().unwrap().len(),2);let(remote_db,_)=connect(&other.db()).unwrap();assert_eq!(remote_db.scalar("SELECT count(*) FROM tasks").unwrap(),"0");
  assert_eq!(apply_action(&other.db(),&o,&chat,remote["digest"].as_str().unwrap(),&turn,"task","Approved task","Details",true).unwrap()["replay"],true);assert_eq!(remote_db.scalar("SELECT count(*) FROM tasks").unwrap(),"0");
  assert_eq!(result["action"]["targetId"],target);
  let cursor=inbox::stage(&path,&o,"",page(1,1,snapshot.clone())).unwrap().cursor;let local=get(&path,&o,&chat).unwrap();update(&path,&o,&chat,local["digest"].as_str().unwrap(),"Local title",false).unwrap();snapshot["title"]=json!("Cloud title");snapshot["revision"]=json!(2);inbox::stage(&path,&o,&cursor,page(2,2,snapshot)).unwrap();assert_eq!(super::super::merge::run(&path,&o,0).unwrap().conflicts,1);
  let conflict=super::super::merge::conflicts(&path,&o,0).unwrap().remove(0);assert!(apply_action(&path,&o,&chat,"stale",&turn,"note","No","No",true).is_err());super::super::merge::resolve(&path,&o,"assistant",&chat,&conflict.digest,"cloud").unwrap();assert_eq!(get(&path,&o,&chat).unwrap()["payload"]["title"],"Cloud title");
  let snapshot=super::super::backup::collect(&db,&o).unwrap();let tx=Transaction::begin(&db).unwrap();super::super::backup::install(&db,&o,&snapshot).unwrap();tx.commit().unwrap();validate_storage(&db,&o).unwrap();assert_eq!(db.scalar("SELECT count(*) FROM assistant_receipts").unwrap(),"2");
 }

}
