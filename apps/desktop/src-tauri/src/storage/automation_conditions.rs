use super::*;
use jiff::{civil::Date,Span};

pub(super) struct Candidate {
    pub event:String,
    pub source:String,
    pub name:String,
    pub date:String,
    pub detail:String,
}
impl Candidate {
    fn new(event:String, source:&str, name:&str, date:&str)->Self{
        Self{event,source:source.into(),name:name.into(),date:date.into(),detail:String::new()}
    }
    pub fn render(&self,template:&str,day:&str,max:usize)->String{
        // Only expand tokens in the template, never tokens inside a record's title.
        let mut out=String::new();
        for part in template.split_inclusive('}') {
            match part.rsplit_once('{') {
                Some((prefix,token @ ("date}"|"source}"|"due}"|"plan}")))=>{
                    out.push_str(prefix);
                    out.push_str(match token{"date}"=>day,"source}"=>&self.name,"due}"=>&self.date,_=>&self.detail});
                },
                _=>out.push_str(part)
            }
            if out.len()>max*4 {break}
        }
        let text=out.chars().take(max).collect::<String>();
        if max==200{text.trim().to_owned()}else{text}
    }
}
fn plus(day:Date,n:i64)->Result<Date,TaskError>{
    day.checked_add(Span::new().days(n)).map_err(|_|bad())
}

// Materialize only the deadline, never a bill's amount, account, title or category.
fn bill_dates(plan:&Value,today:Date,until:Date)->Result<Vec<String>,TaskError>{
    scheduled_dates(plan,today,until,&["utility"])
}
pub(crate) fn scheduled_dates(plan:&Value,today:Date,until:Date,kinds:&[&str])->Result<Vec<String>,TaskError>{
    let mut result=std::collections::BTreeSet::new();
    let Some(rules)=plan["rules"].as_array() else{return Ok(vec![])};
    for item in rules.iter().filter(|r|kinds.contains(&r["kind"].as_str().unwrap_or(""))){
        let start:Date=item["date"].as_str().ok_or_else(bad)?.parse().map_err(|_|bad())?;
        let count=item["count"].as_i64().ok_or_else(bad)?;
        let mut month=today.first_of_month();
        while month<=until{
            let index=(i64::from(month.year())-i64::from(start.year()))*12+i64::from(month.month())-i64::from(start.month());
            let date=Date::new(month.year(),month.month(),start.day().min(month.last_of_month().day())).map_err(|_|bad())?;
            let skipped=item["skip"].as_array().is_some_and(|months|months.iter().any(|m|m==&month.to_string()[..7]));
            if index>=0&&(count==0||index<count)&&!skipped&&date>=today&&date<=until{
                result.insert(date.to_string());
            }
            if month.last_of_month()>=until{break}
            month=plus(month.last_of_month(),1)?;
        }
    }
    Ok(result.into_iter().collect())
}

pub(super) fn evaluate(db:&Connection,o:&TaskOwner,id:&str,r:&Rule,today:Date)->Result<Vec<Candidate>,TaskError>{
    let day=today.to_string();
    let project=r.project_id.as_deref().unwrap_or("");
    let threshold=i64::from(r.threshold.unwrap_or(0));
    let mut out=vec![];
    match r.trigger.as_str(){
        "daily"=>out.push(Candidate::new(format!("day:{day}"),"","",&day)),
        "weekly"=>{
            let monday=plus(today,1-i64::from(today.weekday().to_monday_one_offset()))?;
            let end=plus(monday,6)?.to_string();
            let mut c=Candidate::new(format!("week:{monday}"),"","Haftalık plan",&end);
            if r.body.contains("{plan}"){
                let rows=db.query("SELECT a.due_date,t.title FROM active_tasks t
                    JOIN task_attributes a ON a.project_ref=t.project_ref AND a.user_id=t.user_id AND a.task_id=t.id
                    WHERE t.project_ref=?1 AND t.user_id=?2 AND t.completed=0 AND a.due_date BETWEEN ?3 AND ?4
                    AND (?5='' OR a.project_id=?5) ORDER BY a.due_date,a.priority DESC,t.id LIMIT 21",
                    &[&o.project_ref,&o.user_id,&monday.to_string(),&end,project])?;
                c.detail=rows.iter().take(20).map(|row|format!("- {} · {}",row[0],row[1].chars().take(110).collect::<String>())).collect::<Vec<_>>().join("\n");
                if rows.is_empty(){c.detail="Bu haftaya tarihli açık görev yok.".into()}
                if rows.len()>20{c.detail.push_str("\nİlk 20 görev gösteriliyor.")}
            }
            out.push(c);
        }
        "taskDue"=>{
            let rows=db.query("SELECT t.id,t.title,a.due_date FROM active_tasks t JOIN task_attributes a
                ON a.task_id=t.id AND a.project_ref=t.project_ref AND a.user_id=t.user_id
                WHERE t.project_ref=?1 AND t.user_id=?2 AND t.completed=0 AND a.due_date<=?3 AND (?4='' OR a.project_id=?4)
                AND NOT EXISTS(SELECT 1 FROM automation_runs x WHERE x.project_ref=?1 AND x.user_id=?2 AND x.rule_id=?5
                  AND x.event_key='task:'||t.id||':'||a.due_date AND x.status IN('done','existing'))
                ORDER BY a.due_date,t.id LIMIT 50",&[&o.project_ref,&o.user_id,&day,project,id])?;
            for t in rows{out.push(Candidate::new(format!("task:{}:{}",t[0],t[2]),&t[0],&t[1],&t[2]))}
        }
        "goalDue"=>{
            let until=plus(today,threshold)?.to_string();
            let rows=db.query("SELECT id,title,target_date,progress FROM goals g WHERE project_ref=?1 AND user_id=?2
                AND state='active' AND target_date BETWEEN ?3 AND ?4
                AND NOT EXISTS(SELECT 1 FROM automation_runs x WHERE x.project_ref=?1 AND x.user_id=?2 AND x.rule_id=?5
                  AND x.event_key='goal:'||g.id||':'||g.target_date AND x.status IN('done','existing'))
                ORDER BY target_date,id",&[&o.project_ref,&o.user_id,&day,&until,id])?;
            for g in rows{
                if planning::progress(db,o,&g[0],g[3].parse().map_err(|_|bad())?)?.percent>=100{continue}
                out.push(Candidate::new(format!("goal:{}:{}",g[0],g[2]),&g[0],&g[1],&g[2]));
                if out.len()==50{break}
            }
        }
        "projectProgress"=>{
            let rows=db.query("SELECT w.title FROM active_workspace_entries w
                JOIN task_attributes a ON a.project_ref=w.project_ref AND a.user_id=w.user_id AND a.project_id=w.id
                JOIN active_tasks t ON t.project_ref=a.project_ref AND t.user_id=a.user_id AND t.id=a.task_id
                WHERE w.project_ref=?1 AND w.user_id=?2 AND w.kind='project' AND w.id=?3 AND w.state='active'
                GROUP BY w.id HAVING 100*SUM(t.completed)>=CAST(?4 AS INTEGER)*COUNT(*)",
                &[&o.project_ref,&o.user_id,project,&threshold.to_string()])?;
            if let Some(row)=rows.first(){
                out.push(Candidate::new(format!("project:{project}:{threshold}"),project,&row[0],""))
            }
        }
        "budget"=>{
            let month=&day[..7];
            let hit=db.query("SELECT 1 FROM finance_budgets b WHERE b.project_ref=?1 AND b.user_id=?2 AND b.month=?3
                AND 100*COALESCE((SELECT SUM(e.amount_cents) FROM finance_reporting_entries e
                WHERE e.project_ref=b.project_ref AND e.user_id=b.user_id AND e.category=b.category
                AND e.kind='expense' AND substr(e.entry_date,1,7)=b.month),0)>=CAST(?4 AS INTEGER)*b.limit_cents LIMIT 1",
                &[&o.project_ref,&o.user_id,month,&threshold.to_string()])?;
            if !hit.is_empty(){out.push(Candidate::new(format!("budget:{month}"),"","Aylık bütçe",""))}
        }
        "billDue"=>{
            let plan=super::super::finance_plan::read(db,o)?;
            for date in bill_dates(&plan,today,plus(today,threshold)?)?{
                out.push(Candidate::new(format!("bill:{date}"),"","Fatura",&date))
            }
        }
        _=>return Err(bad())
    }
    Ok(out)
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn monthly_bill_clamps_and_skips(){
        let plan=json!({"rules":[{"kind":"utility","date":"2024-01-31","count":4,"skip":["2024-03"]}]});
        assert_eq!(bill_dates(&plan,"2024-02-01".parse().unwrap(),"2024-05-31".parse().unwrap()).unwrap(),vec!["2024-02-29","2024-04-30"]);
    }
}
