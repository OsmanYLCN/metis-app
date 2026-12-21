import {dateLocale,ui} from '../ui/language';
import {ArrowUpRight,File,FileText,Folder,Pin} from 'lucide-react';
import type {CalendarEvent} from '../calendar/client';
import type {GoalSummary} from '../goals/client';
import type {Entry} from '../workspace/client';
import {dayKey,type WorkspaceSummary} from '../workspace/summary';
import {size,type FilePage} from '../files/client';

type Navigation={navigate:(route:string)=>void};
const shortDate=(date:Date)=>date.toLocaleDateString(dateLocale,{day:'numeric',month:'short'});
export function offsetDay(today:string,offset:number){
  const date=new Date(today+'T12:00:00');
  date.setDate(date.getDate()+offset);
  return date;
}

function Heading({title,open,caption}:{title:string;open:()=>void;caption?:string}){
  return <div className="preview-heading">
    <button className="chart-heading" onClick={open}>{title}<ArrowUpRight size={15}/></button>
    {caption&&<small>{caption}</small>}
  </div>;
}

export function AgendaPreview({today,events,navigate,todayVisible}:Navigation&{today:string;events:CalendarEvent[]|null;todayVisible:boolean}){
  const dates=Array.from({length:7},(_,i)=>offsetDay(today,i));
  const items=events?.filter(e=>!todayVisible||e.eventDate!==today).sort((a,b)=>a.eventDate.localeCompare(b.eventDate)||(a.startTime??'').localeCompare(b.startTime??''));
  return <section className="progress-chart">
    <Heading title={ui("Takvim","Calendar")} open={()=>navigate('Calendar')} caption={shortDate(dates[0])+' – '+shortDate(dates[6])}/>
    <div className="agenda-strip">
      {dates.map(date=>{
        const key=dayKey(date);
        const count=events?.filter(e=>e.eventDate===key).length;
        const label=date.toLocaleDateString(dateLocale,{weekday:'long',month:'long',day:'numeric'});
        return <button key={key} aria-current={today===key?'date':undefined}
          title={label+(count===undefined?'':' · '+count+' etkinlik')} onClick={()=>navigate('Calendar:day:'+key)}>
          <span>{date.toLocaleDateString(dateLocale,{weekday:'short'})}</span>
          <strong>{date.getDate()}</strong><i data-event={!!count}/>
        </button>;
      })}
    </div>
    {items?.length?items.slice(0,2).map(e=><button className="preview-line" key={e.id+e.eventDate+(e.occurrenceDate??'')} onClick={()=>navigate('Calendar:record:'+e.id)}>
      <small>{e.eventDate===today?ui("Bugün","Today"):shortDate(new Date(e.eventDate+'T12:00:00'))}</small>
      <span>{e.title}</span><small>{e.startTime??ui("Tüm gün","All day")}</small>
    </button>):<small className="preview-muted">{items?ui("Yaklaşan etkinlik yok.","No upcoming events."):ui("Etkinlikler okunamadı.","Could not load events.")}</small>}
  </section>;
}

function StatusBar({title,done,active,paused,open}:{title:string;done:number;active:number;paused:number;open:()=>void}){
  const total=done+active+paused;
  const percent=(count:number)=>total?100*count/total+'%':'0%';
  const label=done+' tamamlanan, '+active+' aktif, '+paused+ui(" duraklatılan"," paused");
  return <button className="progress-row" onClick={open} title={label} aria-label={title+', '+label}>
    <span>{title}<small>{done} / {total}</small></span>
    <span className="preview-track"><i style={{width:percent(done)}}/><i style={{width:percent(active)}}/></span>
  </button>;
}
export function TrackingPreview({summary,goals,navigate}:Navigation&{summary:WorkspaceSummary;goals:GoalSummary}){
  return <section className="progress-chart">
    <Heading title={ui("İlerleme","Progress")} open={()=>navigate('Habits:stats')}/>
    <StatusBar title={ui("Hedefler","Goals")} done={goals.done} active={goals.active} paused={goals.paused} open={()=>navigate('Goals')}/>
    <StatusBar title={ui("Projeler","Projects")} done={summary.doneProjects} active={summary.activeProjects} paused={summary.pausedProjects} open={()=>navigate('Projects')}/>
    <div className="preview-legend"><span>{ui("Tamamlanan","Completed")}</span><span>{ui("Aktif","Active")}</span><span>{ui("Duraklatılan","Paused")}</span></div>
  </section>;
}

export function NotesPreview({notes,navigate,pinned=false}:Navigation&{notes:Entry[];pinned?:boolean}){
  return <section className="progress-chart">
    <Heading title={pinned?ui("Sabit notlar","Pinned notes"):ui("Son notlar","Recent notes")} open={()=>navigate(pinned?'Notes:pinned':'Notes')}/>
    {notes.slice(0,3).map(note=><button className="preview-line" key={note.id} onClick={()=>navigate('Notes:record:'+note.id)}>
      {note.pinned?<Pin size={15}/>:<FileText size={15}/>}<span>{note.title}</span><small>{shortDate(new Date(note.updatedAt))}</small>
    </button>)}
    {!notes.length&&<button className="text-button plan-today" onClick={()=>navigate('Notes:new')}>{ui("+ Not yaz","+ Write note")}</button>}
  </section>;
}

export function FilesPreview({files,navigate}:Navigation&{files:FilePage|null}){
  return <section className="progress-chart">
    <Heading title={ui("Dosyalar","Files")} open={()=>navigate('Files')} caption={files?files.total+ui(" öğe"," items"):undefined}/>
    {files?.items.slice(0,3).map(item=><button className="preview-line" key={item.kind+item.id} onClick={()=>navigate('Files:record:'+item.id+':'+item.kind)}>
      {item.kind==='folder'?<Folder size={15}/>:<File size={15}/>}<span>{item.payload.title}</span>
      <small>{'bytes' in item.payload?size(item.payload.bytes):ui("Klasör","Folder")}</small>
    </button>)}
    {!files&&<small className="preview-muted">{ui("Dosyalar okunamadı.","Could not load files.")}</small>}
    {files?.total===0&&<button className="text-button plan-today" onClick={()=>navigate('Files')}>{ui("Dosyaları aç","Open files")}</button>}
  </section>;
}

export function FinancePreview({money,open}:{money:{income:number;expense:number};open:()=>void}){
  const max=Math.max(1,money.income,money.expense);
  const currency=(n:number)=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(n/100);
  return <section className="progress-chart">
    <Heading title={ui("Aylık finans özeti","Monthly finance summary")} open={open} caption={'Net '+currency(money.income-money.expense)}/>
    {(['income','expense'] as const).map(kind=><div className="progress-row" key={kind}>
      <span>{kind==='income'?ui("Gelir","Income"):ui("Gider","Expense")}<small>{currency(money[kind])}</small></span>
      <span className="preview-track"><i className={kind} style={{width:(100*money[kind]/max)+'%'}}/></span>
    </div>)}
  </section>;
}
