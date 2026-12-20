use super::{connect, tasks::{TaskOwner, TaskError}, StorageError};
use serde::{Serialize,Deserialize};
use std::path::Path;

#[derive(Serialize,Deserialize)]
pub struct Link { kind:String,id:String }

#[derive(Default,Deserialize)]
#[serde(default)]
pub struct Filters {
    pub from:String,
    pub to:String,
    pub library:bool,
    pub labels:std::collections::HashMap<String,Vec<String>>,
}

#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct SearchItem {
    pub id:String,pub title:String,pub text:String,pub kind:String,pub route:String,pub date:String,
    pub tags:Vec<String>,pub collection:String,pub pinned:bool,pub lifecycle:String,pub links:Vec<Link>
}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct SearchPage { pub items:Vec<SearchItem>,pub total:usize,pub has_more:bool }

fn fold(value: &str) -> String {
    value.chars().map(|c| match c {
        'ı' | 'İ' => 'i', 'Ş' | 'ş' => 's', 'Ç' | 'ç' => 'c',
        'Ğ' | 'ğ' => 'g', 'Ö' | 'ö' => 'o', 'Ü' | 'ü' => 'u', _ => c,
    }).collect::<String>().to_lowercase()
}

// One substitution, insertion, deletion or neighbouring transposition.
fn near(word:&str,token:&str)->bool{
    let a:Vec<_>=word.chars().collect();
    if a.len()<4 || !a.iter().all(|c|c.is_alphabetic()) {return false}
    let b:Vec<_>=token.chars().take(a.len()+2).collect();
    if a.len().abs_diff(b.len())>1 || !b.iter().all(|c|c.is_alphabetic()){return false}
    let i=a.iter().zip(&b).take_while(|(a,b)|a==b).count();
    if i==a.len().min(b.len()){return true}
    if a.len()!=b.len(){return a[i+usize::from(a.len()>b.len())..]==b[i+usize::from(b.len()>a.len())..]}
    a[i+1..]==b[i+1..] || (i+1<a.len() && a[i]==b[i+1] && a[i+1]==b[i] && a[i+2..]==b[i+2..])
}

fn rank(needle:&str,words:&[&str],title:&str,body:&str,tags:&[String])->Option<u8>{
    if needle.is_empty(){return Some(0)}
    let title=fold(title);
    if title==needle{return Some(0)}
    if title.starts_with(needle){return Some(1)}
    if title.contains(needle){return Some(2)}
    if words.iter().all(|w|title.contains(*w)){return Some(3)}
    let body=fold(&format!("{} {}",body,tags.join(" ")));
    let mut score=4;
    for word in words{
        if title.contains(*word)||body.contains(*word){continue}
        if !title.split(|c:char|!c.is_alphanumeric()).any(|token|near(word,token)){return None}
        score=5;
    }
    Some(score)
}

#[cfg(test)]
pub fn search(path:&Path,owner:&TaskOwner,query:&str,kind:&str,offset:u32)->Result<SearchPage,TaskError>{
 filtered(path,owner,query,kind,offset,Filters::default())
}

pub fn filtered(path:&Path,owner:&TaskOwner,query:&str,kind:&str,offset:u32,filters:Filters)->Result<SearchPage,TaskError>{
 owner.validate()?;
 if query.chars().count()>100 || query.chars().any(char::is_control)
 || [&filters.from,&filters.to].iter().any(|v| !v.is_empty() && !super::inbox::valid_day(v))
 || (!filters.to.is_empty() && filters.from>filters.to){return Err(TaskError::InvalidInput)}
 let needle=fold(query.trim());
 if needle.is_empty() && !filters.library && filters.from.is_empty() && filters.to.is_empty() && kind=="all"{return Ok(SearchPage{items:vec![],total:0,has_more:false})}
 let words:Vec<_>=needle.split_whitespace().collect();
 let (db,_)=connect(path)?;
 // The empty library view only needs titles and metadata. Avoid loading full note bodies.
 let sources=[
 ("task","Tasks","SELECT t.id,t.title,COALESCE(json_extract(w.payload,'$.description'),''),t.updated_at,COALESCE(w.payload,'{}')
 FROM tasks t LEFT JOIN work_details w ON w.project_ref=t.project_ref AND w.user_id=t.user_id AND w.kind='task' AND w.id=t.id WHERE t.project_ref=?1 AND t.user_id=?2"),
 ("note","Notes","SELECT e.id,e.title,CASE WHEN ?3='' THEN '' ELSE e.body||' '||COALESCE(json_extract(n.payload,'$.collection'),'') END,e.updated_at,json_set(COALESCE(n.payload,'{}'),'$.pinned',e.pinned)
 FROM workspace_entries e LEFT JOIN note_details n ON n.project_ref=e.project_ref AND n.user_id=e.user_id AND n.id=e.id WHERE e.project_ref=?1 AND e.user_id=?2 AND e.kind='note'"),
 ("project","Projects","SELECT e.id,e.title,CASE WHEN ?3='' THEN '' ELSE e.body END,e.updated_at,json_set(COALESCE(w.payload,'{}'),'$.pinned',e.pinned)
 FROM workspace_entries e LEFT JOIN work_details w ON w.project_ref=e.project_ref AND w.user_id=e.user_id AND w.id=e.id AND w.kind='project' WHERE e.project_ref=?1 AND e.user_id=?2 AND e.kind='project'"),
 ("goal","Goals","SELECT id,title,description,updated_at FROM goals WHERE project_ref=?1 AND user_id=?2"),
 ("event","Calendar","SELECT id,title,details,event_date FROM calendar_events WHERE project_ref=?1 AND user_id=?2"),
 ("practice","Habits","SELECT id,json_extract(payload,'$.title'),json_extract(payload,'$.details'),updated_at FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind='practice'"),
 ("file","Files","SELECT id,json_extract(payload,'$.title'),'','',json_object('lifecycle',json_extract(payload,'$.lifecycle'),'parent',json_extract(payload,'$.folderId')) FROM file_records WHERE project_ref=?1 AND user_id=?2 AND kind='file'"),
 ("folder","Files","SELECT id,json_extract(payload,'$.title'),'','',json_object('lifecycle',json_extract(payload,'$.lifecycle'),'parent',json_extract(payload,'$.parentId')) FROM file_records WHERE project_ref=?1 AND user_id=?2 AND kind='folder'"),
 ("automation","Automations","SELECT id,json_extract(payload,'$.title'),json_extract(payload,'$.actionTitle'),'',json_object('lifecycle',json_extract(payload,'$.lifecycle')) FROM automation_rules WHERE project_ref=?1 AND user_id=?2"),
 ("assistant","Assistant","SELECT id,json_extract(payload,'$.title'),'',COALESCE(json_extract(payload,'$.turns[#-1].at'),''),json_object('lifecycle',CASE WHEN json_extract(payload,'$.archived')=1 THEN 'archived' ELSE 'active' END) FROM assistant_threads WHERE project_ref=?1 AND user_id=?2"),
 ("finance","Finance","SELECT id,title,category,entry_date FROM finance_entries WHERE project_ref=?1 AND user_id=?2")];
 if kind!="all" && !sources.iter().any(|s|s.0==kind){return Err(TaskError::InvalidInput)}
 let mut matches=Vec::new();
 let mut total=0usize;
 let start=offset as usize;
 let keep=start.saturating_add(50);
 let order=|a:&(u8,SearchItem),b:&(u8,SearchItem)|a.0.cmp(&b.0).then(b.1.date.cmp(&a.1.date)).then(a.1.kind.cmp(&b.1.kind)).then(a.1.id.cmp(&b.1.id));
 for (source,route,sql) in sources {
  if kind!="all"&&kind!=source{continue}
  let mut params=vec![owner.project_ref.as_str(),owner.user_id.as_str()];
  if matches!(source,"note"|"project"){params.push(needle.as_str())}
  db.visit::<TaskError>(sql,&params,|row|{
   if !(4..=5).contains(&row.len()){return Err(StorageError::InvalidSchema.into())}
   if !filters.from.is_empty()||!filters.to.is_empty(){
     let Some(day)=row[3].get(..10) else {return Ok(true)};
     if day<filters.from.as_str()||(!filters.to.is_empty()&&day>filters.to.as_str()){return Ok(true)}
   }
   let meta:serde_json::Value=match row.get(4){
     None=>serde_json::Value::Null,
     Some(raw)=>serde_json::from_str(raw).map_err(|_|StorageError::InvalidSchema)?
   };
   let lifecycle=meta["lifecycle"].as_str().unwrap_or("active");
   if lifecycle!="active"&&!filters.library{return Ok(true)}
   let tags:Vec<String>=meta["tags"].as_array().or_else(||meta["labels"].as_array()).into_iter().flatten().filter_map(|v|v.as_str().map(String::from)).collect();
   let local=if filters.labels.is_empty(){None}else{filters.labels.get(&format!("{}:{}",source,row[0]))};
   let Some(score)=rank(&needle,&words,&row[1],&row[2],local.unwrap_or(&tags)) else {return Ok(true)};
   let collection=meta["collection"].as_str().or_else(||meta["parent"].as_str()).unwrap_or_default().to_owned();
   let pinned=meta["pinned"].as_i64()==Some(1);
   let links=meta["links"].as_array().into_iter().flatten().filter_map(|v|serde_json::from_value(v.clone()).ok()).collect();
   total+=1;
   matches.push((score,SearchItem{id:row[0].clone(),title:row[1].clone(),tags,collection,pinned,lifecycle:lifecycle.into(),links,
     text:if filters.library{String::new()}else{row[2].trim().chars().take(160).collect()},kind:source.into(),route:route.into(),date:row[3].clone()}));
   if !filters.library && matches.len()>=keep.saturating_mul(2) {
       matches.select_nth_unstable_by(keep,order);
       matches.truncate(keep);
   }
   Ok(true)
  })?;
 }
 matches.sort_by(order);
 // Library needs the complete index for reverse links and cross-module filters.
 let limit=if filters.library{total}else{50};
 Ok(SearchPage{items:matches.into_iter().skip(start).take(limit).map(|(_,item)|item).collect(),total,has_more:total.saturating_sub(start)>limit})
}
