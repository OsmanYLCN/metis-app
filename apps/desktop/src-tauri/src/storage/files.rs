use super::{connect,inbox,planning,sqlite::{Connection,Transaction},tasks::{TaskOwner,TaskError}};
use serde_json::{Value,json};use sha2::{Sha256,Digest};use std::{path::Path,io::{Read,Write},collections::HashSet};
pub const CHUNK:usize=262144;pub const MAX:usize=20*1024*1024;
fn bad()->TaskError{TaskError::InvalidInput}
pub fn hash(b:&[u8])->String{format!("{:x}",Sha256::digest(b))}
fn digest(s:&str)->bool{s.len()==64&&s.bytes().all(|c|c.is_ascii_digit()||(b'a'..=b'f').contains(&c))}
fn name(s:&str)->bool{!s.is_empty()&&s.trim()==s&&s.chars().count()<=200&&!s.chars().any(|c|c.is_control()||"<>:\"/\\|?*".contains(c))&&!s.ends_with('.')&&!matches!(s,"."|"..")}
fn reference(p:&Value,k:&str)->bool{p[k].is_null()||p[k].as_str().is_some_and(planning::id)}
pub(super) fn valid(kind:&str,p:&Value)->bool{
 let fields=if kind=="file"{vec!["title","folderId","noteId","bytes","sha256","chunks","lifecycle"]}else if kind=="folder"{vec!["title","parentId","lifecycle"]}else{return false};
 if !p.as_object().is_some_and(|m|m.len()==fields.len()&&fields.iter().all(|k|m.contains_key(*k)))||!p["title"].as_str().is_some_and(name)||!matches!(p["lifecycle"].as_str(),Some("active"|"trashed")){return false}
 if kind=="folder"{return reference(p,"parentId")}
 let Some(n)=p["bytes"].as_u64()else{return false};let Some(parts)=p["chunks"].as_array()else{return false};
 reference(p,"folderId")&&reference(p,"noteId")&&n<=MAX as u64&&p["sha256"].as_str().is_some_and(digest)&&parts.len()==(n as usize).div_ceil(CHUNK)&&parts.iter().all(|h|h.as_str().is_some_and(digest))&&(n!=0||p["sha256"]==hash(&[]))
}
pub(super) fn local(db:&Connection,o:&TaskOwner,kind:&str,id:&str)->Result<Option<Value>,TaskError>{db.query("SELECT payload FROM file_records WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND id=?4",&[&o.project_ref,&o.user_id,kind,id])?.first().map(|r|serde_json::from_str(&r[0]).map_err(|_|bad())).transpose()}
pub(super) fn write(db:&Connection,o:&TaskOwner,kind:&str,id:&str,p:&Value,deleted:bool)->Result<(),TaskError>{
 if !planning::id(id)||!valid(kind,p){return Err(bad())}if deleted{db.query("DELETE FROM file_records WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND id=?4",&[&o.project_ref,&o.user_id,kind,id])?;}else{db.query("INSERT INTO file_records VALUES(?1,?2,?3,?4,?5) ON CONFLICT(project_ref,user_id,kind,id) DO UPDATE SET payload=excluded.payload",&[&o.project_ref,&o.user_id,kind,id,&p.to_string()])?;}Ok(())
}
pub(super) fn refs(kind:&str,p:&Value)->Vec<(&'static str,String)>{let keys=if kind=="file"{vec![("folder","folderId"),("note","noteId")]}else if kind=="folder"{vec![("folder","parentId")]}else{vec![]};keys.into_iter().filter_map(|(k,f)|p[f].as_str().map(|s|(k,s.to_owned()))).collect()}
fn check_refs(db:&Connection,o:&TaskOwner,kind:&str,id:&str,p:&Value)->Result<(),TaskError>{
 for(k,key)in refs(kind,p){if k=="note"{if inbox::local(db,o,k,&key,&json!({}))?.is_none(){return Err(TaskError::NotFound)}}else{let parent=local(db,o,k,&key)?.ok_or(TaskError::NotFound)?;if parent["lifecycle"]!="active"{let old=local(db,o,kind,id)?.unwrap_or(Value::Null);if !refs(kind,&old).contains(&(k,key.clone())){return Err(TaskError::Conflict)}}}}
 if kind=="folder"{let mut next=p["parentId"].as_str().map(str::to_owned);let mut seen=HashSet::new();while let Some(key)=next{if key==id||!seen.insert(key.clone())||seen.len()>32{return Err(bad())}let parent=local(db,o,"folder",&key)?.ok_or(TaskError::NotFound)?;next=parent["parentId"].as_str().map(str::to_owned);}}
 Ok(())
}
fn valid_ack(p:&Value,v:&Value)->bool{
 let Some(parts)=v.as_array()else{return false};let total=p["chunks"].as_array().map_or(0,Vec::len);let mut seen=HashSet::new();
 parts.iter().all(|n|n.as_u64().is_some_and(|n|n<total as u64&&seen.insert(n)))
}
fn record(db:&Connection,o:&TaskOwner,kind:&str,id:&str)->Result<Value,TaskError>{let p=local(db,o,kind,id)?.ok_or(TaskError::NotFound)?;let parts=db.query("SELECT part,hash FROM file_chunks WHERE project_ref=?1 AND user_id=?2 AND id=?3 ORDER BY part",&[&o.project_ref,&o.user_id,id])?.iter().filter_map(|r|{let n=r[0].parse::<usize>().ok()?;if p["chunks"][n]==r[1]{Some(n)}else{None}}).collect::<Vec<_>>();let uploaded=db.query("SELECT uploaded FROM file_jobs WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?.first().map(|r|serde_json::from_str::<Value>(&r[0]).map_err(|_|bad())).transpose()?.unwrap_or(json!([]));if !valid_ack(&p,&uploaded){return Err(bad())}Ok(json!({"kind":kind,"id":id,"payload":p,"digest":inbox::digest(&p)?,"parts":parts,"uploaded":uploaded}))}
// Page over acknowledged manifests. Never let a transfer publish a draft or resolve a conflict.
pub fn queue(path:&Path,o:&TaskOwner,after:&str)->Result<Value,TaskError>{
 o.validate()?;
 if !after.is_empty()&&!planning::id(after){return Err(bad())}
 let cache=inbox::open(path)?;
 let ct=Transaction::begin(&cache)?;
 let(db,_)=connect(path)?;
 let tx=Transaction::begin(&db)?;
 super::backup::ensure_send_allowed(&db,o)?;
 let rows=db.query("SELECT f.id,b.snapshot FROM file_records f
   JOIN cloud_bindings b ON b.project_ref=f.project_ref AND b.user_id=f.user_id AND b.entity='file' AND b.id=f.id
   WHERE f.project_ref=?1 AND f.user_id=?2 AND f.kind='file' AND f.id>?3
   ORDER BY f.id LIMIT 51",&[&o.project_ref,&o.user_id,after])?;
 let mut items=Vec::new();
 for row in rows.iter().take(50){
  let snapshot:Value=serde_json::from_str(&row[1]).map_err(|_|bad())?;
  if !snapshot["deletedAt"].is_null(){continue}
  let r=record(&db,o,"file",&row[0])?;
  if r["payload"]["lifecycle"]!="active"||super::outbound::project_payload("file",&snapshot)?!=r["payload"]{continue}
  let count=r["payload"]["chunks"].as_array().ok_or_else(bad)?.len();
  let direction=if r["parts"].as_array().ok_or_else(bad)?.len()<count{"down"}
    else if r["uploaded"].as_array().ok_or_else(bad)?.len()<count{"up"}else{continue};
  let blocked=cache.query("SELECT id FROM sync_conflicts WHERE project=?1 AND user_id=?2 AND entity='file' AND id=?3
    UNION ALL SELECT id FROM outbound WHERE project=?1 AND user_id=?2 AND entity='file' AND id=?3",
    &[&o.project_ref,&o.user_id,&row[0]])?;
  if blocked.is_empty(){items.push(json!({"id":row[0],"digest":r["digest"],"direction":direction}));}
 }
 tx.commit()?;ct.commit()?;
 Ok(json!({"items":items,"next":if rows.len()>50{rows[49][0].as_str()}else{""}}))
}
pub fn get(path:&Path,o:&TaskOwner,kind:&str,id:&str)->Result<Value,TaskError>{o.validate()?;if !matches!(kind,"file"|"folder")||!planning::id(id){return Err(bad())}let(db,_)=connect(path)?;record(&db,o,kind,id)}
pub fn save(path:&Path,o:&TaskOwner,kind:&str,id:&str,expected:&str,p:&Value)->Result<Value,TaskError>{
 o.validate()?;if !planning::id(id)||!valid(kind,p){return Err(bad())}let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let old=local(&db,o,kind,id)?;
 if let Some(b)=&old{if b!=p{if inbox::digest(b)?!=expected{return Err(TaskError::Conflict)}if kind=="file"&&["bytes","sha256","chunks"].iter().any(|k|b[*k]!=p[*k]){return Err(bad())}}}else if !expected.is_empty(){return Err(TaskError::NotFound)}
 check_refs(&db,o,kind,id,p)?;write(&db,o,kind,id,p,false)?;let r=record(&db,o,kind,id)?;tx.commit()?;Ok(r)
}
#[derive(Default,serde::Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct ListOptions {
    category: String,
    sort: String,
    attached: bool,
    #[serde(default)]
    large: bool,
}
fn category(title:&str)->&'static str {
    match title.rsplit_once('.').map(|(_,ext)|ext.to_ascii_lowercase()).as_deref() {
        Some("png"|"jpg"|"jpeg"|"gif"|"webp"|"bmp"|"svg"|"heic"|"avif"|"tiff")=>"image",
        Some("pdf"|"txt"|"md"|"doc"|"docx"|"rtf"|"odt"|"ppt"|"pptx"|"odp")=>"document",
        Some("csv"|"tsv"|"xls"|"xlsx"|"ods")=>"sheet",
        Some("mp3"|"wav"|"ogg"|"m4a"|"flac"|"mp4"|"avi"|"mov"|"mkv"|"webm")=>"media",
        Some("zip"|"7z"|"rar"|"tar"|"gz")=>"archive",
        _=>"other",
    }
}
fn folded(title:&str)->String {
    title.replace('İ',"i").replace('I',"ı").to_lowercase()
}
pub fn list(path:&Path,o:&TaskOwner,folder:&str,note:&str,query:&str,trashed:bool,offset:u32,
            ordered_ids:Option<&[String]>,options:ListOptions)->Result<Value,TaskError>{
    o.validate()?;
    if !(folder.is_empty()||folder=="all"||planning::id(folder)) || !(note.is_empty()||planning::id(note))
        || query.chars().count()>100 || offset>200000
        || !matches!(options.category.as_str(),""|"all"|"file"|"folder"|"image"|"document"|"sheet"|"media"|"archive"|"other")
        || !matches!(options.sort.as_str(),""|"default"|"name"|"reverse"|"largest"|"smallest") {return Err(bad())}
    if ordered_ids.is_some_and(|ids|ids.len()>10000||ids.iter().any(|id|!planning::id(id))) {return Err(bad())}
    let rank:std::collections::HashMap<_,_>=ordered_ids.unwrap_or_default().iter()
        .enumerate().map(|(i,id)|(id.as_str(),i)).collect();
    let (db,_)=connect(path)?;
    let tx=Transaction::read(&db)?;
    struct Item {kind:String,id:String,name:String,bytes:u64,category:&'static str}
    let mut items=vec![];
    let mut folders=vec![];
    let query=folded(query.trim());
    let source=if query.is_empty(){
        "SELECT kind,id,payload,'' FROM file_records WHERE project_ref=?1 AND user_id=?2 ORDER BY kind DESC,json_extract(payload,'$.title'),id"
    }else{
        "SELECT f.kind,f.id,f.payload,coalesce(json_extract(d.payload,'$.ocr'),'') FROM file_records f LEFT JOIN directory_items d ON f.project_ref=d.project_ref AND f.user_id=d.user_id AND d.id=f.id AND f.kind='file' WHERE f.project_ref=?1 AND f.user_id=?2 ORDER BY f.kind DESC,json_extract(f.payload,'$.title'),f.id"
    };
    db.visit::<TaskError>(source,&[&o.project_ref,&o.user_id],|r|{
        let p:Value=serde_json::from_str(&r[2]).map_err(|_|bad())?;
        let is_folder=r[0]=="folder";
        if is_folder { folders.push(json!({"id":r[1],"payload":p})); }
        let parent=if is_folder{&p["parentId"]}else{&p["folderId"]};
        if (p["lifecycle"]=="trashed")!=trashed || folder!="all"&&parent.as_str().unwrap_or("")!=folder
            || !note.is_empty()&&(is_folder||p["noteId"]!=note) || options.attached&&!p["noteId"].is_string()
            || ordered_ids.is_some()&&(is_folder||!rank.contains_key(r[1].as_str())) {return Ok(true)}
        if options.large && p["bytes"].as_u64().unwrap_or(0)<1024*1024 {return Ok(true)}
        let title=p["title"].as_str().ok_or_else(bad)?;
        let name=folded(title);
        let category=if is_folder{"folder"}else{category(title)};
        if (!name.contains(&query) && !folded(&r[3]).contains(&query)) || !matches!(options.category.as_str(),""|"all")
            && options.category!=category && options.category!=r[0] {return Ok(true)}
        items.push(Item{kind:r[0].clone(),id:r[1].clone(),name,bytes:p["bytes"].as_u64().unwrap_or(0),category});
        Ok(true)
    })?;
    // Rank and filter the full account selection before materializing chunk state for this page.
    if ordered_ids.is_some() && matches!(options.sort.as_str(),""|"default") {
        items.sort_by_key(|item|rank[item.id.as_str()]);
    } else {
        items.sort_by(|a,b|b.kind.cmp(&a.kind).then_with(||match options.sort.as_str(){
            "reverse"=>b.name.cmp(&a.name),
            "largest"=>b.bytes.cmp(&a.bytes),
            "smallest"=>a.bytes.cmp(&b.bytes),
            _=>a.name.cmp(&b.name),
        }).then_with(||a.name.cmp(&b.name)));
    }
    let total=items.len();
    let total_bytes:u64=items.iter().map(|item|item.bytes).sum();
    let rows=items.into_iter().skip(offset as usize).take(50).map(|item|{
        let mut row=record(&db,o,&item.kind,&item.id)?;
        row["category"]=json!(item.category);
        Ok(row)
    }).collect::<Result<Vec<_>,TaskError>>()?;
    tx.commit()?;
    Ok(json!({"items":rows,"folders":folders,"total":total,"totalBytes":total_bytes,"hasMore":total>offset as usize+50}))
}
fn hex(b:&[u8])->String{const H:&[u8]=b"0123456789abcdef";b.iter().flat_map(|v|[H[(v>>4)as usize]as char,H[(v&15)as usize]as char]).collect()}
fn bytes(s:&str)->Result<Vec<u8>,TaskError>{if s.len()>CHUNK*2||s.len()%2!=0||!s.bytes().all(|v|v.is_ascii_digit()||(b'a'..=b'f').contains(&v)){return Err(bad())}(0..s.len()).step_by(2).map(|i|u8::from_str_radix(&s[i..i+2],16).map_err(|_|bad())).collect()}
fn expected_len(p:&Value,n:usize)->Result<usize,TaskError>{let total=p["bytes"].as_u64().ok_or_else(bad)? as usize;if n>=total.div_ceil(CHUNK){return Err(bad())}Ok((total-n*CHUNK).min(CHUNK))}
pub fn ingest(path:&Path,o:&TaskOwner,id:&str,title:&str,data:&[u8],folder:Option<&str>,note:Option<&str>)->Result<Value,TaskError>{
    ingest_reader(path,o,id,title,data,folder,note)
}

fn ingest_reader(path:&Path,o:&TaskOwner,id:&str,title:&str,mut source:impl Read,folder:Option<&str>,note:Option<&str>)->Result<Value,TaskError>{
    o.validate()?;
    if !planning::id(id)||!name(title){return Err(bad())}
    let(db,_)=connect(path)?;
    let tx=Transaction::begin(&db)?;
    if local(&db,o,"file",id)?.is_some(){return Err(TaskError::Conflict)}
    let mut sha=Sha256::new();
    let mut chunks=Vec::new();
    let mut size=0;
    let mut buf=Vec::with_capacity(CHUNK);
    loop {
        buf.clear();
        (&mut source).take(CHUNK as u64).read_to_end(&mut buf).map_err(|_|bad())?;
        if buf.is_empty(){break}
        size+=buf.len();
        if size>MAX{return Err(bad())}
        sha.update(&buf);
        let digest=hash(&buf);
        db.query("INSERT INTO file_chunks VALUES(?1,?2,?3,?4,?5,?6)",
            &[&o.project_ref,&o.user_id,id,&chunks.len().to_string(),&digest,&hex(&buf)])?;
        chunks.push(digest);
    }
    let p=json!({"title":title,"folderId":folder,"noteId":note,"bytes":size,"sha256":format!("{:x}",sha.finalize()),"chunks":chunks,"lifecycle":"active"});
    if !valid("file",&p){return Err(bad())}
    check_refs(&db,o,"file",id,&p)?;
    write(&db,o,"file",id,&p,false)?;
    let r=record(&db,o,"file",id)?;
    tx.commit()?;
    Ok(r)
}

pub fn import(path:&Path,o:&TaskOwner,folder:Option<&str>,note:Option<&str>)->Result<Option<Value>,TaskError>{
    o.validate()?;
    let Some(source)=rfd::FileDialog::new().pick_file()else{return Ok(None)};
    let file=std::fs::File::open(&source).map_err(|_|bad())?;
    if file.metadata().map_err(|_|bad())?.len()>MAX as u64{return Err(bad())}
    let mut random=[0u8;16];
    getrandom::fill(&mut random).map_err(|_|bad())?;
    let id=hex(&random);
    Ok(Some(ingest_reader(path,o,&id,source.file_name().and_then(|s|s.to_str()).ok_or_else(bad)?,file,folder,note)?))
}
pub fn chunk(path:&Path,o:&TaskOwner,id:&str,n:usize,content:Option<&str>)->Result<String,TaskError>{
 o.validate()?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let p=local(&db,o,"file",id)?.ok_or(TaskError::NotFound)?;let len=expected_len(&p,n)?;
 let encoded=if let Some(s)=content{let b=bytes(s)?;if b.len()!=len||p["chunks"][n]!=hash(&b){return Err(bad())}db.query("INSERT INTO file_chunks VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(project_ref,user_id,id,part) DO UPDATE SET hash=excluded.hash,content=excluded.content",&[&o.project_ref,&o.user_id,id,&n.to_string(),&hash(&b),s])?;s.to_owned()}else{db.query("SELECT content FROM file_chunks WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND part=?4",&[&o.project_ref,&o.user_id,id,&n.to_string()])?.first().ok_or(TaskError::NotFound)?[0].clone()};
 let b=bytes(&encoded)?;if b.len()!=len||hash(&b)!=p["chunks"][n]{return Err(bad())}tx.commit()?;Ok(encoded)
}
pub fn ack(path:&Path,o:&TaskOwner,id:&str,n:Option<usize>)->Result<(),TaskError>{o.validate()?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let r=record(&db,o,"file",id)?;let mut list=r["uploaded"].as_array().ok_or_else(bad)?.clone();if let Some(n)=n{expected_len(&r["payload"],n)?;if !list.contains(&json!(n)){list.push(json!(n))}}else{list.clear()};db.query("INSERT INTO file_jobs VALUES(?1,?2,?3,?4) ON CONFLICT(project_ref,user_id,id) DO UPDATE SET uploaded=excluded.uploaded",&[&o.project_ref,&o.user_id,id,&json!(list).to_string()])?;tx.commit()?;Ok(())}
// Read one consistent snapshot and release each chunk before stepping again.
fn stream(db:&Connection,o:&TaskOwner,id:&str,p:&Value,complete:bool,mut out:impl Write)->Result<(),TaskError>{
    if !planning::id(id)||!valid("file",p){return Err(bad())}
    let mut count=0;
    let mut sha=Sha256::new();
    db.visit::<TaskError>("SELECT part,hash,content FROM file_chunks WHERE project_ref=?1 AND user_id=?2 AND id=?3 ORDER BY part",
        &[&o.project_ref,&o.user_id,id],|row|{
            let n=row[0].parse::<usize>().map_err(|_|bad())?;
            let b=bytes(&row[2])?;
            if (complete&&n!=count)||b.len()!=expected_len(p,n)?||p["chunks"][n]!=row[1]||row[1]!=hash(&b){return Err(bad())}
            sha.update(&b);
            out.write_all(&b).map_err(|_|bad())?;
            count+=1;
            Ok(true)
        })?;
    if count==p["chunks"].as_array().ok_or_else(bad)?.len(){
        if p["sha256"]!=format!("{:x}",sha.finalize()){return Err(bad())}
    }else if complete{return Err(TaskError::NotFound)}
    Ok(())
}
pub fn verify_to(path:&Path,o:&TaskOwner,id:&str,out:impl Write,expected:Option<&Value>)->Result<(),TaskError>{
    o.validate()?;
    let(db,_)=connect(path)?;
    let tx=Transaction::read(&db)?;
    let p=local(&db,o,"file",id)?.ok_or(TaskError::NotFound)?;
    if expected.is_some_and(|e|e!=&p){return Err(TaskError::Conflict)}
    stream(&db,o,id,&p,true,out)?;
    tx.commit()?;
    Ok(())
}
pub fn verify(path:&Path,o:&TaskOwner,id:&str)->Result<Vec<u8>,TaskError>{
    let mut data=vec![];
    verify_to(path,o,id,&mut data,None)?;
    Ok(data)
}
pub fn export(path:&Path,o:&TaskOwner,id:&str)->Result<bool,TaskError>{
    let r=get(path,o,"file",id)?;
    let Some(target)=rfd::FileDialog::new().set_file_name(r["payload"]["title"].as_str().ok_or_else(bad)?).save_file()else{return Ok(false)};
    let tmp=target.with_file_name(format!(".metis-{}.tmp",getrandom::u64().map_err(|_|bad())?));
    let mut f=std::fs::OpenOptions::new().create_new(true).write(true).open(&tmp).map_err(|_|bad())?;
    let result=(||{
        verify_to(path,o,id,&mut f,Some(&r["payload"]))?;
        f.sync_all().map_err(|_|bad())?;
        drop(f);
        std::fs::rename(&tmp,target).map_err(|_|bad())?;
        Ok(true)
    })();
    if result.is_err(){let _=std::fs::remove_file(tmp);}
    result
}
pub(super) fn validate_storage(db:&Connection,o:&TaskOwner)->Result<(),TaskError>{
    db.visit::<TaskError>("SELECT kind,id,payload FROM file_records WHERE project_ref=?1 AND user_id=?2",
        &[&o.project_ref,&o.user_id],|r|{
        let p:Value=serde_json::from_str(&r[2]).map_err(|_|bad())?;
        if !planning::id(&r[1])||!valid(&r[0],&p){return Err(bad())}
        if r[0]=="file"{
            record(db,o,"file",&r[1])?;
            stream(db,o,&r[1],&p,false,std::io::sink())?;
        }
        Ok(true)
    })
}
#[cfg(test)]mod tests{
 use super::*;use super::super::{backup,outbound};
 struct Temp(std::path::PathBuf);impl Temp{fn new()->Self{let p=std::env::temp_dir().join(format!("metis-files-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));std::fs::create_dir(&p).unwrap();Self(p)}fn db(&self)->std::path::PathBuf{self.0.join("data.sqlite3")}}impl Drop for Temp{fn drop(&mut self){let _=std::fs::remove_dir_all(&self.0);}}
 fn owner()->TaskOwner{TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}
 #[test]
 fn file_filters_before_pagination(){
    let temp=Temp::new();let path=temp.db();let o=owner();
    let (db,_)=connect(&path).unwrap();let tx=Transaction::begin(&db).unwrap();
    for i in 1..=52 {
        let p=json!({"title":format!("İş-{i:02}.PDF"),"bytes":i,"chunks":[hash(&[0])],"sha256":hash(&[0]),
          "noteId":null,"folderId":null,"lifecycle":"active"});
        write(&db,&o,"file",&format!("{i:032x}"),&p,false).unwrap();
    }
    tx.commit().unwrap();
    ingest(&path,&o,&"b".repeat(32),"İş.png",b"abc",None,None).unwrap();
    let page=|offset,ids:Option<&[String]>,sort:&str| list(&path,&o,"all","","iş",false,offset,ids,
      ListOptions{category:"document".into(),sort:sort.into(),attached:false,large:false}).unwrap();
    let first=page(0,None,"largest");
    assert_eq!(first["total"],52);assert_eq!(first["totalBytes"],1378);
    assert_eq!(first["items"][0]["payload"]["bytes"],52);
    assert_eq!(page(50,None,"largest")["items"].as_array().unwrap().len(),2);
    let ids=[format!("{:032x}",12),format!("{:032x}",2)];
    assert_eq!(page(0,Some(&ids),"default")["items"][0]["id"],ids[0]);
    assert_eq!(page(0,Some(&ids),"name")["items"][0]["id"],ids[1]);
 }
 #[test]
 fn interrupted_stream_discards_uncommitted_chunks(){
    let t=Temp::new();let path=t.db();let o=owner();let id="b".repeat(32);
    struct Broken;
    impl Read for Broken{
        fn read(&mut self,_:&mut [u8])->std::io::Result<usize>{Err(std::io::Error::other("interrupted"))}
    }
    let input=std::io::repeat(1).take(CHUNK as u64).chain(Broken);
    assert!(ingest_reader(&path,&o,&id,"broken.bin",input,None,None).is_err());
    let(db,_)=connect(&path).unwrap();
    assert_eq!(db.scalar("SELECT count(*) FROM file_chunks").unwrap(),"0");
    assert_eq!(db.scalar("SELECT count(*) FROM file_records").unwrap(),"0");
 }
 #[test]fn chunks_resume_integrity_and_backup(){
  let t=Temp::new();let path=t.db();let o=owner();let id="a".repeat(32);let data=(0..CHUNK+37).map(|n|(n%251)as u8).collect::<Vec<_>>();let r=ingest(&path,&o,&id,"sample.bin",&data,None,None).unwrap();assert_eq!(r["parts"],json!([0,1]));assert_eq!(verify(&path,&o,&id).unwrap(),data);ack(&path,&o,&id,Some(0)).unwrap();ack(&path,&o,&id,Some(0)).unwrap();assert_eq!(get(&path,&o,"file",&id).unwrap()["uploaded"],json!([0]));
  let second=Temp::new();let(db,_)=connect(&second.db()).unwrap();let tx=Transaction::begin(&db).unwrap();inbox::write_local(&db,&o,"file",&id,&r["payload"],false,false).unwrap();tx.commit().unwrap();assert!(verify(&second.db(),&o,&id).is_err());assert!(chunk(&second.db(),&o,&id,0,Some("0001")).is_err());
  chunk(&second.db(),&o,&id,0,Some(&chunk(&path,&o,&id,0,None).unwrap())).unwrap();assert_eq!(get(&second.db(),&o,"file",&id).unwrap()["parts"],json!([0]));chunk(&second.db(),&o,&id,1,Some(&chunk(&path,&o,&id,1,None).unwrap())).unwrap();assert_eq!(verify(&second.db(),&o,&id).unwrap(),data);
  let(db,_)=connect(&path).unwrap();let snapshot=backup::collect(&db,&o).unwrap();let tx=Transaction::begin(&db).unwrap();backup::install(&db,&o,&snapshot).unwrap();tx.commit().unwrap();assert_eq!(verify(&path,&o,&id).unwrap(),data);assert_eq!(get(&path,&o,"file",&id).unwrap()["uploaded"],json!([0]));
  let mut p=r["payload"].clone();p["title"]=json!("renamed.bin");let saved=save(&path,&o,"file",&id,r["digest"].as_str().unwrap(),&p).unwrap();p["sha256"]=json!("0".repeat(64));assert!(save(&path,&o,"file",&id,saved["digest"].as_str().unwrap(),&p).is_err());assert_eq!(verify(&path,&o,&id).unwrap(),data);
 }
 #[test]
 fn transfer_queue_requires_current_owned_manifest(){
  let t=Temp::new();let path=t.db();let o=owner();let id="f".repeat(32);
  let r=ingest(&path,&o,&id,"sample.txt",b"abc",None,None).unwrap();
  let digest=r["digest"].as_str().unwrap();
  let op=outbound::prepare(&path,&o,"file",&id,digest,"","").unwrap();
  assert_eq!(queue(&path,&o,"").unwrap()["items"],json!([]));
  outbound::acknowledge(&path,&o,"file",&id,&op.operation_id,1).unwrap();
  assert_eq!(queue(&path,&o,"").unwrap()["items"][0]["direction"],"up");
  assert_eq!(queue(&path,&o,&id).unwrap()["items"],json!([]));
  let cache=inbox::open(&path).unwrap();
  cache.query("INSERT INTO sync_conflicts VALUES(?1,?2,'file',?3,'dependency')",&[&o.project_ref,&o.user_id,&id]).unwrap();
  assert_eq!(queue(&path,&o,"").unwrap()["items"],json!([]));
  cache.query("DELETE FROM sync_conflicts WHERE id=?1",&[&id]).unwrap();
  let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};
  assert_eq!(queue(&path,&other,"").unwrap()["items"],json!([]));
  ack(&path,&o,&id,Some(0)).unwrap();
  assert_eq!(queue(&path,&o,"").unwrap()["items"],json!([]));
  let(db,_)=connect(&path).unwrap();
  db.query("DELETE FROM file_chunks WHERE id=?1",&[&id]).unwrap();
  assert_eq!(queue(&path,&o,"").unwrap()["items"][0]["direction"],"down");
  let mut trash=r["payload"].clone();trash["lifecycle"]=json!("trashed");
  save(&path,&o,"file",&id,digest,&trash).unwrap();
  assert_eq!(queue(&path,&o,"").unwrap()["items"],json!([]));
 }
 #[test]fn folders_links_ownership_and_delivery(){
  let t=Temp::new();let path=t.db();let o=owner();let a="a".repeat(32);let b="b".repeat(32);let id="c".repeat(32);let p=json!({"title":"Folder","parentId":null,"lifecycle":"active"});let root=save(&path,&o,"folder",&a,"",&p).unwrap();let mut child=p.clone();child["parentId"]=json!(a);save(&path,&o,"folder",&b,"",&child).unwrap();let mut cycle=p.clone();cycle["parentId"]=json!(b);assert!(save(&path,&o,"folder",&a,root["digest"].as_str().unwrap(),&cycle).is_err());
  let r=ingest(&path,&o,&id,"data.txt",b"hello",Some(&a),None).unwrap();assert!(outbound::prepare(&path,&o,"file",&id,r["digest"].as_str().unwrap(),"","").is_err());let op=outbound::prepare(&path,&o,"folder",&a,root["digest"].as_str().unwrap(),"","").unwrap();outbound::acknowledge(&path,&o,"folder",&a,&op.operation_id,1).unwrap();let op=outbound::prepare(&path,&o,"file",&id,r["digest"].as_str().unwrap(),"","").unwrap();assert_eq!(op.payload["sha256"],hash(b"hello"));
  let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};assert!(chunk(&path,&other,&id,0,None).is_err());assert!(ingest(&path,&other,&"d".repeat(32),"foreign",b"data",Some(&a),None).is_err());assert!(ingest(&path,&o,&"e".repeat(32),"../escape",b"data",None,None).is_err());
  assert_eq!(list(&path,&o,"all","","",false,0,Some(&[]),ListOptions::default()).unwrap()["total"],0);
  assert_eq!(list(&path,&o,"all","","",false,0,Some(std::slice::from_ref(&id)),ListOptions::default()).unwrap()["total"],1);
  let mut trashed=r["payload"].clone();trashed["lifecycle"]=json!("trashed");save(&path,&o,"file",&id,r["digest"].as_str().unwrap(),&trashed).unwrap();assert_eq!(list(&path,&o,"all","","data",false,0,None,ListOptions::default()).unwrap()["total"],0);assert_eq!(list(&path,&o,"all","","data",true,0,None,ListOptions::default()).unwrap()["total"],1);assert_eq!(verify(&path,&o,&id).unwrap(),b"hello");
 }
}
