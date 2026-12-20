use super::{connect,inbox,sqlite::{Connection,Transaction},tasks::{TaskError,TaskOwner}};
use serde_json::{Value,json};use std::{path::Path,collections::HashSet,io::{Read,Write}};
fn bad()->TaskError{TaskError::InvalidInput}
pub(super) fn empty()->Value{json!({"collection":"","tags":[],"lifecycle":"active"})}
fn text(s:&str,max:usize)->bool{s.chars().count()<=max&&s.trim()==s&&!s.chars().any(char::is_control)}
pub(super) fn valid(v:&Value)->bool{
 let Some(m)=v.as_object()else{return false};if m.len()!=3||!v["collection"].as_str().is_some_and(|s|text(s,80))||!matches!(v["lifecycle"].as_str(),Some("active"|"archived"|"trashed")){return false}
 let Some(tags)=v["tags"].as_array()else{return false};let mut seen=HashSet::new();tags.len()<=20&&tags.iter().all(|v|v.as_str().is_some_and(|s|!s.is_empty()&&text(s,40)&&seen.insert(s.to_lowercase())))
}
pub(super) fn value(db:&Connection,o:&TaskOwner,id:&str)->Result<Value,TaskError>{let rows=db.query("SELECT payload FROM note_details WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?;rows.first().map(|r|serde_json::from_str(&r[0]).map_err(|_|bad())).unwrap_or_else(||Ok(empty()))}
pub(super) fn put(db:&Connection,o:&TaskOwner,id:&str,v:&Value,deleted:bool)->Result<(),TaskError>{if !valid(v){return Err(bad())}if deleted{db.query("DELETE FROM note_details WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?;}else{db.query("INSERT INTO note_details VALUES(?1,?2,?3,?4) ON CONFLICT(project_ref,user_id,id) DO UPDATE SET payload=excluded.payload",&[&o.project_ref,&o.user_id,id,&v.to_string()])?;}Ok(())}
pub(super) fn remember(db:&Connection,o:&TaskOwner,id:&str,p:&Option<Value>)->Result<(),TaskError>{
 let Some(p)=p else{return Ok(())};let last=db.query("SELECT payload FROM note_history WHERE project_ref=?1 AND user_id=?2 AND record_id=?3 ORDER BY version DESC LIMIT 1",&[&o.project_ref,&o.user_id,id])?;
 if last.first().is_some_and(|r|r[0]==p.to_string()){return Ok(())}
 db.query("INSERT INTO note_history(project_ref,user_id,id,record_id,payload,version) VALUES(?1,?2,lower(hex(randomblob(16))),?3,?4,(SELECT coalesce(max(version),0)+1 FROM note_history WHERE project_ref=?1 AND user_id=?2 AND record_id=?3))",&[&o.project_ref,&o.user_id,id,&p.to_string()])?;
 db.query("DELETE FROM note_history WHERE project_ref=?1 AND user_id=?2 AND record_id=?3 AND id NOT IN(SELECT id FROM note_history WHERE project_ref=?1 AND user_id=?2 AND record_id=?3 ORDER BY version DESC LIMIT 50)",&[&o.project_ref,&o.user_id,id])?;Ok(())
}
fn record(db:&Connection,o:&TaskOwner,id:&str)->Result<Value,TaskError>{let p=inbox::local(db,o,"note",id,&json!({}))?.ok_or(TaskError::NotFound)?;let history=db.query("SELECT id,payload,created_at,version FROM note_history WHERE project_ref=?1 AND user_id=?2 AND record_id=?3 ORDER BY version DESC LIMIT 50",&[&o.project_ref,&o.user_id,id])?.iter().map(|r|Ok(json!({"id":r[0],"payload":serde_json::from_str::<Value>(&r[1]).map_err(|_|bad())?,"at":r[2],"version":r[3].parse::<i64>().map_err(|_|bad())?}))).collect::<Result<Vec<_>,TaskError>>()?;Ok(json!({"id":id,"payload":p,"digest":inbox::digest(&p)?,"history":history}))}
pub fn get(path:&Path,o:&TaskOwner,id:&str)->Result<Value,TaskError>{o.validate()?;if !super::planning::id(id){return Err(bad())}let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let r=record(&db,o,id)?;tx.commit()?;Ok(r)}
pub fn save(path:&Path,o:&TaskOwner,id:&str,digest:&str,p:&Value)->Result<Value,TaskError>{
 o.validate()?;if !super::planning::id(id){return Err(bad())}let p=inbox::canonical("note",p)?;if !inbox::import_valid("note",&p){return Err(bad())}
 let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let before=inbox::local(&db,o,"note",id,&json!({}))?;
 if before.as_ref()==Some(&p){let r=record(&db,o,id)?;tx.commit()?;return Ok(r)}
 if let Some(b)=&before{if inbox::digest(b)?!=digest{return Err(TaskError::Conflict)}}else if !digest.is_empty(){return Err(TaskError::NotFound)}
 inbox::write_local(&db,o,"note",id,&p,false,before.is_some())?;let r=record(&db,o,id)?;tx.commit()?;Ok(r)
}
pub fn list(path:&Path,o:&TaskOwner,query:&str,collection:&str,tag:&str,lifecycle:&str,pinned:bool,sort:&str,offset:u32)->Result<Value,TaskError>{
 o.validate()?;if query.chars().count()>100||!text(collection,80)||!text(tag,40)||!matches!(lifecycle,"active"|"archived"|"trashed"|"all")||!matches!(sort,"updated"|"title"|"created")||offset>200000{return Err(bad())}
 let(db,_)=connect(path)?;let tx=Transaction::read(&db)?;let mut total=0usize;let mut rows=Vec::with_capacity(50);let mut collections=std::collections::BTreeSet::new();let mut tags=std::collections::BTreeSet::new();
 let mut pages=Vec::new();
 let order=match sort{"title"=>"title COLLATE NOCASE,e.id","created"=>"created_at DESC,e.id",_=>"pinned DESC,updated_at DESC,e.id"};
 let fold=|s:&str|s.replace('I',"ı").replace('İ',"i").to_lowercase();let needle=fold(query);
 db.visit::<TaskError>(&format!("SELECT e.id,e.title,e.body,e.pinned,e.updated_at,COALESCE(n.payload,'{{\"collection\":\"\",\"tags\":[],\"lifecycle\":\"active\"}}') FROM workspace_entries e LEFT JOIN note_details n ON n.project_ref=e.project_ref AND n.user_id=e.user_id AND n.id=e.id WHERE e.project_ref=?1 AND e.user_id=?2 AND e.kind='note' ORDER BY e.{}",order),&[&o.project_ref,&o.user_id],|r|{
 let m:Value=serde_json::from_str(&r[5]).map_err(|_|bad())?;if !valid(&m){return Err(bad())}let c=m["collection"].as_str().unwrap();let t=m["tags"].as_array().unwrap();if !c.is_empty(){collections.insert(c.to_owned());}for v in t{tags.insert(v.as_str().unwrap().to_owned());}
 // Build the active page graph before filtering or paging the visible list.
 if m["lifecycle"]=="active"{
   let mut code=false;
   let mut links=std::collections::BTreeSet::new();
   for line in r[2].lines(){
     if line.trim_start().starts_with("```"){code=!code;continue}
     if code{continue}
     for part in line.split("](metis-note:").skip(1){
       if let Some(id)=part.get(..32){
         if part.as_bytes().get(32)==Some(&b')')&&super::planning::id(id){links.insert(id);}
       }
     }
   }
   let meta=r[2].rsplit_once("\n<!--metis-page-v1:").map(|(_,v)|v).filter(|v|v.len()<2048&&v.ends_with("-->")).unwrap_or("");
   pages.push(json!({"id":r[0],"title":r[1],"collection":c,"meta":meta,"links":links}));
 }
 if lifecycle!="all"&&m["lifecycle"]!=lifecycle||pinned&&r[3]!="1"||!collection.is_empty()&&c!=collection||!tag.is_empty()&&!t.iter().any(|v|v==tag){return Ok(true)}
 if !needle.is_empty()&&!fold(&format!("{} {} {} {}",r[1],r[2],c,t.iter().map(|v|v.as_str().unwrap()).collect::<Vec<_>>().join(" "))).contains(&needle){return Ok(true)}
 total+=1;
 if total<=offset as usize || rows.len()==50{return Ok(true)}
 rows.push(json!({"id":r[0],"title":r[1],"excerpt":r[2].split("\n<!--metis-page-v1:").next().unwrap_or("").chars().take(140).collect::<String>(),"pinned":r[3]=="1","updatedAt":r[4],"library":m}));
 Ok(true)
 })?;
 let result=json!({"pages":pages,"items":rows,"total":total,"hasMore":total>offset as usize+50,"collections":collections,"tags":tags});tx.commit()?;Ok(result)
}
// Only an OS file chooser supplies paths. No renderer-supplied filesystem paths.
pub fn import_markdown(o:&TaskOwner)->Result<Option<Value>,TaskError>{o.validate()?;let Some(path)=rfd::FileDialog::new().add_filter("Markdown / UTF-8 metin",&["md","txt","markdown"]).pick_file()else{return Ok(None)};let mut bytes=vec![];std::fs::File::open(&path).map_err(|_|bad())?.take(80004).read_to_end(&mut bytes).map_err(|_|bad())?;let body=String::from_utf8(bytes).map_err(|_|bad())?.trim_start_matches('\u{feff}').to_owned();let title=path.file_stem().and_then(|s|s.to_str()).unwrap_or("İçe aktarılan not").chars().filter(|c|!c.is_control()).take(200).collect::<String>();let p=json!({"title":title.trim(),"body":body,"state":"active","pinned":false,"library":empty()});if !inbox::import_valid("note",&p){return Err(bad())}Ok(Some(p))}
pub fn export_markdown(o:&TaskOwner,p:&Value)->Result<bool,TaskError>{o.validate()?;if !inbox::import_valid("note",p){return Err(bad())}let Some(path)=rfd::FileDialog::new().add_filter("Markdown",&["md"]).set_file_name("metis-not.md").save_file()else{return Ok(false)};if path.extension().and_then(|s|s.to_str()).is_none_or(|s|!s.eq_ignore_ascii_case("md")){return Err(bad())}let temporary=path.with_file_name(format!(".metis-export-{}-{}.tmp",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|_|bad())?.as_nanos()));
 let mut f=std::fs::OpenOptions::new().write(true).create_new(true).open(&temporary).map_err(|_|bad())?;
 let result=(||{f.write_all(p["body"].as_str().ok_or_else(bad)?.as_bytes()).map_err(|_|bad())?;f.sync_all().map_err(|_|bad())?;drop(f);std::fs::rename(&temporary,&path).map_err(|_|bad())?;Ok(true)})();if result.is_err(){let _=std::fs::remove_file(&temporary);}result}


#[cfg(test)]
mod tests{
 use super::*;use super::super::{workspace,backup,outbound,merge};
 struct Temp(std::path::PathBuf);impl Temp{fn new()->Self{let p=std::env::temp_dir().join(format!("metis-notes-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));std::fs::create_dir(&p).unwrap();Self(p)}fn db(&self)->std::path::PathBuf{self.0.join("data.sqlite3")}}impl Drop for Temp{fn drop(&mut self){let _=std::fs::remove_dir_all(&self.0);}}
 fn owner()->TaskOwner{TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}
 #[test]
 fn d2_page_graph_precedes_list_filters(){
  let t=Temp::new();let path=t.db();let o=owner();let id="a".repeat(32);
  let linked="b".repeat(32);
  let body=format!("[Plan](metis-note:{linked})\n```\n[Example](metis-note:{id})\n```\n<!--metis-page-v1:%5B%22%22%2C%22Work%22%2C%22%22%2C1%5D-->");
  let payload=json!({"title":"Plan","body":body,"library":empty(),"state":"active","pinned":false});
  save(&path,&o,&id,"",&payload).unwrap();
  let page=list(&path,&o,"missing","","","active",false,"updated",0).unwrap();
  assert_eq!(page["total"],0);
  assert_eq!(page["pages"][0]["links"],json!([linked]));
  assert!(page["pages"][0]["meta"].as_str().unwrap().contains("Work"));
 }
 #[test]fn legacy_notes_history_restore_filters_and_backup(){
  let t=Temp::new();let path=t.db();let o=owner();let id="a".repeat(32);
  workspace::create(&path,&o,&id,"note","Old note","Original body","active",false).unwrap();let old=get(&path,&o,&id).unwrap();assert_eq!(old["payload"]["library"],empty());
  let mut p=old["payload"].clone();p["body"]=json!("# New body");p["library"]=json!({"collection":"Research","tags":["Source"],"lifecycle":"active"});
  let r=save(&path,&o,&id,old["digest"].as_str().unwrap(),&p).unwrap();let again=save(&path,&o,&id,old["digest"].as_str().unwrap(),&p).unwrap();assert_eq!(r,again);assert_eq!(r["history"].as_array().unwrap().len(),2);
  assert_eq!(list(&path,&o,"new","Research","Source","active",false,"updated",0).unwrap()["total"],1);
  assert_eq!(list(&path,&o,"","Other","","all",false,"title",0).unwrap()["total"],0);
  let mut archive=p.clone();archive["library"]["lifecycle"]=json!("trashed");let r=save(&path,&o,&id,r["digest"].as_str().unwrap(),&archive).unwrap();assert!(workspace::list(&path,&o,"note","",0).unwrap().items.is_empty());assert_eq!(list(&path,&o,"","","","trashed",false,"created",0).unwrap()["total"],1);
  assert!(save(&path,&o,&id,"stale",&p).is_err());save(&path,&o,&id,r["digest"].as_str().unwrap(),&old["payload"]).unwrap();assert_eq!(get(&path,&o,&id).unwrap()["payload"]["body"],"Original body");
  let before=get(&path,&o,&id).unwrap();let(db,_)=connect(&path).unwrap();let snapshot=backup::collect(&db,&o).unwrap();let tx=Transaction::begin(&db).unwrap();backup::install(&db,&o,&snapshot).unwrap();tx.commit().unwrap();assert_eq!(get(&path,&o,&id).unwrap(),before);
  let mut legacy=backup::collect(&db,&o).unwrap();legacy.schema=19;legacy.tables.truncate(19);backup::normalize(&mut legacy);assert_eq!(legacy.schema,super::super::VERSION);assert_eq!(legacy.tables.len(),snapshot.tables.len());backup::validate(&legacy,&o).unwrap();
 }
 #[test]fn notes_sync_ownership_and_validation(){
  let t=Temp::new();let path=t.db();let o=owner();let id="b".repeat(32);let p=json!({"title":"Synced note","body":"Text","pinned":true,"state":"active","library":{"collection":"Ideas","tags":["tag"],"lifecycle":"active"}});
  let r=save(&path,&o,&id,"",&p).unwrap();let op=outbound::prepare(&path,&o,"note",&id,r["digest"].as_str().unwrap(),"","").unwrap();assert_eq!(op.payload["library"],p["library"]);outbound::acknowledge(&path,&o,"note",&id,&op.operation_id,1).unwrap();
  let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};assert!(get(&path,&other,&id).is_err());assert_eq!(list(&path,&other,"","","","all",false,"updated",0).unwrap()["total"],0);
  let mut invalid=p.clone();invalid["library"]["tags"]=json!(["Tag","tag"]);assert!(save(&path,&o,&id,r["digest"].as_str().unwrap(),&invalid).is_err());
  let second=Temp::new();let(db,_)=connect(&second.db()).unwrap();let tx=Transaction::begin(&db).unwrap();inbox::write_local(&db,&o,"note",&id,&p,false,false).unwrap();tx.commit().unwrap();assert_eq!(get(&second.db(),&o,&id).unwrap()["payload"],p);
  let mut local=p.clone();local["body"]=json!("Local text");let mut cloud=p.clone();cloud["library"]["collection"]=json!("Remote collection");let combined=merge::combine("note",&Some(p.clone()),&Some(local.clone()),&Some(cloud.clone()),true).unwrap().unwrap();assert_eq!(combined["body"],"Local text");assert_eq!(combined["library"]["collection"],"Remote collection");cloud["body"]=json!("Conflicting text");assert!(merge::combine("note",&Some(p),&Some(local),&Some(cloud),true).is_err());
 }
}
