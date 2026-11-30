use super::{connect,inbox,money,sqlite::Transaction,tasks::{TaskError,TaskOwner}};
use serde_json::{Value,json};use jiff::{civil::Date,Span};use std::path::Path;
fn bad()->TaskError{TaskError::InvalidInput}
fn date(s:&str)->Result<Date,TaskError>{if !inbox::valid_day(s){return Err(bad())}s.parse().map_err(|_|bad())}
pub(super) fn month_day(month:&str,day:i8)->Result<Date,TaskError>{let start=date(&format!("{month}-01"))?;Date::new(start.year(),start.month(),day.min(start.days_in_month())).map_err(|_|bad())}
pub(super) fn schedule(p:&Value)->Result<Vec<(String,i64)>,TaskError>{
 let start=date(p["firstDate"].as_str().ok_or_else(bad)?)?;let count=p["count"].as_i64().ok_or_else(bad)?;let amount=p["amountCents"].as_i64().ok_or_else(bad)?;
 if !(1..=120).contains(&count)||amount<count{return Err(bad())}
 (0..count).map(|n|{let first=Date::new(start.year(),start.month(),1).map_err(|_|bad())?.checked_add(Span::new().months(n)).map_err(|_|bad())?;
 let d=Date::new(first.year(),first.month(),start.day().min(first.days_in_month())).map_err(|_|bad())?;Ok((d.to_string(),amount/count+if n<amount%count{1}else{0}))}).collect()
}

#[cfg(test)]
mod tests {
 use super::*;
 use super::super::{backup,finance,outbound};
 struct Temp(std::path::PathBuf);
 impl Temp {fn new()->Self {let p=std::env::temp_dir().join(format!("metis-cards-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));std::fs::create_dir(&p).unwrap();Self(p)} fn db(&self)->std::path::PathBuf{self.0.join("data.sqlite3")}}
 impl Drop for Temp {fn drop(&mut self){let _=std::fs::remove_dir_all(&self.0);}}
 fn owner()->TaskOwner{TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}
 fn card()->Value{json!({"title":"Card","kind":"credit","currency":"TRY","openingCents":0,"openingDate":"2028-01-01","archived":false,"card":{"limitCents":50000,"closingDay":31,"dueDays":10}})}
 fn plan(a:&str)->Value{json!({"title":"Purchase","accountId":a,"category":"Home","amountCents":10000,"entryDate":"2028-01-15","firstDate":"2028-01-31","count":3,"currency":"TRY","memo":"","voided":false,"reason":""})}
 #[test] fn exact_schedule_reports_payments_and_cancellation(){
  let temp=Temp::new();let path=temp.db();let o=owner();let a="a".repeat(32);let b="b".repeat(32);let id="c".repeat(32);let pay="d".repeat(32);
  let bank=json!({"title":"Bank","kind":"bank","currency":"TRY","openingCents":50000,"openingDate":"2028-01-01","archived":false});
  money::save(&path,&o,"account",&a,"",&card()).unwrap();money::save(&path,&o,"account",&b,"",&bank).unwrap();
  let p=plan(&a);let parts=schedule(&p).unwrap();assert_eq!(parts,vec![("2028-01-31".into(),3334),("2028-02-29".into(),3333),("2028-03-31".into(),3333)]);
  let r=money::save(&path,&o,"installment",&id,"",&p).unwrap();money::save(&path,&o,"installment",&id,"",&p).unwrap();
  let(db,_)=connect(&path).unwrap();let sql=db.query("SELECT entry_date,amount_cents FROM installment_schedule ORDER BY installment_number",&[]).unwrap();assert_eq!(sql,parts.iter().map(|(d,n)|vec![d.clone(),n.to_string()]).collect::<Vec<_>>());
  for (m,n) in [("2028-01",3334),("2028-02",3333),("2028-03",3333)]{assert_eq!(money::page(&path,&o,m,"","",0,false).unwrap()["expenseCents"],n);assert_eq!(finance::totals(&path,&o,m).unwrap()[0].amount_cents,n);}
  finance::set_budget(&path,&o,"2028-02","Home",5000).unwrap();assert_eq!(finance::budgets(&path,&o,"2028-02").unwrap()[0].spent_cents,3333);
  let s=page(&path,&o,"2028-01","2028-02-05").unwrap();assert_eq!(s["cards"][0]["remainingCents"],3334);assert_eq!(s["cards"][0]["futureInstallmentsCents"],6666);assert_eq!(s["cards"][0]["totalDebtCents"],10000);assert_eq!(s["cards"][0]["availableCents"],40000);
  let mut payment=json!({"title":"Payment","fromAccountId":b,"toAccountId":a,"amountCents":1000,"entryDate":"2028-02-05","currency":"TRY","memo":"","voided":false,"reason":""});
  let pr=money::save(&path,&o,"transfer",&pay,"",&payment).unwrap();money::save(&path,&o,"transfer",&pay,"",&payment).unwrap();
  let s=page(&path,&o,"2028-01","2028-02-05").unwrap();assert_eq!(s["cards"][0]["status"],"partial");assert_eq!(s["cards"][0]["remainingCents"],2334);assert_eq!(s["cards"][0]["totalDebtCents"],9000);assert_eq!(s["cards"][0]["paymentCount"],1);
  assert_eq!(page(&path,&o,"2028-01","2028-02-11").unwrap()["cards"][0]["status"],"overdue");
  payment["amountCents"]=json!(3334);payment["reason"]=json!("Full payment");let pr=money::save(&path,&o,"transfer",&pay,pr["digest"].as_str().unwrap(),&payment).unwrap();assert_eq!(page(&path,&o,"2028-01","2028-02-05").unwrap()["cards"][0]["status"],"paid");assert_eq!(finance::totals(&path,&o,"2028-02").unwrap()[0].amount_cents,3333);
  payment["voided"]=json!(true);payment["reason"]=json!("Payment reversed");money::save(&path,&o,"transfer",&pay,pr["digest"].as_str().unwrap(),&payment).unwrap();assert_eq!(page(&path,&o,"2028-01","2028-02-05").unwrap()["cards"][0]["remainingCents"],3334);
  let mut void=p.clone();void["voided"]=json!(true);void["reason"]=json!("Purchase cancelled");money::save(&path,&o,"installment",&id,r["digest"].as_str().unwrap(),&void).unwrap();assert!(finance::totals(&path,&o,"2028-02").unwrap().is_empty());assert_eq!(page(&path,&o,"2028-01","2028-02-05").unwrap()["cards"][0]["totalDebtCents"],0);
 }
 #[test] fn validation_delivery_and_backup(){
  let temp=Temp::new();let path=temp.db();let o=owner();let a="a".repeat(32);let id="c".repeat(32);let p=plan(&a);let c=card();let cr=money::save(&path,&o,"account",&a,"",&c).unwrap();
  let mut invalid=c.clone();invalid["card"]["closingDay"]=json!(15);assert!(money::save(&path,&o,"account",&a,cr["digest"].as_str().unwrap(),&invalid).is_err());
  let mut invalid=p.clone();invalid["firstDate"]=json!("9999-12-31");assert!(!money::valid("installment",&invalid));invalid=p.clone();invalid["amountCents"]=json!(2);assert!(!money::valid("installment",&invalid));invalid=p.clone();invalid["firstDate"]=json!("2028-01-14");assert!(!money::valid("installment",&invalid));
  let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};assert!(money::save(&path,&other,"installment",&id,"",&p).is_err());
  let r=money::save(&path,&o,"installment",&id,"",&p).unwrap();assert!(outbound::prepare(&path,&o,"installment",&id,r["digest"].as_str().unwrap(),"","").is_err());
  let op=outbound::prepare(&path,&o,"account",&a,cr["digest"].as_str().unwrap(),"","").unwrap();outbound::acknowledge(&path,&o,"account",&a,&op.operation_id,1).unwrap();let op=outbound::prepare(&path,&o,"installment",&id,r["digest"].as_str().unwrap(),"","").unwrap();outbound::acknowledge(&path,&o,"installment",&id,&op.operation_id,1).unwrap();
  let(db,_)=connect(&path).unwrap();let snapshot=backup::collect(&db,&o).unwrap();let tx=Transaction::begin(&db).unwrap();backup::install(&db,&o,&snapshot).unwrap();tx.commit().unwrap();
  let second=Temp::new();let(db,_)=connect(&second.db()).unwrap();let tx=Transaction::begin(&db).unwrap();inbox::write_local(&db,&o,"account",&a,&c,false,false).unwrap();inbox::write_local(&db,&o,"installment",&id,&p,false,false).unwrap();tx.commit().unwrap();assert_eq!(page(&second.db(),&o,"2028-01","2028-02-05").unwrap(),page(&path,&o,"2028-01","2028-02-05").unwrap());
 }
}
pub fn page(path:&Path,o:&TaskOwner,month:&str,as_of:&str)->Result<Value,TaskError>{
 o.validate()?;let now=date(as_of)?;let first=month_day(month,1)?;let previous=first.checked_sub(Span::new().months(1)).map_err(|_|bad())?;
 let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let all=money::all(&db,o)?;let mut cards=vec![];
 for(k,id,p)in &all{if k!="account"||p["kind"]!="credit"{continue}let c=&p["card"];let closing=month_day(month,c["closingDay"].as_i64().ok_or_else(bad)? as i8)?;
 let prior=month_day(&format!("{:04}-{:02}",previous.year(),previous.month()),c["closingDay"].as_i64().ok_or_else(bad)? as i8)?;let due=closing.checked_add(Span::new().days(c["dueDays"].as_i64().ok_or_else(bad)?)).map_err(|_|bad())?;
 let cutoff=closing.min(now);let mut debits=0i64;let mut credits=0i64;let mut closing_credits=0i64;let mut period_debits=0i64;let mut period_credits=0i64;let mut commitment=0i64;let mut plans=vec![];let mut payments=vec![];
 let mut movements=vec![(p["openingDate"].as_str().ok_or_else(bad)?.to_owned(),-p["openingCents"].as_i64().ok_or_else(bad)?)];
 for(kind,key,v)in &all{
  if kind=="finance"&&v["book"]["accountId"]==*id&&v["book"]["voided"]!=true{movements.push((v["entryDate"].as_str().ok_or_else(bad)?.into(),v["amountCents"].as_i64().ok_or_else(bad)?*if v["direction"]=="expense"{1}else{-1}));}
  if kind=="transfer"&&v["voided"]!=true{let n=v["amountCents"].as_i64().ok_or_else(bad)?;let d=v["entryDate"].as_str().ok_or_else(bad)?;
   if v["fromAccountId"]==*id{movements.push((d.into(),n));}if v["toAccountId"]==*id{movements.push((d.into(),-n));if d<=as_of{payments.push(json!({"id":key,"title":v["title"],"date":d,"amountCents":n}));}}
  }
  if kind=="installment"&&v["accountId"]==*id&&v["voided"]!=true&&v["entryDate"].as_str().ok_or_else(bad)?<=as_of{let parts=schedule(v)?;let pending=parts.iter().filter(|(d,_)|d.as_str()>as_of).map(|(_,n)|*n).sum::<i64>();commitment=commitment.checked_add(pending).ok_or_else(bad)?;
   plans.push(json!({"id":key,"title":v["title"],"amountCents":v["amountCents"],"pendingCents":pending,"parts":parts.iter().enumerate().map(|(i,(d,n))|json!({"number":i+1,"date":d,"amountCents":n})).collect::<Vec<_>>()}));movements.extend(parts);
  }
 }
 let mut total_due=0i64;for(d,n)in &movements{let dt=date(d)?;if dt<=now{total_due=total_due.checked_add(*n).ok_or_else(bad)?;}
 if *n>0&&dt<=cutoff{debits=debits.checked_add(*n).ok_or_else(bad)?;if dt>prior{period_debits+=n}}
 if *n<0&&dt<=now{credits=credits.checked_sub(*n).ok_or_else(bad)?;if dt<=cutoff{closing_credits-=n;if dt>prior{period_credits-=n}}}
 }
 let remaining=(debits-credits).max(0);let closing_debt=(debits-closing_credits).max(0);let debt=(total_due+commitment).max(0);let limit=c["limitCents"].as_i64().ok_or_else(bad)?;
 if [debits,credits,total_due,commitment,debt].iter().any(|n|n.unsigned_abs()>9007199254740991){return Err(bad())}
 payments.sort_by(|a,b|b["date"].as_str().cmp(&a["date"].as_str()).then(a["id"].as_str().cmp(&b["id"].as_str())));let payment_count=payments.len();payments.truncate(20);
 cards.push(json!({"id":id,"title":p["title"],"archived":p["archived"],"closingDate":closing.to_string(),"dueDate":due.to_string(),"periodDebitCents":period_debits,"periodCreditCents":period_credits,"closingDebtCents":closing_debt,"remainingCents":remaining,"paidAfterCloseCents":(closing_debt-remaining).max(0),"totalDebtCents":debt,"futureInstallmentsCents":commitment,"availableCents":limit-debt,"limitCents":limit,"status":if now<closing{"open"}else if remaining==0{"paid"}else if now>due{"overdue"}else if remaining<closing_debt{"partial"}else{"due"},"plans":plans,"payments":payments,"paymentCount":payment_count}));
 }
 tx.commit()?;Ok(json!({"cards":cards,"asOf":as_of}))
}
