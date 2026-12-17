use super::{connect, inbox, money, planning, sqlite::{Connection,Transaction}, tasks::{TaskError,TaskOwner}};
use serde::Deserialize;
use serde_json::{json,Value};
use std::{collections::{HashMap,HashSet},path::Path};

#[derive(Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
struct Plan {
    start: String, opening: Option<i64>, payday: u8, card_day: u8, #[serde(rename="autoCard")] _auto_card: bool,
    salaries: HashMap<String,u64>, debts: Vec<Debt>, rules: Vec<Rule>,
    #[serde(default)]
    tracks: Vec<Track>,
    #[serde(default)]
    limits: HashMap<String,u64>,
    #[serde(default)]
    assets: Vec<Asset>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Asset {
    id:String, title:String, date:String, cost:u64, value:u64,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Track {
    id:String, kind:String, title:String, person:String, currency:String,
    start:String, due:String, amount:u64, entries:Vec<Movement>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Movement {
    date:String, amount:i64,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Fx {
    currency:String, units:u64, rate:u64,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Debt {
    id:String,title:String,kind:String,opening:u64,limit:Option<u64>,rate:u32,
    #[serde(rename="startDate")]
    start_date:Option<String>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Rule {
    id:String,title:String,kind:String,date:String,amount:u64,count:u16,target:String,memo:String,skip:Vec<String>, fx:Option<Fx>,
}
const LIMIT:u64=999_999_999_999;
fn bad()->TaskError{TaskError::InvalidInput}
fn month(s:&str)->bool{s.len()==7 && inbox::valid_day(&format!("{s}-01"))}
fn name(s:&str)->bool{!s.trim().is_empty()&&s.chars().count()<=150&&!s.chars().any(char::is_control)}

fn foreign(code:&str)->bool{matches!(code,"USD"|"EUR"|"GBP"|"CHF"|"CAD"|"AUD")}
fn validate(value:&Value)->Result<(),TaskError>{
    let p:Plan=serde_json::from_value(value.clone()).map_err(|_|bad())?;
    if !(1..=31).contains(&p.payday)||!(1..=31).contains(&p.card_day)||!month(&p.start)
        ||p.opening.is_some_and(|n|n.unsigned_abs()>LIMIT)||p.debts.len()>100||p.rules.len()>5000
        ||p.salaries.len()>1200||p.salaries.iter().any(|(m,n)|!month(m)||*n>LIMIT){return Err(bad())}
    let mut ids=HashSet::new();
    if p.limits.len()>1200||p.limits.iter().any(|(m,n)|!month(m)||*n==0||*n>LIMIT)
        ||p.assets.len()>2000{return Err(bad())}
    let mut marks=HashSet::new();
    for a in &p.assets {
        if !planning::id(&a.id)||!ids.insert(&a.id)||!name(&a.title)||a.cost>LIMIT||a.value>LIMIT
            ||!inbox::valid_day(&a.date)||a.date.as_str()<"1900-01-01"||a.date.as_str()>"9996-12-31"
            ||!marks.insert((a.title.trim().to_lowercase(),&a.date)){return Err(bad())}
    }
    for d in &p.debts {
        if !planning::id(&d.id)||!ids.insert(&d.id)||!name(&d.title)||d.opening>LIMIT
            ||d.start_date.as_deref().is_some_and(|s|!inbox::valid_day(s)||s<"1900-01-01"||s>"9996-12-31")
            ||d.limit.is_some_and(|n|n>LIMIT)||d.rate>10000
            ||!matches!(d.kind.as_str(),"card"|"loan"|"overdraft"|"tax"|"other"){return Err(bad())}
    }
    if p.tracks.len()>500{return Err(bad())}
    for t in &p.tracks {
        if !planning::id(&t.id)||!ids.insert(&t.id)||!name(&t.title)
            ||!matches!(t.kind.as_str(),"owe"|"claim"|"saving")
            ||if t.kind=="saving"{!t.person.is_empty()}else{!name(&t.person)}
            ||(t.currency!="TRY"&&!foreign(&t.currency))||t.amount==0||t.amount>LIMIT
            ||!inbox::valid_day(&t.start)||!inbox::valid_day(&t.due)||t.start>t.due
            ||t.start.as_str()<"1900-01-01"||t.due.as_str()>"9996-12-31"||t.entries.len()>2000{return Err(bad())}
        let mut balance=0i64;
        let mut previous=&t.start;
        for e in &t.entries {
            if &e.date<previous||!inbox::valid_day(&e.date)||e.date.as_str()>"9996-12-31"
                ||e.amount==0||e.amount.unsigned_abs()>LIMIT||(e.amount<0&&t.kind!="saving"){return Err(bad())}
            previous=&e.date;
            balance+=e.amount;
            if balance<0||balance>t.amount as i64{return Err(bad())}
        }
    }
    for r in &p.rules {
        if let Some(f)=&r.fx {
            if !foreign(&f.currency)||f.units==0||f.units>LIMIT||f.rate==0||f.rate>1_000_000_000
                ||(f.units as u128*f.rate as u128+5000)/10000!=r.amount as u128{return Err(bad())}
        }
        if !planning::id(&r.id)||!ids.insert(&r.id)||!name(&r.title)||r.memo.chars().count()>500
            ||!inbox::valid_day(&r.date)||r.amount==0||r.amount>LIMIT||r.count>600
            ||r.skip.len()>600||r.skip.iter().any(|m|!month(m))
            ||!matches!(r.kind.as_str(),"income"|"fixed"|"subscription"|"utility"|"daily"|"payment"){return Err(bad())}
        if r.target.is_empty() {
            if r.kind=="payment"{return Err(bad())}
        } else if r.kind=="income"||!(r.target.strip_prefix("card:").is_some_and(planning::id)
            ||p.debts.iter().any(|d|d.id==r.target&&(r.kind=="payment"||d.kind=="card"))){return Err(bad())}
    }
    Ok(())
}

pub(super) fn read(db:&Connection,o:&TaskOwner)->Result<Value,TaskError>{
    let rows=db.query("SELECT payload FROM finance_plans WHERE project_ref=?1 AND user_id=?2",&[&o.project_ref,&o.user_id])?;
    let Some(row)=rows.first() else{return Ok(Value::Null)};
    let value=serde_json::from_str(&row[0]).map_err(|_|bad())?;
    validate(&value)?;
    Ok(value)
}

pub fn run(path:&Path,o:&TaskOwner,plan:Option<Value>,expected:Option<&str>)->Result<Value,TaskError>{
    o.validate()?;
    let (db,_)=connect(path)?;
    let tx=Transaction::begin(&db)?;
    let current=read(&db,o)?;
    let plan=if let Some(next)=plan{
        if expected!=Some(inbox::digest(&current)?.as_str()){return Err(TaskError::Conflict)}
        validate(&next)?;
        db.query("INSERT INTO finance_plans VALUES(?1,?2,?3) ON CONFLICT(project_ref,user_id) DO UPDATE SET payload=excluded.payload",
            &[&o.project_ref,&o.user_id,&next.to_string()])?;
        next
    }else{current};
    // One consistent snapshot, independent of the transaction list's page and search filters.
    let mut ledger=vec![];
    for (kind,id,p) in money::all(&db,o)? {
        if p["voided"]==true||p["book"]["voided"]==true{continue}
        let schedule=if kind=="installment"{super::cards::schedule(&p)?}else{vec![]};
        ledger.push(json!({"kind":kind,"id":id,"payload":p,"schedule":schedule}));
    }
    let digest=inbox::digest(&plan)?;
    tx.commit()?;
    Ok(json!({"plan":plan,"digest":digest,"ledger":ledger}))
}

#[test]
fn plan_scope_conflict_and_backup(){
    let dir=std::env::temp_dir().join(format!("metis-plan-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    std::fs::create_dir(&dir).unwrap();
    let path=dir.join("data.sqlite3");
    let owner=TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()};
    let other=TaskOwner{project_ref:owner.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};
    let initial=run(&path,&owner,None,None).unwrap();
    let p=json!({"start":"2026-01","opening":null,"payday":15,"cardDay":20,"autoCard":true,"debts":[],"rules":[],"salaries":{"2026-01":100}});
    let expected=initial["digest"].as_str();
    let mut backdated=p.clone();
    backdated["debts"]=json!([{"id":"11111111111111111111111111111111","title":"Test","kind":"loan","opening":100,"limit":null,"rate":0,"startDate":"2025-11-13"}]);
    assert!(validate(&backdated).is_ok());
    backdated["debts"][0]["startDate"]=json!("2025-11-31");
    assert!(validate(&backdated).is_err());
    backdated["debts"][0].as_object_mut().unwrap().remove("startDate");
    assert!(validate(&backdated).is_ok());
    let mut p=p;
    p["tracks"]=json!([{"id":"11111111111111111111111111111111","title":"Test","kind":"claim","person":"Test","start":"2026-01-01","due":"2026-01-02","currency":"EUR","amount":100,"entries":[{"date":"2026-01-01","amount":50}]}]);
    p["limits"]=json!({"2026-01":2500});
    p["assets"]=json!([{"id":"22222222222222222222222222222222","title":"Test","date":"2026-01-01","cost":10,"value":12}]);
    let mut invalid=p.clone();
    invalid["tracks"][0]["entries"][0]["amount"]=json!(101);
    assert!(validate(&invalid).is_err());
    run(&path,&owner,Some(p.clone()),expected).unwrap();
    assert!(run(&path,&owner,Some(p.clone()),expected).is_err());
    assert!(run(&path,&other,None,None).unwrap()["plan"].is_null());
    let(db,_)=connect(&path).unwrap();
    let snapshot=super::backup::collect(&db,&owner).unwrap();
    let tx=Transaction::begin(&db).unwrap();
    super::backup::install(&db,&owner,&snapshot).unwrap();
    assert_eq!(read(&db,&owner).unwrap(),p);
    tx.commit().unwrap();drop(db);
    std::fs::remove_file(path).unwrap();let _=std::fs::remove_dir(dir);
}
