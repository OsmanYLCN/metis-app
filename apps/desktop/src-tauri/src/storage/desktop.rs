use super::{connect,inbox,planning,sqlite::Transaction,tasks::{TaskOwner,TaskError}};
use serde::{Deserialize,Serialize};use serde_json::{Value,json};use sha2::{Digest,Sha256};use std::path::Path;
#[derive(Clone,Deserialize,Serialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Preferences{#[serde(default)]pub daily_digest:bool,#[serde(default)]pub weekly_digest:bool,#[serde(default)]pub repeat_daily:bool,#[serde(default)]pub advance_days:u8,pub notifications:bool,pub reminders:bool,pub automation_messages:bool,pub quiet:bool,pub quiet_start:String,pub quiet_end:String,pub time_zone:String,pub daily_at:String,pub lead_minutes:u16,pub preview:bool,pub close_to_tray:bool}
impl Default for Preferences{fn default()->Self{Self{daily_digest:false,weekly_digest:false,repeat_daily:false,advance_days:0,notifications:false,reminders:true,automation_messages:true,quiet:true,quiet_start:"22:00".into(),quiet_end:"08:00".into(),time_zone:planning::device_zone(),daily_at:"09:00".into(),lead_minutes:15,preview:false,close_to_tray:false}}}
fn bad()->TaskError{TaskError::InvalidInput}
fn minute(s:&str)->Result<i16,TaskError>{if s.len()!=5{return Err(bad())}let t: jiff::civil::Time=format!("{s}:00").parse().map_err(|_|bad())?;Ok(t.hour() as i16*60+t.minute() as i16)}
impl Preferences{
 pub fn validate(&self)->Result<(),TaskError>{planning::zone(&self.time_zone)?;minute(&self.quiet_start)?;minute(&self.quiet_end)?;minute(&self.daily_at)?;if self.advance_days>30||self.quiet&&self.quiet_start==self.quiet_end||![0,5,15,30,60].contains(&self.lead_minutes){return Err(bad())}Ok(())}
 pub fn quiet_at(&self,now:jiff::Timestamp)->Result<bool,TaskError>{if !self.quiet{return Ok(false)}let local=now.to_zoned(planning::zone(&self.time_zone)?);let n=local.hour()as i16*60+local.minute()as i16;let start=minute(&self.quiet_start)?;let end=minute(&self.quiet_end)?;Ok(if start<end{n>=start&&n<end}else{n>=start||n<end})}
}
pub fn preferences(path:&Path,o:&TaskOwner)->Result<Preferences,TaskError>{o.validate()?;let(db,_)=connect(path)?;let p=match db.query("SELECT payload FROM desktop_preferences WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?.first(){Some(r)=>serde_json::from_str(&r[0]).map_err(|_|bad())?,None=>Preferences::default()};p.validate()?;Ok(p)}
pub fn config(path:&Path,o:&TaskOwner,p:Option<Preferences>,expected:Option<&str>)->Result<Value,TaskError>{
 o.validate()?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let old=match db.query("SELECT payload FROM desktop_preferences WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?.first(){Some(r)=>serde_json::from_str::<Preferences>(&r[0]).map_err(|_|bad())?,None=>Preferences::default()};
 let current=serde_json::to_value(&old).map_err(|_|bad())?;let value=if let Some(p)=p{p.validate()?;if expected!=Some(inbox::digest(&current)?.as_str()){return Err(TaskError::Conflict)}let v=serde_json::to_value(&p).map_err(|_|bad())?;db.query("INSERT INTO desktop_preferences VALUES(?1,?2,?3) ON CONFLICT(project_ref,user_id) DO UPDATE SET payload=excluded.payload",&[&o.project_ref,&o.user_id,&v.to_string()])?;v}else{current};
 let history=db.query("SELECT id,kind,title,status,attempts,last_attempt FROM notification_deliveries WHERE project_ref=?1 AND user_id=?2 ORDER BY last_attempt DESC,id LIMIT 30",&[&o.project_ref,&o.user_id])?.iter().map(|r|json!({"id":r[0],"kind":r[1],"title":r[2],"status":r[3],"attempts":r[4],"at":r[5]})).collect::<Vec<_>>();tx.commit()?;Ok(json!({"preferences":value,"digest":inbox::digest(&value)?,"history":history}))
}
#[derive(Clone)]pub struct Notice{pub id:String,pub kind:String,pub source:String,pub title:String,pub body:String}
pub(super) fn key(s:&str)->String{format!("{:x}",Sha256::digest(s))[..32].to_string()}
fn eligible_db(db:&super::sqlite::Connection,o:&TaskOwner,key:&str,now:i64)->Result<bool,TaskError>{let rows=db.query("SELECT status,attempts,last_attempt FROM notification_deliveries WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,key])?;let Some(r)=rows.first()else{return Ok(true)};let attempts=r[1].parse::<u32>().map_err(|_|bad())?;let last=r[2].parse::<i64>().map_err(|_|bad())?;Ok(r[0]=="failed"&&attempts<3&&now-last>=if attempts==1{60}else{300})}
#[cfg(test)]fn eligible(path:&Path,o:&TaskOwner,key:&str,now:i64)->Result<bool,TaskError>{let(db,_)=connect(path)?;eligible_db(&db,o,key,now)}
pub fn candidates(path:&Path,o:&TaskOwner,p:&Preferences,now:jiff::Timestamp)->Result<Vec<Notice>,TaskError>{
 o.validate()?;p.validate()?;if !p.notifications||p.quiet_at(now)?{return Ok(vec![])}let(db,_)=connect(path)?;super::backup::ensure_send_allowed(&db,o)?;let mut out=vec![];let seconds=now.as_second();
 if p.automation_messages{let after=now.checked_sub(jiff::Span::new().hours(24*7)).map_err(|_|bad())?.to_string();
 let rows=db.query("SELECT id,title,body FROM automation_messages WHERE project_ref=?1 AND user_id=?2 AND is_read=0 AND created_at>=?3 ORDER BY created_at,id",&[&o.project_ref,&o.user_id,&after])?;
 for r in rows{let id=key(&format!("automation:{}",r[0]));if eligible_db(&db,o,&id,seconds)?{out.push(Notice{id,kind:"automation".into(),source:r[0].clone(),title:r[1].clone(),body:r[2].chars().take(300).collect()});if out.len()==2{break}}}}
 if p.reminders||p.daily_digest||p.weekly_digest{
 let local=now.to_zoned(planning::zone(&p.time_zone)?);let today=local.date().to_string();let tomorrow=local.date().checked_add(jiff::Span::new().days(i64::from(p.advance_days.max(1)))).map_err(|_|bad())?.to_string();let minutes=local.hour()as i16*60+local.minute()as i16;
 if minutes>=minute(&p.daily_at)? {
     for (enabled,days,title) in [(p.daily_digest,0,"Günlük özet"),(p.weekly_digest&&local.date().weekday().to_monday_one_offset()==1,6,"Haftalık özet")] {
         if !enabled||out.len()>=3{continue}
         let id=key(&format!("digest:{today}:{days}"));
         if !eligible_db(&db,o,&id,seconds)?{continue}
         let end=local.date().checked_add(jiff::Span::new().days(days)).map_err(|_|bad())?.to_string();
         let page=super::notifications::page_zone(path,o,&today,&end,"","all","new",0,&p.time_zone)?;
         let count=if days==0{page.today_count}else{page.week_count};
         out.push(Notice{id:id.clone(),source:id,kind:"digest".into(),title:title.into(),body:format!("Bu dönem için {count} okunmamış hatırlatma var.")});
     }
 }
 if !p.reminders||out.len()>=3{return Ok(out)}
 let start=db.query("SELECT offset FROM desktop_scan WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?.first().map(|r|r[0].parse::<u32>().unwrap_or(0)).unwrap_or(0);
 for offset in (start..start.saturating_add(500)).step_by(50){let page=super::notifications::page_zone(path,o,&today,&tomorrow,"","all","new",offset,&p.time_zone)?;let more=page.has_more;
 for r in page.items{let advance=matches!(r.kind.as_str(),"payment"|"document");
 if r.due>today {
     let distance=local.date().until(r.due.parse::<jiff::civil::Date>().map_err(|_|bad())?).map_err(|_|bad())?.get_days();
     if distance>if advance{i32::from(p.advance_days)}else if r.kind=="event"{1}else{0}{continue}
 }
 let day_offset=if r.due>today&&!advance{1440}else{0};let due=day_offset+if r.kind=="event"&&!r.time.is_empty(){minute(&r.time)?-if r.exact_time{0}else{p.lead_minutes as i16}}else{minute(&p.daily_at)?};if minutes<due{continue}let mut event=format!("{}:{}:{}:{}",r.kind,r.id,r.due,r.snoozed_until.as_deref().unwrap_or(""));
 if p.repeat_daily{event.push_str(&today)}else if advance&&r.due>today{event.push_str(":advance")}
 let id=key(&event);if eligible_db(&db,o,&id,seconds)?{out.push(Notice{id,kind:r.kind,source:r.id,title:r.title,body:format!("Plan tarihi: {} {}. Metis'te Bildirimler bölümünü aç.",r.due,r.time)});if out.len()==3{break}}}db.query("INSERT INTO desktop_scan VALUES(?1,?2,?3) ON CONFLICT(project_ref,user_id) DO UPDATE SET offset=excluded.offset",&[&o.project_ref,&o.user_id,&if !more{0}else if out.len()==3{offset}else{offset+50}.to_string()])?;if out.len()==3||!more{break}}
 }Ok(out)
}
pub fn deliver(path:&Path,o:&TaskOwner,n:&Notice,now:jiff::Timestamp,send:impl FnOnce()->Result<(),()>)->Result<bool,TaskError>{
 o.validate()?;let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;if !eligible_db(&db,o,&n.id,now.as_second())?{return Ok(false)}
 // Persist intent first. After a crash, never automatically repeat an uncertain OS submission.
 let existing=db.query("SELECT status FROM notification_deliveries WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,&n.id])?;if existing.first().is_some_and(|r|r[0]!="failed"){return Ok(false)}
 db.query("INSERT INTO notification_deliveries VALUES(?1,?2,?3,?4,?5,?6,'attempting',1,?7) ON CONFLICT(project_ref,user_id,id) DO UPDATE SET status='attempting',attempts=attempts+1,last_attempt=excluded.last_attempt",&[&o.project_ref,&o.user_id,&n.id,&n.kind,&n.source,&n.title,&now.as_second().to_string()])?;tx.commit()?;
 let ok=send().is_ok();db.query("UPDATE notification_deliveries SET status=?4 WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,&n.id,if ok{"queued"}else{"failed"}])?;Ok(ok)
}
pub fn retry(path:&Path,o:&TaskOwner,id:&str)->Result<(),TaskError>{o.validate()?;if !planning::id(id){return Err(bad())}let(db,_)=connect(path)?;db.query("UPDATE notification_deliveries SET status='failed',attempts=0,last_attempt=0 WHERE project_ref=?1 AND user_id=?2 AND id=?3 AND status IN('failed','attempting')",&[&o.project_ref,&o.user_id,id])?;Ok(())}

pub(super) fn validate_storage(db:&super::sqlite::Connection,o:&TaskOwner)->Result<(),TaskError>{
 for r in db.query("SELECT id,kind,source_id,title,status,attempts,last_attempt FROM notification_deliveries WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?{
  if !planning::id(&r[0])||!planning::id(&r[2])||!matches!(r[1].as_str(),"automation"|"task"|"event"|"goal"|"digest"|"payment"|"document")||r[3].chars().count()>500||!matches!(r[4].as_str(),"attempting"|"queued"|"failed")||!r[5].parse::<u8>().is_ok_and(|n|n<=3)||!r[6].parse::<i64>().is_ok_and(|n|n>=0){return Err(bad())}
 }Ok(())
}

#[cfg(test)]mod tests{
 use super::*;
 struct Temp(std::path::PathBuf);impl Temp{fn new()->Self{let p=std::env::temp_dir().join(format!("metis-desktop-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));std::fs::create_dir(&p).unwrap();Self(p)}fn db(&self)->std::path::PathBuf{self.0.join("data.sqlite3")}}impl Drop for Temp{fn drop(&mut self){let _=std::fs::remove_dir_all(&self.0);}}
 fn owner()->TaskOwner{TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}
 fn when(s:&str)->jiff::Timestamp{s.parse().unwrap()}
 #[test]fn quiet_boundaries_and_validation(){
  let mut p=Preferences{time_zone:"Europe/Istanbul".into(),..Preferences::default()};
  assert!(!p.quiet_at(when("2026-12-02T18:59:00Z")).unwrap());assert!(p.quiet_at(when("2026-12-02T19:00:00Z")).unwrap());assert!(p.quiet_at(when("2026-12-03T04:59:00Z")).unwrap());assert!(!p.quiet_at(when("2026-12-03T05:00:00Z")).unwrap());
  p.quiet_start="09:00".into();p.quiet_end="10:00".into();assert!(p.quiet_at(when("2026-12-02T06:00:00Z")).unwrap());assert!(!p.quiet_at(when("2026-12-02T07:00:00Z")).unwrap());p.quiet_end=p.quiet_start.clone();assert!(p.validate().is_err());p.quiet=false;p.time_zone="invalid/zone".into();assert!(p.validate().is_err());
 }
 #[test]fn receipts_backoff_uncertainty_and_backup(){
  let t=Temp::new();let path=t.db();let o=owner();let n=Notice{id:"a".repeat(32),kind:"task".into(),source:"b".repeat(32),title:"Fixture".into(),body:"".into()};let now=when("2026-12-02T09:00:00Z");
  assert!(!deliver(&path,&o,&n,now,||Err(())).unwrap());assert!(!deliver(&path,&o,&n,now,||panic!("retry too soon")).unwrap());
  assert!(!deliver(&path,&o,&n,now.checked_add(jiff::Span::new().seconds(60)).unwrap(),||Err(())).unwrap());assert!(!eligible(&path,&o,&n.id,now.as_second()+359).unwrap());
  assert!(!deliver(&path,&o,&n,now.checked_add(jiff::Span::new().seconds(360)).unwrap(),||Err(())).unwrap());assert!(!eligible(&path,&o,&n.id,now.as_second()+9999).unwrap());retry(&path,&o,&n.id).unwrap();
  let(db,_)=connect(&path).unwrap();db.query("UPDATE notification_deliveries SET status='attempting'",&[]).unwrap();assert!(!deliver(&path,&o,&n,now,||panic!("uncertain attempt duplicated")).unwrap());retry(&path,&o,&n.id).unwrap();assert!(deliver(&path,&o,&n,now,||Ok(())).unwrap());assert!(!deliver(&path,&o,&n,now,||panic!("queued attempt duplicated")).unwrap());
  let c=config(&path,&o,None,None).unwrap();let mut p=Preferences::default();p.notifications=true;p.close_to_tray=true;config(&path,&o,Some(p.clone()),c["digest"].as_str()).unwrap();assert!(config(&path,&o,Some(p),c["digest"].as_str()).is_err());
  let snapshot=super::super::backup::collect(&db,&o).unwrap();let tx=Transaction::begin(&db).unwrap();super::super::backup::install(&db,&o,&snapshot).unwrap();tx.commit().unwrap();assert!(!preferences(&path,&o).unwrap().notifications);assert!(!preferences(&path,&o).unwrap().close_to_tray);assert!(!eligible(&path,&o,&n.id,now.as_second()+9999).unwrap());validate_storage(&db,&o).unwrap();
  let mut legacy=snapshot;legacy.schema=22;legacy.tables.truncate(27);super::super::backup::normalize(&mut legacy);assert_eq!(legacy.schema,super::super::VERSION);assert_eq!(legacy.tables.len(),35);
 }
 #[test]
 fn capture_reminder_uses_its_own_time() {
    let t = Temp::new();
    let path = t.db();
    let o = owner();
    let p = Preferences { notifications: true, time_zone: "UTC".into(), lead_minutes: 15, ..Preferences::default() };
    let mut plan = planning::empty("event");
    plan["category"] = serde_json::json!("reminder");
    let id = "d".repeat(32);
    let save = |at| super::super::calendar::commit(&path,&o,&id,0,"Test","","2026-12-02",at,None,&plan);
    assert!(save(None).is_err());
    save(Some("09:30")).unwrap();
    assert!(candidates(&path,&o,&p,when("2026-12-02T09:15:00Z")).unwrap().is_empty());
    assert_eq!(candidates(&path,&o,&p,when("2026-12-02T09:30:00Z")).unwrap().len(),1);
 }
 #[test]fn reminders_opt_in_read_snooze_owner_and_paging(){
  let t=Temp::new();let path=t.db();let o=owner();let id="c".repeat(32);super::super::tasks::create(&path,&o,&id,"Fixture").unwrap();super::super::tasks::set_planning(&path,&o,&id,None,Some("2026-12-02"),0).unwrap();let now=when("2026-12-02T09:00:00Z");let mut p=Preferences{time_zone:"UTC".into(),..Preferences::default()};assert!(candidates(&path,&o,&p,now).unwrap().is_empty());p.notifications=true;
  assert_eq!(candidates(&path,&o,&p,now).unwrap().len(),1);super::super::notifications::set(&path,&o,"task",&id,"2026-12-02",true,None).unwrap();assert!(candidates(&path,&o,&p,now).unwrap().is_empty());super::super::notifications::set(&path,&o,"task",&id,"2026-12-02",false,Some("2026-12-03")).unwrap();assert!(candidates(&path,&o,&p,now).unwrap().is_empty());let later=when("2026-12-03T09:00:00Z");assert_eq!(candidates(&path,&o,&p,later).unwrap().len(),1);
  let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};assert!(candidates(&path,&other,&p,later).unwrap().is_empty());
  let(db,_)=connect(&path).unwrap();db.query("UPDATE desktop_scan SET offset=2000 WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id]).unwrap();assert!(candidates(&path,&o,&p,later).unwrap().is_empty());assert_eq!(candidates(&path,&o,&p,later).unwrap().len(),1);
 }
 #[test]fn payment_dates_advance_repeat_and_read(){
    let t=Temp::new();let path=t.db();let o=owner();
    let initial=super::super::finance_plan::run(&path,&o,None,None).unwrap();
    let plan=json!({"start":"2026-12","opening":null,"payday":15,"cardDay":20,"autoCard":false,"debts":[],"salaries":{},
       "rules":[{"id":"c".repeat(32),"title":"Private fixture","kind":"utility","date":"2026-12-10","amount":100,"count":1,"target":"","memo":"","skip":[]}]});
    super::super::finance_plan::run(&path,&o,Some(plan),initial["digest"].as_str()).unwrap();
    let mut p=Preferences{notifications:true,advance_days:3,time_zone:"UTC".into(),..Preferences::default()};
    let first=when("2026-12-07T09:01:00Z");
    let next=when("2026-12-08T09:01:00Z");
    let due=when("2026-12-10T09:01:00Z");
    let n=candidates(&path,&o,&p,first).unwrap().pop().unwrap();
    assert_eq!(n.kind,"payment");assert!(!n.title.contains("Private"));
    assert!(deliver(&path,&o,&n,first,||Ok(())).unwrap());
    assert!(candidates(&path,&o,&p,next).unwrap().is_empty());
    assert_eq!(candidates(&path,&o,&p,due).unwrap().len(),1);
    p.repeat_daily=true;
    assert_eq!(candidates(&path,&o,&p,next).unwrap().len(),1);
    super::super::notifications::set(&path,&o,"payment",&n.source,"2026-12-10",true,None).unwrap();
    assert!(candidates(&path,&o,&p,due).unwrap().is_empty());
 }
 #[test]fn digest_weekday_and_receipt(){
    let t=Temp::new();let path=t.db();let o=owner();
    let p=Preferences{notifications:true,daily_digest:true,weekly_digest:true,time_zone:"UTC".into(),..Preferences::default()};
    let monday=when("2026-12-07T09:00:00Z");
    assert!(candidates(&path,&o,&p,when("2026-12-07T08:59:00Z")).unwrap().is_empty());
    let pair=candidates(&path,&o,&p,monday).unwrap();
    assert_eq!(pair.len(),2);
    for n in pair{assert_eq!(n.kind,"digest");assert!(deliver(&path,&o,&n,monday,||Ok(())).unwrap());}
    assert!(candidates(&path,&o,&p,monday).unwrap().is_empty());
    assert_eq!(candidates(&path,&o,&p,when("2026-12-08T09:00:00Z")).unwrap().len(),1);
 }
 #[test]fn event_lead_crosses_midnight_once(){
  let t=Temp::new();let path=t.db();let o=owner();let id="d".repeat(32);
  super::super::calendar::create(&path,&o,&id,"Midnight fixture","","2026-12-03",Some("00:05"),Some("00:15")).unwrap();
  let p=Preferences{notifications:true,quiet:false,time_zone:"UTC".into(),..Preferences::default()};
  assert!(candidates(&path,&o,&p,when("2026-12-02T23:49:00Z")).unwrap().is_empty());
  let now=when("2026-12-02T23:50:00Z");let first=candidates(&path,&o,&p,now).unwrap();assert_eq!(first.len(),1);assert_eq!(first[0].source,id);assert!(deliver(&path,&o,&first[0],now,||Ok(())).unwrap());assert!(candidates(&path,&o,&p,when("2026-12-03T00:01:00Z")).unwrap().is_empty());
 }

}
