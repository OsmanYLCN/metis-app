use super::{connect,sqlite::{Connection,Transaction},tasks::{TaskError,TaskOwner},inbox};
use jiff::{civil::{Date,Time},tz::TimeZone,Span};
use serde::{Serialize,Deserialize};use serde_json::{Value,json};use std::path::Path;
fn bad()->TaskError{TaskError::InvalidInput}
pub(super) fn id(s:&str)->bool{s.len()==32&&s!="0".repeat(32)&&s.bytes().all(|c|c.is_ascii_digit()||(b'a'..=b'f').contains(&c))}
fn day(s:&str)->Result<Date,TaskError>{if !inbox::valid_day(s){return Err(bad())}s.parse().map_err(|_|bad())}
fn clock(s:&str)->Result<Time,TaskError>{if s.len()!=5{return Err(bad())}format!("{s}:00").parse().map_err(|_|bad())}
pub(super) fn zone(s:&str)->Result<TimeZone,TaskError>{if s.len()>100||s.is_empty(){return Err(bad())}TimeZone::get(s).map_err(|_|bad())}
#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Recurrence{pub frequency:String,pub interval:u16,pub weekdays:Vec<u8>,pub until:Option<String>,pub count:Option<u16>}
#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Exception{pub date:String,pub cancelled:bool,pub moved_date:String,pub start_time:Option<String>,pub end_time:Option<String>}
#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct EventPlan{pub time_zone:String,pub recurrence:Recurrence,pub exceptions:Vec<Exception>,pub task_id:Option<String>,pub category:String}
#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct GoalPlan{pub mode:String,pub task_ids:Vec<String>,pub project_id:Option<String>}
pub(super) fn empty(kind:&str)->Value{if kind=="event"{json!({"timeZone":"floating","recurrence":{"frequency":"none","interval":1,"weekdays":[],"until":null,"count":null},"exceptions":[],"taskId":null,"category":"event"})}else{json!({"mode":"manual","taskIds":[],"projectId":null})}}
fn shape(p:&Value,keys:&[&str])->bool{p.as_object().is_some_and(|m|m.len()==keys.len()&&keys.iter().all(|k|m.contains_key(*k)))}
pub(super) fn parse_event(p:&Value)->Result<EventPlan,TaskError>{
 if !shape(p,&["timeZone","recurrence","exceptions","taskId","category"])||!shape(&p["recurrence"],&["frequency","interval","weekdays","until","count"])||p["exceptions"].as_array().is_none_or(|a|a.iter().any(|e|!shape(e,&["date","cancelled","movedDate","startTime","endTime"]))){return Err(bad())}
 if p.to_string().len()>30000{return Err(bad())}let v:EventPlan=serde_json::from_value(p.clone()).map_err(|_|bad())?;
 if v.time_zone!="floating"{zone(&v.time_zone)?;}
 let r=&v.recurrence;if !matches!(v.category.as_str(),"event"|"block"|"reminder")||v.task_id.as_ref().is_some_and(|i|!id(i))
 ||!matches!(r.frequency.as_str(),"none"|"daily"|"weekly"|"monthly"|"yearly")||r.interval<1||r.interval>99
 ||r.weekdays.len()>7||r.weekdays.iter().any(|d|*d<1||*d>7)||r.weekdays.iter().collect::<std::collections::HashSet<_>>().len()!=r.weekdays.len()
 ||r.frequency!="weekly"&&!r.weekdays.is_empty()||r.until.as_ref().is_some_and(|d|day(d).is_err())||r.count.is_some_and(|n|n<1||n>2000)
 ||v.exceptions.len()>250{return Err(bad())}
 let mut seen=std::collections::HashSet::new();for e in &v.exceptions{day(&e.date)?;day(&e.moved_date)?;if !seen.insert(&e.date)||!times(e.start_time.as_deref(),e.end_time.as_deref()){return Err(bad())}}
 Ok(v)
}
fn times(start:Option<&str>,end:Option<&str>)->bool{start.is_none_or(|s|clock(s).is_ok())&&end.is_none_or(|e|clock(e).is_ok()&&start.is_some_and(|s|s<e))}
pub(super) fn parse_goal(p:&Value)->Result<GoalPlan,TaskError>{if !shape(p,&["mode","taskIds","projectId"]){return Err(bad())}let v:GoalPlan=serde_json::from_value(p.clone()).map_err(|_|bad())?;
 if !matches!(v.mode.as_str(),"manual"|"tasks"|"project")||v.task_ids.len()>100||v.task_ids.iter().any(|i|!id(i))||v.task_ids.iter().collect::<std::collections::HashSet<_>>().len()!=v.task_ids.len()
 ||v.project_id.as_ref().is_some_and(|i|!id(i))||(v.mode=="tasks"&&(v.task_ids.is_empty()||v.project_id.is_some()))||(v.mode=="project"&&(v.project_id.is_none()||!v.task_ids.is_empty()))||(v.mode=="manual"&&(!v.task_ids.is_empty()||v.project_id.is_some())){return Err(bad())}Ok(v)}
pub(super) fn valid(kind:&str,p:&Value)->Result<(),TaskError>{match kind{"event"=>{parse_event(p)?;},"goal"=>{parse_goal(p)?;},_=>return Err(bad())}Ok(())}
pub(super) fn valid_event(p:&Value,date:&str,start:Option<&str>,end:Option<&str>)->Result<(),TaskError>{
 let v=parse_event(p)?;let d=day(date)?;if !times(start,end)||v.category=="reminder"&&start.is_none()||v.category=="block"&&(start.is_none()||end.is_none())||v.recurrence.until.as_ref().is_some_and(|s|s.as_str()<date){return Err(bad())}
 for e in &v.exceptions {if !is_occurrence(d,&v.recurrence,day(&e.date)?)?||v.category=="reminder"&&!e.cancelled&&e.start_time.is_none()||v.category=="block"&&!e.cancelled&&(e.start_time.is_none()||e.end_time.is_none()){return Err(bad())}}
 Ok(())
}
pub(super) fn value(db:&Connection,o:&TaskOwner,kind:&str,key:&str)->Result<Value,TaskError>{let rows=db.query("SELECT payload FROM planning_details WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND id=?4",&[&o.project_ref,&o.user_id,kind,key])?;if let Some(r)=rows.first(){let v=serde_json::from_str(&r[0]).map_err(|_|bad())?;valid(kind,&v)?;Ok(v)}else{Ok(empty(kind))}}
pub(super) fn references(kind:&str,p:&Value)->Result<Vec<(&'static str,String)>,TaskError>{if kind=="event"{Ok(parse_event(p)?.task_id.into_iter().map(|i|("task",i)).collect())}else{let g=parse_goal(p)?;Ok(g.task_ids.into_iter().map(|i|("task",i)).chain(g.project_id.into_iter().map(|i|("project",i))).collect())}}
pub(super) fn put(db:&Connection,o:&TaskOwner,kind:&str,key:&str,p:&Value,strict:bool)->Result<(),TaskError>{
 valid(kind,p)?;if strict{let previous=references(kind,&value(db,o,kind,key)?)?;for(k,i)in references(kind,p)?{if previous.contains(&(k,i.clone())){continue}let sql=if k=="task"{"SELECT id FROM tasks WHERE project_ref=?1 AND user_id=?2 AND id=?3"}else{"SELECT id FROM workspace_entries WHERE project_ref=?1 AND user_id=?2 AND kind='project' AND id=?3"};if db.query(sql,&[&o.project_ref,&o.user_id,&i])?.is_empty(){return Err(TaskError::NotFound)}}}
 if value(db,o,kind,key)?==*p{return Ok(())}db.query("INSERT INTO planning_details VALUES(?1,?2,?3,?4,?5) ON CONFLICT(project_ref,user_id,kind,id) DO UPDATE SET payload=excluded.payload",&[&o.project_ref,&o.user_id,kind,key,&p.to_string()])?;Ok(())
}
pub fn goal_get(path:&Path,o:&TaskOwner,key:&str)->Result<Value,TaskError>{o.validate()?;let(db,_)=connect(path)?;if db.query("SELECT id FROM goals WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,key])?.is_empty(){return Err(TaskError::NotFound)}let p=value(&db,o,"goal",key)?;Ok(json!({"plan":p,"digest":inbox::digest(&p)?}))}
pub fn goal_save(path:&Path,o:&TaskOwner,key:&str,digest:&str,p:&Value)->Result<(),TaskError>{o.validate()?;if !id(key){return Err(bad())}let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;if db.query("SELECT id FROM goals WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,key])?.is_empty(){return Err(TaskError::NotFound)}let old=value(&db,o,"goal",key)?;if old!=*p&&inbox::digest(&old)?!=digest{return Err(TaskError::Conflict)}put(&db,o,"goal",key,p,true)?;tx.commit()?;Ok(())}
#[derive(Serialize,Debug,PartialEq)]
#[serde(rename_all="camelCase")]
pub struct Progress{pub mode:String,pub percent:u8,pub total:u32,pub completed:u32,pub missing:u32}
pub(super) fn progress(db:&Connection,o:&TaskOwner,key:&str,manual:u8)->Result<Progress,TaskError>{
 let g=parse_goal(&value(db,o,"goal",key)?)?;let mut total=0;let mut completed=0;let mut missing=0;
 if g.mode=="manual"{return Ok(Progress{mode:g.mode,percent:manual,total,completed,missing})}
 if g.mode=="tasks"{for key in &g.task_ids{total+=1;let rows=db.query("SELECT t.completed FROM tasks t LEFT JOIN work_details w ON w.project_ref=t.project_ref AND w.user_id=t.user_id AND w.kind='task' AND w.id=t.id WHERE t.project_ref=?1 AND t.user_id=?2 AND t.id=?3 AND COALESCE(w.lifecycle,'active')<>'trashed'",&[&o.project_ref,&o.user_id,key])?;if let Some(r)=rows.first(){if r[0]=="1"{completed+=1}}else{missing+=1}}}else{
 let project=g.project_id.as_deref().ok_or_else(bad)?;
 if db.query("SELECT id FROM workspace_entries WHERE project_ref=?1 AND user_id=?2 AND kind='project' AND id=?3",&[&o.project_ref,&o.user_id,project])?.is_empty(){missing=1}else{
 for r in db.query("SELECT t.completed FROM active_tasks t JOIN task_attributes a ON a.task_id=t.id WHERE t.project_ref=?1 AND t.user_id=?2 AND a.project_id=?3",&[&o.project_ref,&o.user_id,project])?{total+=1;if r[0]=="1"{completed+=1}}
 }}Ok(Progress{mode:g.mode,percent:if total==0{0}else{((completed*100)/total)as u8},total,completed,missing})
}
// Expand calendar dates, not fixed 24-hour durations. Missing month-days are skipped.
fn days(a:Date,b:Date)->Result<i64,TaskError>{Ok(a.until(b).map_err(|_|bad())?.get_days()as i64)}
fn weekday(d:Date)->u8{d.weekday().to_monday_one_offset()as u8}
pub(super) fn dates(start:Date,r:&Recurrence,from:Date,to:Date)->Result<Vec<Date>,TaskError>{
 let mut result=Vec::new();let mut ordinal=0u32;let limit=r.count.map(u32::from).unwrap_or(u32::MAX);let until=r.until.as_ref().map(|d|day(d)).transpose()?.unwrap_or(to).min(to);if until<start||to<from{return Ok(result)}
 let mut accept=|d:Date|{if d<start||d>until{return false}ordinal+=1;if ordinal<=limit&&d>=from{result.push(d)}ordinal>=limit};
 match r.frequency.as_str(){
 "none"=>{accept(start);},
 "daily"=>{let step=i64::from(r.interval);let n=days(start,from)?.max(0)/step;ordinal=n as u32;let mut d=start.checked_add(Span::new().days(n*step)).map_err(|_|bad())?;while d<=until{if accept_with(&mut result,&mut ordinal,limit,start,from,until,d){break}let Ok(next)=d.checked_add(Span::new().days(step))else{break};d=next;}},
 "weekly"=>{let anchor=start.checked_add(Span::new().days(1-i64::from(weekday(start)))).map_err(|_|bad())?;let mut wd=if r.weekdays.is_empty(){vec![weekday(start)]}else{r.weekdays.clone()};wd.sort();let skip=wd.iter().filter(|w|**w<weekday(start)).count()as u32;let step=7*i64::from(r.interval);let n=days(anchor,from)?.max(0)/step;ordinal=(n as u32*wd.len()as u32).saturating_sub(skip);let mut week=anchor.checked_add(Span::new().days(n*step)).map_err(|_|bad())?;
 'weeks:while week<=until{for w in &wd{let Ok(d)=week.checked_add(Span::new().days(i64::from(*w)-1))else{break 'weeks};if accept_with(&mut result,&mut ordinal,limit,start,from,until,d){break 'weeks}}let Ok(next)=week.checked_add(Span::new().days(step))else{break};week=next;}},
 "monthly"|"yearly"=>{let step=i32::from(r.interval)*if r.frequency=="yearly"{12}else{1};let first=i32::from(start.year())*12+i32::from(start.month())-1;let last=i32::from(until.year())*12+i32::from(until.month())-1;let begin=if r.count.is_some(){0}else{((i32::from(from.year())*12+i32::from(from.month())-1-first).max(0)/step).max(0)};let mut n=begin;
 while first+n*step<=last{let m=first+n*step;if let Ok(d)=Date::new((m/12)as i16,(m%12+1)as i8,start.day()){if accept_with(&mut result,&mut ordinal,limit,start,from,until,d){break}}n+=1;}},_=>return Err(bad())}
 Ok(result)
}
fn accept_with(out:&mut Vec<Date>,ordinal:&mut u32,limit:u32,start:Date,from:Date,until:Date,d:Date)->bool{if d<start||d>until{return false}*ordinal+=1;if *ordinal<=limit&&d>=from{out.push(d)}*ordinal>=limit}
pub(super) fn is_occurrence(start:Date,r:&Recurrence,d:Date)->Result<bool,TaskError>{Ok(!dates(start,r,d,d)?.is_empty())}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Occurrence{pub id:String,pub title:String,pub details:String,pub event_date:String,pub start_time:Option<String>,pub end_time:Option<String>,pub end_date:String,pub revision:i64,pub created_at:String,pub updated_at:String,pub occurrence_date:String,pub series_date:String,pub plan:Value,pub adjusted:bool,pub starts_at:Option<String>,pub ends_at:Option<String>}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Occurrences{pub items:Vec<Occurrence>,pub truncated:bool}
fn hhmm(t:Time)->String{format!("{:02}:{:02}",t.hour(),t.minute())}
pub(super) fn occurrences_db(db:&Connection,o:&TaskOwner,from:&str,to:&str,view_zone:&str)->Result<Occurrences,TaskError>{
 let begin=day(from)?;let end=day(to)?;if begin>end||days(begin,end)?>93{return Err(bad())}let view=zone(view_zone)?;
 let lo=begin.checked_sub(Span::new().days(2)).unwrap_or(begin);let hi=end.checked_add(Span::new().days(2)).unwrap_or(end);let mut items=Vec::new();
 let rows=db.query("SELECT id,title,details,event_date,COALESCE(start_time,''),COALESCE(end_time,''),revision,created_at,updated_at FROM calendar_events WHERE project_ref=?1 AND user_id=?2 ORDER BY id",&[&o.project_ref,&o.user_id])?;
 let plans:std::collections::HashMap<String,Value>=db.query("SELECT id,payload FROM planning_details WHERE project_ref=?1 AND user_id=?2 AND kind='event'",&[&o.project_ref,&o.user_id])?.into_iter().map(|r|Ok((r[0].clone(),serde_json::from_str(&r[1]).map_err(|_|bad())?))).collect::<Result<_,TaskError>>()?;
 for r in rows{let p=plans.get(&r[0]).cloned().unwrap_or_else(||empty("event"));let plan=parse_event(&p)?;let origin=day(&r[3])?;let tz=if plan.time_zone=="floating"{view.clone()}else{zone(&plan.time_zone)?};
 let mut candidates=dates(origin,&plan.recurrence,lo,hi)?;
 for ex in &plan.exceptions{if !ex.cancelled&&day(&ex.moved_date)?>=lo&&day(&ex.moved_date)?<=hi{let d=day(&ex.date)?;if is_occurrence(origin,&plan.recurrence,d)?&&!candidates.contains(&d){candidates.push(d)}}}
 for date in candidates{let ex=plan.exceptions.iter().find(|e|e.date==date.to_string());if ex.is_some_and(|e|e.cancelled){continue}let actual=ex.map(|e|day(&e.moved_date)).transpose()?.unwrap_or(date);
 let start=ex.map(|e|e.start_time.as_deref()).unwrap_or((!r[4].is_empty()).then_some(r[4].as_str()));let finish=ex.map(|e|e.end_time.as_deref()).unwrap_or((!r[5].is_empty()).then_some(r[5].as_str()));
 let(mut display,mut end_date,mut start_time,mut end_time,mut starts_at,mut ends_at,mut adjusted)=(actual,actual,None,None,None,None,false);
 if let Some(s)=start{let t=clock(s)?;let dt=actual.at(t.hour(),t.minute(),0,0);let z=tz.to_ambiguous_zoned(dt).compatible().map_err(|_|bad())?;adjusted=z.datetime()!=dt;let converted=z.with_time_zone(view.clone());display=converted.date();start_time=Some(hhmm(converted.time()));starts_at=Some(z.timestamp().to_string());end_date=display;
 if let Some(e)=finish{let t=clock(e)?;let dt=actual.at(t.hour(),t.minute(),0,0);let mut ze=tz.to_ambiguous_zoned(dt).compatible().map_err(|_|bad())?;adjusted|=ze.datetime()!=dt;
 if ze.timestamp()<=z.timestamp(){let a=clock(s)?;ze=z.checked_add(Span::new().minutes((i64::from(t.hour())-i64::from(a.hour()))*60+i64::from(t.minute())-i64::from(a.minute()))).map_err(|_|bad())?;adjusted=true;}
 let converted=ze.with_time_zone(view.clone());end_date=converted.date();end_time=Some(hhmm(converted.time()));ends_at=Some(ze.timestamp().to_string());}}
 if display<begin||display>end{continue}items.push(Occurrence{id:r[0].clone(),title:r[1].clone(),details:r[2].clone(),event_date:display.to_string(),start_time,end_time,end_date:end_date.to_string(),revision:r[6].parse().map_err(|_|bad())?,created_at:r[7].clone(),updated_at:r[8].clone(),occurrence_date:date.to_string(),series_date:r[3].clone(),plan:p.clone(),adjusted,starts_at,ends_at});
 }
 }
 items.sort_by(|a,b|a.event_date.cmp(&b.event_date).then(a.start_time.cmp(&b.start_time)).then(a.id.cmp(&b.id)).then(a.occurrence_date.cmp(&b.occurrence_date)));
 let truncated=items.len()>2000;items.truncate(2000);Ok(Occurrences{items,truncated})
}
pub fn occurrences(path:&Path,o:&TaskOwner,from:&str,to:&str,view_zone:&str)->Result<Occurrences,TaskError>{o.validate()?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let p=occurrences_db(&db,o,from,to,view_zone)?;tx.commit()?;Ok(p)}

pub(super) fn device_zone()->String{TimeZone::system().iana_name().unwrap_or("UTC").to_owned()}

#[cfg(test)]
mod tests{
 use super::*;use crate::storage::{calendar,goals,tasks};
 fn owner()->TaskOwner{TaskOwner{project_ref:"planning-test".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}
 fn path()->std::path::PathBuf{let p=std::env::temp_dir().join(format!("metis-planning-{}",std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));std::fs::create_dir_all(&p).unwrap();p.join("local.db")}
 #[test]fn recurrence_boundaries(){
  let mut p=empty("event");p["recurrence"]["frequency"]=json!("monthly");p["recurrence"]["count"]=json!(3);let r=parse_event(&p).unwrap().recurrence;
  let actual=dates(day("2026-01-31").unwrap(),&r,day("2026-02-01").unwrap(),day("2026-06-30").unwrap()).unwrap();
  assert_eq!(actual.iter().map(ToString::to_string).collect::<Vec<_>>(),vec!["2026-03-31","2026-05-31"]);
  p["recurrence"]["frequency"]=json!("weekly");p["recurrence"]["interval"]=json!(2);p["recurrence"]["weekdays"]=json!([1,5]);p["recurrence"]["count"]=json!(4);
  let r=parse_event(&p).unwrap().recurrence;let ds=dates(day("2026-01-07").unwrap(),&r,day("2026-01-01").unwrap(),day("2026-03-01").unwrap()).unwrap();
  assert_eq!(ds.iter().map(ToString::to_string).collect::<Vec<_>>(),vec!["2026-01-09","2026-01-19","2026-01-23","2026-02-02"]);
  assert!(!is_occurrence(day("2026-01-07").unwrap(),&r,day("2026-02-06").unwrap()).unwrap());
  p["recurrence"]=json!({"frequency":"yearly","interval":1,"weekdays":[],"until":null,"count":2});let r=parse_event(&p).unwrap().recurrence;
  assert_eq!(dates(day("2024-02-29").unwrap(),&r,day("2024-01-01").unwrap(),day("2030-12-31").unwrap()).unwrap().len(),2);
 }
 #[test]fn calendar_atomic_timezone_exception_and_roundtrip(){
  let path=path();let o=owner();let key="a".repeat(32);let mut p=empty("event");p["timeZone"]=json!("America/New_York");p["recurrence"]["frequency"]=json!("daily");p["recurrence"]["count"]=json!(3);
  let event=calendar::commit(&path,&o,&key,0,"Focus","","2026-03-07",Some("02:30"),Some("03:00"),&p).unwrap();
  let page=occurrences(&path,&o,"2026-03-07","2026-03-10","UTC").unwrap();assert_eq!(page.items.len(),3);assert!(page.items[1].adjusted);assert_eq!(page.items[0].start_time.as_deref(),Some("07:30"));
  p["exceptions"]=json!([{"date":"2026-03-07","cancelled":false,"movedDate":"2026-05-01","startTime":"09:00","endTime":"10:00"},{"date":"2026-03-09","cancelled":true,"movedDate":"2026-03-09","startTime":null,"endTime":null}]);
  let changed=calendar::commit(&path,&o,&key,event.revision,"Focus","","2026-03-07",Some("02:30"),Some("03:00"),&p).unwrap();
  assert_eq!(occurrences(&path,&o,"2026-05-01","2026-05-02","UTC").unwrap().items.len(),1);
  assert_eq!(occurrences(&path,&o,"2026-03-07","2026-03-10","UTC").unwrap().items.len(),1);
  assert!(calendar::commit(&path,&o,&key,1,"Stale","","2026-03-07",Some("02:30"),Some("03:00"),&p).is_err());
  let(db,_)=connect(&path).unwrap();let payload=inbox::local(&db,&o,"event",&key,&json!({})).unwrap().unwrap();assert_eq!(payload["plan"],p);assert!(inbox::import_valid("event",&payload));
  let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};
  assert!(occurrences(&path,&other,"2026-05-01","2026-05-02","UTC").unwrap().items.is_empty());
  calendar::delete(&path,&o,&key,changed.revision).unwrap();assert_eq!(value(&db,&o,"event",&key).unwrap(),empty("event"));
  drop(db);std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
 }
 #[test]fn goal_sources_recompute_and_preserve_manual_value(){
  let path=path();let o=owner();let key="b".repeat(32);let a=tasks::create(&path,&o,&"c".repeat(32),"First").unwrap();let b=tasks::create(&path,&o,&"d".repeat(32),"Second").unwrap();
  goals::create(&path,&o,&key,"Goal","","active",None,35).unwrap();let base=goal_get(&path,&o,&key).unwrap();let p=json!({"mode":"tasks","taskIds":[a.id,b.id],"projectId":null});
  goal_save(&path,&o,&key,base["digest"].as_str().unwrap(),&p).unwrap();
  tasks::set_completed(&path,&o,&a.id,true).unwrap();
  let g=goals::get_record(&path,&o,&key).unwrap();assert_eq!(g.progress,35);assert_eq!(g.source.percent,50);
  assert!(goal_save(&path,&o,&key,base["digest"].as_str().unwrap(),&empty("goal")).is_err());
  let(db,_)=connect(&path).unwrap();let payload=inbox::local(&db,&o,"goal",&key,&json!({})).unwrap().unwrap();assert_eq!(payload["plan"],p);assert_eq!(payload["progress"],35);
  assert_eq!(goals::summary(&path,&o,"2026-11-29").unwrap().average_progress,50);
  let snapshot=crate::storage::backup::collect(&db,&o).unwrap();
  let tx=Transaction::begin(&db).unwrap();crate::storage::backup::install(&db,&o,&snapshot).unwrap();tx.commit().unwrap();
  assert_eq!(goals::get_record(&path,&o,&key).unwrap().source.percent,50);
  let mut old=snapshot;old.tables.truncate(13);old.schema=15;crate::storage::backup::normalize(&mut old);crate::storage::backup::validate(&old,&o).unwrap();
  let digest=inbox::digest(&payload).unwrap();
  let op=crate::storage::outbound::prepare(&path,&o,"goal",&key,&digest,"","").unwrap();assert_eq!(op.payload["plan"],empty("goal"));
  crate::storage::outbound::acknowledge(&path,&o,"goal",&key,&op.operation_id,1).unwrap();
  assert!(crate::storage::outbound::prepare(&path,&o,"goal",&key,&digest,"","").is_err());
  for t in [&a.id,&b.id]{db.query("INSERT INTO cloud_bindings VALUES(?1,?2,'task',?3,1,?4)",&[&o.project_ref,&o.user_id,t,&json!({"deletedAt":null}).to_string()]).unwrap();}
  let op=crate::storage::outbound::prepare(&path,&o,"goal",&key,&digest,"","").unwrap();assert_eq!(op.payload["plan"],p);
  crate::storage::outbound::acknowledge(&path,&o,"goal",&key,&op.operation_id,2).unwrap();
  let other_path=path.parent().unwrap().join("other.db");let(other_db,_)=connect(&other_path).unwrap();let tx=Transaction::begin(&other_db).unwrap();
  inbox::write_local(&other_db,&o,"goal",&key,&payload,false,false).unwrap();tx.commit().unwrap();
  assert_eq!(value(&other_db,&o,"goal",&key).unwrap(),p);assert_eq!(goals::get_record(&other_path,&o,&key).unwrap().source.missing,2);
  drop(other_db);
  drop(db);std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
 }
}
