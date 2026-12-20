import {dateLocale,ui} from '../ui/language';
import {ArrowUpRight} from 'lucide-react';
import type {WorkspaceSummary} from '../workspace/summary';
import './overview.css';

type ChartProps={summary:WorkspaceSummary;open:()=>void};
const days=[ui("Pzt","Mon"),ui("Sal","Tue"),ui("Çar","Wed"),ui("Per","Thu"),ui("Cum","Fri"),ui("Cmt","Sat"),ui("Paz","Sun")];
function ChartHeading({title,open}:{title:string;open:()=>void}){
  return <button className="chart-heading" onClick={open}>{title}<ArrowUpRight size={15}/></button>;
}

export function TaskCompletion({summary:{total,completed},open}:ChartProps){
  const percent=total?Math.round(100*completed/total):0;
  return <section className="progress-chart">
    <ChartHeading title={ui("Görev durumu","Task status")} open={open}/>
    <div className="completion-chart">
      <div className="completion-ring" role="img" aria-label={total?ui("Tamamlanma %","Completion %")+percent:ui("Henüz görev yok","No tasks yet")}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle className="ring-track" cx="60" cy="60" r="53"/>
          {completed>0&&<circle className="ring-done" cx="60" cy="60" r="53" pathLength={100}
            strokeDasharray={100*completed/total+' 100'} transform="rotate(-90 60 60)"/>}
        </svg>
        <strong>{total?'%'+percent:'—'}</strong>
      </div>
      <dl className="chart-key">
        <div><dt>{ui("Tamamlanan","Completed")}</dt><dd>{completed}</dd></div>
        <div><dt>{ui("Kalan","Remaining")}</dt><dd>{total-completed}</dd></div>
      </dl>
    </div>
  </section>;
}

export function WeekProgress({summary,open,today}:ChartProps&{today:string}){
  const {weekDays,weekTotal,weekCompleted}=summary;
  const date=new Date(today+'T12:00:00');
  const weekday=(date.getDay()+6)%7;
  const max=Math.max(1,...(weekDays??[]).map(pair=>pair[0]));
  const range=(offset:number)=>{
    const d=new Date(date);d.setDate(d.getDate()+offset-weekday);
    return d.toLocaleDateString(dateLocale,{day:'numeric',month:'short'});
  };
  return <section className="progress-chart">
    <div className="week-heading"><ChartHeading title={ui("Bu hafta","This week")} open={open}/><small>{range(0)} – {range(6)}</small></div>
    <div className="week-plot" role="group" aria-label={ui("Son tarihe göre haftalık görevler","Weekly tasks by due date")}>
      {days.map((label,i)=>{
        const [count,done]=weekDays?.[i]??[0,0];
        const info=range(i)+' · '+done+' tamamlanan, '+(count-done)+' kalan';
        return <div className="week-day" key={label} tabIndex={0} role="img" aria-label={info} aria-current={i===weekday?'date':undefined}>
          <div className="week-bar"><div style={{height:count/max*100+'%'}}>
            <i style={{height:(count?done/count*100:0)+'%'}}/>
          </div></div>
          <span>{label}</span><small aria-hidden="true">{info}</small>
        </div>;
      })}
    </div>
    <div className="week-caption">{weekTotal?weekCompleted+' / '+weekTotal+ui(" görev tamamlandı"," tasks completed"):ui("Planlanmış görev yok","No scheduled tasks")}</div>
  </section>;
}
