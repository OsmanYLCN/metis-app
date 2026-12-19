use super::{connect,inbox,planning,sqlite::{Connection,Transaction},tasks::{TaskOwner,TaskError}};
use serde_json::{Value,json};

fn bad()->TaskError{TaskError::InvalidInput}
fn text(value:&Value,limit:usize)->bool{
    value.as_str().is_some_and(|s|s.chars().count()<=limit&&!s.contains('\0'))
}
fn date(v:&Value)->bool{v.as_str().is_some_and(inbox::valid_day)}
fn numbers(v:&Value,positive:bool)->bool{
    v.as_object().is_some_and(|map|map.len()<=20000&&map.iter().all(|(key,n)|
        inbox::valid_day(key)&&n.as_f64().is_some_and(|x|x.abs()<=1e9&&(!positive||x>0.0))))
}
fn valid(id:&str,p:&Value)->bool{
    if !p.is_object()||p.to_string().len()>1_000_000{return false}
    match p["kind"].as_str(){
        Some("metric")=> planning::id(id)&&text(&p["title"],100)&&p["title"].as_str().is_some_and(|s|!s.trim().is_empty())
            &&text(&p["unit"],30)&&matches!(p["period"].as_str(),Some("day"|"week"))
            &&p["source"].as_str().is_some_and(|s|s.is_empty()||planning::id(s))
            &&p["archived"].is_boolean()&&numbers(&p["values"],false)&&numbers(&p["targets"],true)
            &&p["targets"].as_object().is_some_and(|m|!m.is_empty()),
        Some("steps")=> id.strip_prefix("steps:").is_some_and(planning::id)
            &&p["items"].as_array().is_some_and(|rows|{
                let mut keys=std::collections::HashSet::new();
                rows.len()<=200&&rows.iter().all(|r|r["id"].as_str().is_some_and(|s|planning::id(s)&&keys.insert(s))
                    &&text(&r["title"],200)&&r["title"].as_str().is_some_and(|s|!s.trim().is_empty())
                    &&(r["due"]==""||date(&r["due"]))&&(r["done"]==""||date(&r["done"])))
            }),
        Some("review")=>id.split_once(':').is_some_and(|(period,key)|matches!(period,"day"|"week")&&inbox::valid_day(key))
            &&p["rating"].as_u64().is_some_and(|v|v<=5)
            &&["wins","challenge","next"].iter().all(|k|text(&p[*k],4000)),
        Some("layout")=> id=="layout"&&p["sections"].as_array().is_some_and(|rows|{
            let mut seen=std::collections::HashSet::new();
            !rows.is_empty()&&rows.iter().all(|v|v.as_str().is_some_and(|s|
                matches!(s,"tasks"|"notes"|"focus"|"events"|"habits"|"routines"|"steps"|"reviews")&&seen.insert(s)))
        }),
        _=>false
    }
}
pub(super) fn read(db:&Connection,o:&TaskOwner)->Result<Vec<Value>,TaskError>{
    let mut rows=Vec::new();
    for row in db.query("SELECT id,payload FROM tracking_records WHERE project_ref=?1 AND user_id=?2 ORDER BY id",&[&o.project_ref,&o.user_id])?{
        let p:Value=serde_json::from_str(&row[1]).map_err(|_|bad())?;
        if !valid(&row[0],&p){return Err(bad())}
        rows.push(json!({"id":row[0],"digest":inbox::digest(&p)?,"payload":p}));
    }
    Ok(rows)
}

// Day keys stay in the source module's calendar. Creation timestamps use local time.
fn activity(db:&Connection,o:&TaskOwner,year:i32)->Result<Value,TaskError>{
    if !(1900..=9998).contains(&year){return Err(bad())}
    let start=format!("{}-01-01",year-1);
    let end=format!("{}-12-31",year);
    let params=[o.project_ref.as_str(),o.user_id.as_str(),&start,&end];
    let facts=db.query("
        WITH facts(day,area,amount) AS (
          SELECT date(created_at,'localtime'),'tasks',1 FROM tasks WHERE project_ref=?1 AND user_id=?2
          UNION ALL SELECT date(created_at,'localtime'),'notes',1 FROM active_workspace_entries
            WHERE project_ref=?1 AND user_id=?2 AND kind='note'
          UNION ALL SELECT event_date,'events',1 FROM calendar_events WHERE project_ref=?1 AND user_id=?2
          UNION ALL SELECT json_extract(payload,'$.day'),'focus',json_extract(payload,'$.seconds')
            FROM time_entries WHERE project_ref=?1 AND user_id=?2
        ) SELECT day,area,sum(amount) FROM facts WHERE day BETWEEN ?3 AND ?4 GROUP BY day,area",&params)?;
    let practices=db.query("SELECT id,json_extract(payload,'$.title'),json_extract(payload,'$.mode'),json_extract(payload,'$.unit')
        FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind='practice'
        AND json_extract(payload,'$.mode') IN ('habit','routine') ORDER BY id",&params[..2])?;
    let logs=db.query("SELECT source_id,day,sum(json_extract(payload,'$.value')),max(json_extract(payload,'$.target'))
        FROM cadence_records WHERE project_ref=?1 AND user_id=?2 AND kind='checkin'
        AND day BETWEEN ?3 AND ?4 GROUP BY source_id,day",&params)?;
    Ok(json!({"facts":facts,"practices":practices,"logs":logs}))
}

fn apply(db:&Connection,o:&TaskOwner,id:&str,digest:&str,p:Option<Value>,year:Option<i32>)->Result<Value,TaskError>{
    o.validate()?;
    let tx=Transaction::begin(db)?;
    if !id.is_empty(){
        let rows=db.query("SELECT payload FROM tracking_records WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?;
        let prior=rows.first().map(|r|serde_json::from_str::<Value>(&r[0])).transpose().map_err(|_|bad())?;
        if prior.as_ref().map(inbox::digest).transpose()?.unwrap_or_default()!=digest{return Err(TaskError::Conflict)}
        if let Some(next)=p{
            if !valid(id,&next){return Err(bad())}
            if let Some(goal)=id.strip_prefix("steps:"){
                if db.query("SELECT id FROM goals WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,goal])?.is_empty(){return Err(TaskError::NotFound)}
            }
            db.query("INSERT INTO tracking_records VALUES(?1,?2,?3,?4) ON CONFLICT(project_ref,user_id,id) DO UPDATE SET payload=excluded.payload",
                &[&o.project_ref,&o.user_id,id,&next.to_string()])?;
        }else{
            db.query("DELETE FROM tracking_records WHERE project_ref=?1 AND user_id=?2 AND id=?3",&[&o.project_ref,&o.user_id,id])?;
        }
    }
    let result=json!({"rows":read(db,o)?,"activity":year.map(|y|activity(db,o,y)).transpose()?});
    tx.commit()?;
    Ok(result)
}
#[tauri::command]
pub async fn tracking_data(app:tauri::AppHandle,owner:TaskOwner,id:String,digest:String,payload:Option<Value>,year:Option<i32>)->Result<Value,TaskError>{
    let path=crate::data_path(&app)?;
    tauri::async_runtime::spawn_blocking(move||apply(&connect(&path)?.0,&owner,&id,&digest,payload,year)).await.map_err(|_|bad())?
}

#[test]
fn tracking_scope_and_backup(){
    let path=std::env::temp_dir().join(format!("metis-f2-{}-{}.db",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    let o=TaskOwner{project_ref:"test-project".into(),user_id:"11111111-1111-4111-8111-111111111111".into()};
    let other=TaskOwner{project_ref:o.project_ref.clone(),user_id:"22222222-2222-4222-8222-222222222222".into()};
    let id="11111111111111111111111111111111";
    let (db,_)=connect(&path).unwrap();
    let p=json!({"kind":"metric","title":"Test","unit":"km","source":"","period":"week","targets":{"2026-01-05":5},"values":{"2026-01-06":2.5},"archived":false});
    let result=apply(&db,&o,id,"",Some(p.clone()),Some(2026)).unwrap();
    assert_eq!(result["rows"][0]["payload"],p);
    assert!(apply(&db,&o,id,"",Some(p),None).is_err());
    assert!(read(&db,&other).unwrap().is_empty());
    let snapshot=super::backup::collect(&db,&o).unwrap();
    let tx=Transaction::begin(&db).unwrap();
    super::backup::install(&db,&o,&snapshot).unwrap();
    tx.commit().unwrap();
    assert_eq!(result["rows"][0],read(&db,&o).unwrap()[0]);
    drop(db);
    let _=std::fs::remove_file(path);
}
