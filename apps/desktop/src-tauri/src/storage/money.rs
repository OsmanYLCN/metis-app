use super::{connect,inbox,planning,sqlite::{Connection,Transaction},tasks::{TaskOwner,TaskError}};
use serde_json::{Value,json};
use std::{path::Path,collections::BTreeMap};
fn bad()->TaskError{TaskError::InvalidInput}
pub(super) fn empty()->Value{json!({"accountId":null,"memo":"","voided":false,"reason":""})}
fn shape(p:&Value,fields:&[&str])->bool{p.as_object().is_some_and(|v|v.len()==fields.len()&&fields.iter().all(|k|v.contains_key(*k)))}
fn text(p:&Value,k:&str,max:usize,blank:bool)->bool{p[k].as_str().is_some_and(|s|s.chars().count()<=max&&(blank||!s.is_empty()&&s.trim()==s)&&!s.chars().any(|c|c.is_control()&&!(blank&&['\n','\r','\t'].contains(&c))))}
fn num(p:&Value,k:&str,min:i64,max:i64)->bool{p[k].as_i64().is_some_and(|v|v>=min&&v<=max)}
pub(super) fn valid_book(p:&Value)->bool{shape(p,&["accountId","memo","voided","reason"])&&(p["accountId"].is_null()||p["accountId"].as_str().is_some_and(planning::id))&&text(p,"memo",2000,true)&&p["voided"].is_boolean()&&text(p,"reason",500,true)}
fn card_valid(p:&Value)->bool{if p["kind"]!="credit"{return p["card"].is_null()}let c=&p["card"];shape(c,&["limitCents","closingDay","dueDays"])&&num(c,"limitCents",1,999999999999)&&num(c,"closingDay",1,31)&&num(c,"dueDays",1,60)}
pub(super) fn valid(kind:&str,p:&Value)->bool{
 if !p.is_object()||p.to_string().len()>20000{return false}
 match kind{
 "account"=>((!p.as_object().unwrap().contains_key("card")&&shape(p,&["title","kind","currency","openingCents","openingDate","archived"]))||shape(p,&["title","kind","currency","openingCents","openingDate","archived","card"]))&&card_valid(p)&&text(p,"title",100,false)&&matches!(p["kind"].as_str(),Some("cash"|"bank"|"credit"))&&p["currency"]=="TRY"&&num(p,"openingCents",-999999999999,999999999999)&&p["openingDate"].as_str().is_some_and(inbox::valid_day)&&p["archived"].is_boolean(),
 "installment"=>shape(p,&["title","accountId","category","amountCents","entryDate","firstDate","count","currency","memo","voided","reason"])&&text(p,"title",200,false)&&text(p,"category",60,false)&&p["accountId"].as_str().is_some_and(planning::id)&&num(p,"amountCents",1,999999999999)&&num(p,"count",1,120)&&p["currency"]=="TRY"&&p["entryDate"].as_str().is_some_and(inbox::valid_day)&&p["firstDate"].as_str().is_some_and(inbox::valid_day)&&p["firstDate"].as_str()>=p["entryDate"].as_str()&&super::cards::schedule(p).is_ok()&&text(p,"memo",2000,true)&&text(p,"reason",500,true)&&p["voided"].is_boolean(),
 "transfer"=>shape(p,&["title","fromAccountId","toAccountId","amountCents","entryDate","currency","memo","voided","reason"])&&text(p,"title",200,false)&&["fromAccountId","toAccountId"].iter().all(|k|p[*k].as_str().is_some_and(planning::id))&&p["fromAccountId"]!=p["toAccountId"]&&num(p,"amountCents",1,999999999999)&&p["entryDate"].as_str().is_some_and(inbox::valid_day)&&p["currency"]=="TRY"&&text(p,"memo",2000,true)&&p["voided"].is_boolean()&&text(p,"reason",500,true),
 _=>false
 }}
pub(super) fn book(db:&Connection,o:&TaskOwner,id:&str)->Result<Value,TaskError>{
 let r=db.query("SELECT payload FROM money_details WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?;
 r.first().map(|r|serde_json::from_str(&r[0]).map_err(|_|bad())).unwrap_or_else(||Ok(empty()))
}
pub(super) fn put_book(db:&Connection,o:&TaskOwner,id:&str,p:&Value,deleted:bool)->Result<(),TaskError>{
 if !valid_book(p){return Err(bad())}if deleted{db.query("DELETE FROM money_details WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?;}else{db.query("INSERT INTO money_details VALUES(?1,?2,?3,?4) ON CONFLICT(project_ref,user_id,id) DO UPDATE SET payload=excluded.payload",&[&o.project_ref,&o.user_id,id,&p.to_string()])?;}Ok(())
}
pub(super) fn local(db:&Connection,o:&TaskOwner,kind:&str,id:&str)->Result<Option<Value>,TaskError>{
 let r=db.query("SELECT payload FROM money_records WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND id=?4",&[&o.project_ref,&o.user_id,kind,id])?;
 r.first().map(|r|serde_json::from_str(&r[0]).map_err(|_|bad())).transpose()
}
pub(super) fn history(db:&Connection,o:&TaskOwner,kind:&str,id:&str,before:&Option<Value>,after:&Option<Value>)->Result<(),TaskError>{
 if before==after{return Ok(())}db.query("INSERT INTO money_history(project_ref,user_id,id,kind,record_id,before_payload,after_payload) VALUES(?1,?2,lower(hex(randomblob(16))),?3,?4,?5,?6)",&[&o.project_ref,&o.user_id,kind,id,&json!(before).to_string(),&json!(after).to_string()])?;
 db.query("DELETE FROM money_history WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND record_id=?4 AND id NOT IN(SELECT id FROM money_history WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND record_id=?4 ORDER BY created_at DESC,rowid DESC LIMIT 100)",&[&o.project_ref,&o.user_id,kind,id])?;Ok(())
}
pub(super) fn write(db:&Connection,o:&TaskOwner,kind:&str,id:&str,p:&Value,deleted:bool)->Result<(),TaskError>{
 if !planning::id(id)||!valid(kind,p){return Err(bad())}let before=local(db,o,kind,id)?;
 if deleted{db.query("DELETE FROM money_records WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND id=?4",&[&o.project_ref,&o.user_id,kind,id])?;}else{db.query("INSERT INTO money_records VALUES(?1,?2,?3,?4,?5) ON CONFLICT(project_ref,user_id,kind,id) DO UPDATE SET payload=excluded.payload",&[&o.project_ref,&o.user_id,kind,id,&p.to_string()])?;}
 history(db,o,kind,id,&before,&if deleted{None}else{Some(p.clone())})
}
pub(super) fn refs(kind:&str,p:&Value)->Vec<String>{match kind{"installment"=>p["accountId"].as_str().into_iter().map(str::to_owned).collect(),"finance"=>p["book"]["accountId"].as_str().into_iter().map(str::to_owned).collect(),"transfer"=>["fromAccountId","toAccountId"].iter().filter_map(|k|p[*k].as_str().map(str::to_owned)).collect(),_=>vec![]}}
fn record(db:&Connection,o:&TaskOwner,kind:&str,id:&str)->Result<Value,TaskError>{
 let p=inbox::local(db,o,kind,id,&json!({}))?.ok_or(TaskError::NotFound)?;let h=db.query("SELECT before_payload,after_payload,created_at FROM money_history WHERE project_ref=?1 AND user_id=?2 AND kind=?3 AND record_id=?4 ORDER BY created_at DESC,rowid DESC LIMIT 100",&[&o.project_ref,&o.user_id,kind,id])?.iter().map(|r|Ok(json!({"before":serde_json::from_str::<Value>(&r[0]).map_err(|_|bad())?,"after":serde_json::from_str::<Value>(&r[1]).map_err(|_|bad())?,"at":r[2]}))).collect::<Result<Vec<_>,TaskError>>()?;
 Ok(json!({"id":id,"kind":kind,"payload":p,"digest":inbox::digest(&p)?,"history":h}))
}
pub fn get(path:&Path,o:&TaskOwner,kind:&str,id:&str)->Result<Value,TaskError>{o.validate()?;if !matches!(kind,"account"|"transfer"|"finance"|"installment")||!planning::id(id){return Err(bad())}let(db,_)=connect(path)?;record(&db,o,kind,id)}
pub fn save(path:&Path,o:&TaskOwner,kind:&str,id:&str,digest:&str,p:&Value)->Result<Value,TaskError>{
 o.validate()?;if !matches!(kind,"account"|"transfer"|"finance"|"installment")||!planning::id(id){return Err(bad())}let p=inbox::canonical(kind,p)?;if !inbox::import_valid(kind,&p){return Err(bad())}
 let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let before=inbox::local(&db,o,kind,id,&p)?;
 if let Some(b)=&before{if *b==p{let r=record(&db,o,kind,id)?;tx.commit()?;return Ok(r)}if inbox::digest(b)?!=digest{return Err(TaskError::Conflict)}
 if kind=="account"&&(b["kind"]=="credit"||p["kind"]=="credit")&&(b["kind"]!=p["kind"]||b["card"]["closingDay"]!=p["card"]["closingDay"]||b["card"]["dueDays"]!=p["card"]["dueDays"]){return Err(bad())}
 let reason=if kind=="finance"{&p["book"]["reason"]}else{&p["reason"]};if kind!="account"&&reason.as_str().is_none_or(|s|s.trim().is_empty()){return Err(bad())}
 }else if !digest.is_empty(){return Err(TaskError::NotFound)}
 for account in refs(kind,&p){let a=local(&db,o,"account",&account)?.ok_or(TaskError::NotFound)?;if kind=="installment"&&a["kind"]!="credit"{return Err(bad())}let prior=before.as_ref().map(|b|refs(kind,b)).unwrap_or_default();if a["archived"]==true&&!prior.contains(&account){return Err(TaskError::Conflict)}}
 inbox::write_local(&db,o,kind,id,&p,false,before.is_some())?;let result=record(&db,o,kind,id)?;tx.commit()?;Ok(result)
}
// Balanced postings are derived from one atomic canonical record, never two
// independently synced transfer legs. System counterparts keep the sum at zero.
fn postings(kind:&str,id:&str,p:&Value)->Vec<(String,i64,String)>{
 let mut result=vec![];let mut pair=|a:String,b:String,n:i64,d:&str|{result.push((a,n,d.into()));result.push((b,-n,d.into()));};
 match kind{
 "account"=>pair(id.into(),"system:equity".into(),p["openingCents"].as_i64().unwrap_or(0),p["openingDate"].as_str().unwrap_or("")),
 "finance" if p["book"]["voided"]!=true=>{let n=p["amountCents"].as_i64().unwrap_or(0)*if p["direction"]=="income"{1}else{-1};pair(p["book"]["accountId"].as_str().unwrap_or("unassigned").into(),format!("system:{}",p["direction"].as_str().unwrap_or("")),n,p["entryDate"].as_str().unwrap_or(""));},
 "installment" if p["voided"]!=true=>pair(p["accountId"].as_str().unwrap_or("").into(),"system:expense".into(),-p["amountCents"].as_i64().unwrap_or(0),p["entryDate"].as_str().unwrap_or("")),
 "transfer" if p["voided"]!=true=>pair(p["toAccountId"].as_str().unwrap_or("").into(),p["fromAccountId"].as_str().unwrap_or("").into(),p["amountCents"].as_i64().unwrap_or(0),p["entryDate"].as_str().unwrap_or("")),_=>{}
 }result
}
pub(super) fn all(db:&Connection,o:&TaskOwner)->Result<Vec<(String,String,Value)>,TaskError>{
 let mut all=Vec::new();
 for r in db.query("SELECT kind,id,payload FROM money_records WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?{all.push((r[0].clone(),r[1].clone(),serde_json::from_str::<Value>(&r[2]).map_err(|_|bad())?));}
 for r in db.query("SELECT id FROM finance_entries WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?{if let Some(p)=inbox::local(&db,o,"finance",&r[0],&json!({}))?{all.push(("finance".into(),r[0].clone(),p));}}
Ok(all)
}
pub fn page(path:&Path,o:&TaskOwner,month:&str,query:&str,account:&str,offset:u32,show_void:bool)->Result<Value,TaskError>{
 o.validate()?;if month.len()!=7||!inbox::valid_day(&format!("{month}-01"))||query.chars().count()>100||offset>200000||!(account.is_empty()||account=="unassigned"||planning::id(account)){return Err(bad())}
 let(db,_)=connect(path)?;let tx=Transaction::begin(&db)?;let all=all(&db,o)?;
 let mut balances=BTreeMap::<String,i64>::new();let mut categories=BTreeMap::<String,i64>::new();let mut income=0i64;let mut expense=0i64;let mut transfer=0i64;let mut count=0;let mut rows=vec![];let fold=|s:&str|s.replace('I',"ı").replace('İ',"i").to_lowercase();
 for (k,id,p)in &all{
 for(a,n,d)in postings(k,id,p){if d.get(..7).is_some_and(|m|m<=month){let b=balances.entry(a).or_default();*b=b.checked_add(n).ok_or_else(bad)?;}}
 if k=="account"{continue}let date=p["entryDate"].as_str().ok_or_else(bad)?;let void=if k=="finance"{p["book"]["voided"]==true}else{p["voided"]==true};
 if !void&&k=="installment"{for(d,n)in super::cards::schedule(p)?{if d.starts_with(month){expense=expense.checked_add(n).ok_or_else(bad)?;let c=categories.entry(p["category"].as_str().ok_or_else(bad)?.into()).or_default();*c=c.checked_add(n).ok_or_else(bad)?;count+=1;}}}
 if !void&&k!="installment"&&date.starts_with(month){let n=p["amountCents"].as_i64().ok_or_else(bad)?;let target=if k=="transfer"{&mut transfer}else if p["direction"]=="income"{&mut income}else{&mut expense};*target=target.checked_add(n).ok_or_else(bad)?;if k=="finance"&&p["direction"]=="expense"{let c=categories.entry(p["category"].as_str().ok_or_else(bad)?.into()).or_default();*c=c.checked_add(n).ok_or_else(bad)?;}count+=1;}
 let matched_account=account.is_empty()||refs(k,p).iter().any(|a|a==account)||(account=="unassigned"&&k=="finance"&&p["book"]["accountId"].is_null());
 let in_month=date.starts_with(month)||(k=="installment"&&super::cards::schedule(p)?.iter().any(|(d,_)|d.starts_with(month)));
 if in_month&&matched_account&&(!void||show_void)&&fold(&format!("{} {}",p["title"].as_str().unwrap_or(""),p["category"].as_str().unwrap_or(""))).contains(&fold(query)){rows.push(json!({"id":id,"kind":k,"payload":p,"digest":inbox::digest(p)?}));}
 }
 if balances.values().map(|n|i128::from(*n)).sum::<i128>()!=0{return Err(bad())}
 rows.sort_by(|a,b|b["payload"]["entryDate"].as_str().cmp(&a["payload"]["entryDate"].as_str()).then(a["id"].as_str().cmp(&b["id"].as_str())));let total=rows.len();let items=rows.into_iter().skip(offset as usize).take(50).collect::<Vec<_>>();
 let accounts=all.iter().filter(|(k,_,_)|k=="account").map(|(_,id,p)|Ok(json!({"id":id,"kind":"account","payload":p,"digest":inbox::digest(p)?,"balanceCents":balances.get(id).copied().unwrap_or(0)}))).collect::<Result<Vec<_>,TaskError>>()?;
 let missing=balances.keys().filter(|a|!a.starts_with("system:")&&a.as_str()!="unassigned"&&!all.iter().any(|(k,id,_)|k=="account"&&id==*a)).count();
 if balances.values().any(|n|n.unsigned_abs()>9007199254740991)||[income,expense,transfer].iter().any(|n|n.unsigned_abs()>9007199254740991){return Err(bad())}
 let result=json!({"items":items,"accounts":accounts,"total":total,"hasMore":total>offset as usize+50,"incomeCents":income,"expenseCents":expense,"transferCents":transfer,"movementCount":count,"unassignedCents":balances.get("unassigned").copied().unwrap_or(0),"missingAccounts":missing,"expenseCategories":categories,"balanced":true});tx.commit()?;Ok(result)
}

#[cfg(test)]
mod tests{
 use super::*;
 struct Temp(std::path::PathBuf);impl Temp{fn new()->Self{let p=std::env::temp_dir().join(format!("metis-money-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));std::fs::create_dir(&p).unwrap();Self(p)}fn db(&self)->std::path::PathBuf{self.0.join("data.sqlite3")}}impl Drop for Temp{fn drop(&mut self){let _=std::fs::remove_dir_all(&self.0);}}
 fn owner()->TaskOwner{TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()}}
 fn account(title:&str,n:i64)->Value{json!({"title":title,"kind":"bank","currency":"TRY","openingCents":n,"openingDate":"2026-01-01","archived":false})}
 #[test]fn balanced_transfer_legacy_correction_and_backup(){
  let temp=Temp::new();let path=temp.db();let o=owner();let a="a".repeat(32);let b="b".repeat(32);let transfer="c".repeat(32);let entry="d".repeat(32);
  save(&path,&o,"account",&a,"",&account("Bank",10000)).unwrap();save(&path,&o,"account",&b,"",&account("Cash",0)).unwrap();
  super::super::finance::create(&path,&o,&entry,"expense","Old record","Food",1000,"2026-01-02").unwrap();
  let before=page(&path,&o,"2026-01","","",0,false).unwrap();assert_eq!(before["unassignedCents"],-1000);assert_eq!(before["expenseCents"],1000);
  let p=json!({"title":"Cash withdrawal","fromAccountId":a,"toAccountId":b,"amountCents":4000,"entryDate":"2026-01-02","currency":"TRY","memo":"","voided":false,"reason":""});
  let r=save(&path,&o,"transfer",&transfer,"",&p).unwrap();save(&path,&o,"transfer",&transfer,"",&p).unwrap();
  let overview=page(&path,&o,"2026-01","","",0,false).unwrap();assert_eq!(overview["expenseCents"],1000);assert_eq!(overview["incomeCents"],0);assert_eq!(overview["transferCents"],4000);assert_eq!(overview["accounts"][0]["balanceCents"],6000);assert_eq!(overview["accounts"][1]["balanceCents"],4000);
  let mut invalid=p.clone();invalid["toAccountId"]=json!(a);assert!(save(&path,&o,"transfer",&transfer,r["digest"].as_str().unwrap(),&invalid).is_err());
  let old=get(&path,&o,"finance",&entry).unwrap();let mut next=old["payload"].clone();next["book"]["accountId"]=json!(b);next["book"]["reason"]=json!("Assigned old cash expense");let updated=save(&path,&o,"finance",&entry,old["digest"].as_str().unwrap(),&next).unwrap();
  assert!(save(&path,&o,"finance",&entry,"stale",&old["payload"]).is_err());next["book"]["voided"]=json!(true);next["book"]["reason"]=json!("Duplicate receipt");save(&path,&o,"finance",&entry,updated["digest"].as_str().unwrap(),&next).unwrap();
  assert!(super::super::finance::totals(&path,&o,"2026-01").unwrap().is_empty());let report=page(&path,&o,"2026-01","","",0,false).unwrap();assert_eq!(report["expenseCents"],0);assert_eq!(report["unassignedCents"],0);assert_eq!(get(&path,&o,"finance",&entry).unwrap()["history"].as_array().unwrap().len(),2);
  let(db,_)=connect(&path).unwrap();let snapshot=super::super::backup::collect(&db,&o).unwrap();let tx=Transaction::begin(&db).unwrap();super::super::backup::install(&db,&o,&snapshot).unwrap();tx.commit().unwrap();assert_eq!(page(&path,&o,"2026-01","","",0,false).unwrap(),report);
 }
 #[test]fn ownership_frozen_delivery_and_received_records(){
  let temp=Temp::new();let path=temp.db();let o=owner();let a="e".repeat(32);let entry="f".repeat(32);let p=account("Own bank",0);save(&path,&o,"account",&a,"",&p).unwrap();
  let expense=json!({"title":"Food","direction":"expense","category":"Food","amountCents":100,"entryDate":"2026-01-02","currency":"TRY","book":{"accountId":a,"memo":"","voided":false,"reason":""}});let r=save(&path,&o,"finance",&entry,"",&expense).unwrap();
  assert!(super::super::outbound::prepare(&path,&o,"finance",&entry,r["digest"].as_str().unwrap(),"","").is_err());
  let op=super::super::outbound::prepare(&path,&o,"account",&a,&inbox::digest(&p).unwrap(),"","").unwrap();super::super::outbound::acknowledge(&path,&o,"account",&a,&op.operation_id,1).unwrap();
  let op=super::super::outbound::prepare(&path,&o,"finance",&entry,r["digest"].as_str().unwrap(),"","").unwrap();let mut next=expense.clone();next["amountCents"]=json!(200);next["book"]["reason"]=json!("Correct amount");save(&path,&o,"finance",&entry,r["digest"].as_str().unwrap(),&next).unwrap();super::super::outbound::acknowledge(&path,&o,"finance",&entry,&op.operation_id,1).unwrap();assert!(super::super::outbound::list(&path,&o,0).unwrap().iter().any(|v|v.entity=="finance"&&v.dirty));
  let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};assert!(save(&path,&other,"finance",&entry,"",&expense).is_err());
  let second=Temp::new();let(db,_)=connect(&second.db()).unwrap();let tx=Transaction::begin(&db).unwrap();inbox::write_local(&db,&o,"account",&a,&p,false,false).unwrap();inbox::write_local(&db,&o,"finance",&entry,&next,false,false).unwrap();tx.commit().unwrap();assert_eq!(page(&second.db(),&o,"2026-01","","",0,false).unwrap()["accounts"][0]["balanceCents"],-200);
 }
}
