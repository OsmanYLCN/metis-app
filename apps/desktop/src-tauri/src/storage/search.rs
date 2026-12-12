use super::{connect, tasks::{TaskOwner, TaskError}, StorageError};
use serde::Serialize;
use std::path::Path;

#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct SearchItem { pub id:String,pub title:String,pub text:String,pub kind:String,pub route:String,pub date:String }
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct SearchPage { pub items:Vec<SearchItem>,pub total:usize,pub has_more:bool }
// Common Turkish keyboard alternatives also match when typed without accents.
fn fold(value: &str) -> String {
    value.chars().map(|c| match c {
        'ı' | 'İ' => 'i', 'Ş' | 'ş' => 's', 'Ç' | 'ç' => 'c',
        'Ğ' | 'ğ' => 'g', 'Ö' | 'ö' => 'o', 'Ü' | 'ü' => 'u', _ => c,
    }).collect::<String>().to_lowercase()
}

pub fn search(path:&Path,owner:&TaskOwner,query:&str,kind:&str,offset:u32)->Result<SearchPage,TaskError>{
 owner.validate()?;
 if query.chars().count()>100||query.chars().any(char::is_control)||!matches!(kind,"all"|"task"|"note"|"project"|"goal"|"event"|"finance"|"practice"|"file"|"folder"|"automation"|"assistant"){return Err(TaskError::InvalidInput)}
 let needle=fold(query.trim());
 if needle.is_empty(){return Ok(SearchPage{items:vec![],total:0,has_more:false})}
 let words: Vec<_> = needle.split_whitespace().collect();
 let(db,_)=connect(path)?;
 let sources=[
 ("task","Tasks","SELECT t.id,t.title,COALESCE(json_extract(w.payload,'$.description'),'')||' '||COALESCE((SELECT group_concat(value,' ') FROM json_each(w.payload,'$.labels')),''),t.updated_at FROM active_tasks t LEFT JOIN work_details w ON w.project_ref=t.project_ref AND w.user_id=t.user_id AND w.kind='task' AND w.id=t.id WHERE t.project_ref=?1 AND t.user_id=?2"),
 ("note","Notes","SELECT e.id,e.title,e.body||' '||COALESCE(json_extract(n.payload,'$.collection'),'')||' '||COALESCE((SELECT group_concat(value,' ') FROM json_each(n.payload,'$.tags')),''),e.updated_at FROM active_workspace_entries e LEFT JOIN note_details n ON n.project_ref=e.project_ref AND n.user_id=e.user_id AND n.id=e.id WHERE e.project_ref=?1 AND e.user_id=?2 AND e.kind='note'"),
 ("project","Projects","SELECT id,title,body,updated_at FROM active_workspace_entries WHERE project_ref=?1 AND user_id=?2 AND kind='project'"),
 ("goal","Goals","SELECT id,title,description,updated_at FROM goals WHERE project_ref=?1 AND user_id=?2"),
 ("event","Calendar","SELECT id,title,details,event_date FROM calendar_events WHERE project_ref=?1 AND user_id=?2"),
 ("practice","Habits","SELECT id,json_extract(payload,'$.title'),json_extract(payload,'$.details'),updated_at FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind='practice'"),
 ("file","Files","SELECT id,json_extract(payload,'$.title'),'','' FROM file_records WHERE project_ref=?1 AND user_id=?2 AND kind='file' AND json_extract(payload,'$.lifecycle')='active'"),
 ("folder","Files","SELECT id,json_extract(payload,'$.title'),'','' FROM file_records WHERE project_ref=?1 AND user_id=?2 AND kind='folder' AND json_extract(payload,'$.lifecycle')='active'"),
 ("automation","Automations","SELECT id,json_extract(payload,'$.title'),json_extract(payload,'$.actionTitle'),'' FROM automation_rules WHERE project_ref=?1 AND user_id=?2 AND json_extract(payload,'$.lifecycle')='active'"),
 ("assistant","Assistant","SELECT id,json_extract(payload,'$.title'),'',COALESCE(json_extract(payload,'$.turns[#-1].at'),'') FROM assistant_threads WHERE project_ref=?1 AND user_id=?2 AND json_extract(payload,'$.archived')=0"),
 ("finance","Finance","SELECT id,title,category,entry_date FROM finance_entries WHERE project_ref=?1 AND user_id=?2")];
 let mut matches=Vec::new();
 for (source,route,sql) in sources {
  if kind!="all"&&kind!=source{continue}
  for row in db.query(sql,&[&owner.project_ref,&owner.user_id])? {
   if row.len()!=4{return Err(StorageError::InvalidSchema.into())}
   let title=fold(&row[1]);
   let rank = if title == needle { 0 }
     else if title.starts_with(&needle) { 1 }
     else if title.contains(&needle) { 2 }
     else if words.iter().all(|word| title.contains(*word)) { 3 }
     else {
       let body = fold(&row[2]);
       if !words.iter().all(|word| title.contains(*word) || body.contains(*word)) { continue; }
       4
     };
   matches.push((rank,SearchItem{id:row[0].clone(),title:row[1].clone(),text:row[2].trim().chars().take(160).collect(),kind:source.into(),route:route.into(),date:row[3].clone()}));
  }
 }
 matches.sort_by(|a,b|a.0.cmp(&b.0).then(b.1.date.cmp(&a.1.date)).then(a.1.kind.cmp(&b.1.kind)).then(a.1.id.cmp(&b.1.id)));
 let total=matches.len();let start=offset as usize;
 Ok(SearchPage{items:matches.into_iter().skip(start).take(50).map(|(_,item)|item).collect(),total,has_more:total.saturating_sub(start)>50})
}
