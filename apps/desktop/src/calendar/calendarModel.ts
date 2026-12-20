import {dateLocale,ui} from '../ui/language';
import type {Task} from '../tasks/client';
import type {CalendarEvent} from './client';

export const views={month:ui('Ay','Month'),week:ui('Hafta','Week'),day:ui('Gün','Day'),year:ui('Yıl','Year'),agenda:ui('Ajanda','Agenda')};
export type View=keyof typeof views;
export type Day={date:string;events:CalendarEvent[];tasks:Task[]};
export const pad=(n:number)=>String(n).padStart(2,'0');
export const iso=(d:Date)=>String(d.getFullYear()).padStart(4,'0')+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
export const local=(date:string)=>new Date(date+'T12:00:00');
export const label=(date:string,options:Intl.DateTimeFormatOptions)=>local(date).toLocaleDateString(dateLocale,options);
export const fullDate=(day:string)=>label(day,{day:'numeric',month:'long',weekday:'long'});
export const keyOf=(e:CalendarEvent)=>e.id+'-'+(e.occurrenceDate??e.eventDate);
export const isBlock=(e:CalendarEvent)=>e.plan?.category==='block';
export const repeating=(e:CalendarEvent)=>!!e.plan&&e.plan.recurrence.frequency!=='none';
export const toTime=(n:number)=>pad(Math.floor(n/60))+':'+pad(n%60);
export const minutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3,5));
export const timeLabel=(e:CalendarEvent)=>!e.startTime?ui('Tüm gün','All day'):e.startTime+(e.endTime?' – '+e.endTime:'')+
  (e.endDate&&e.endDate!==e.eventDate?' · '+label(e.endDate,{day:'numeric',month:'short'}):'');

export function clock(zone:string,now:Date){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const values=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return {day:[values.year,values.month,values.day].join('-'),minute:+values.hour*60+ +values.minute};
}

export function moveDate(date:string,view:View,amount:number){
  const d=local(date);
  if(view==='day'||view==='week')d.setDate(d.getDate()+amount*(view==='week'?7:1));
  else{
    const number=d.getDate();
    d.setMonth(d.getMonth()+amount*(view==='year'?12:1),1);
    const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
    d.setDate(Math.min(last,number));
  }
  return iso(d);
}

export function datesFor(selected:string,view:View){
  if(view==='day')return [selected];
  const first=local(selected);
  if(view!=='week')first.setDate(1);
  if(view==='year'){
    first.setMonth(0,1);
    return Array.from({length:new Date(first.getFullYear(),1,29).getMonth()===1?366:365},(_,i)=>moveDate(iso(first),'day',i));
  }
  const offset=(first.getDay()+6)%7;
  const length=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
  if(view!=='agenda')first.setDate(first.getDate()-offset);
  const count=view==='week'?7:view==='agenda'?length:Math.ceil((length+offset)/7)*7;
  return Array.from({length:count},(_,i)=>moveDate(iso(first),'day',i));
}

export const emptyFilter={search:'',events:true,blocks:true,tasks:true,completed:true,project:''};
export type Filters=typeof emptyFilter;
export function groupDays(dates:string[],events:CalendarEvent[],tasks:Task[],filters:Filters){
  const days:Day[]=dates.map(date=>({date,events:[],tasks:[]}));
  const byDate=new Map(days.map(d=>[d.date,d]));
  const fold=(s:string)=>s.toLocaleLowerCase('tr-TR').replaceAll('ı','i').normalize('NFD').replace(/\p{M}/gu,'');
  const terms=fold(filters.search.trim()).split(/\s+/);
  const matches=(s:string)=>{const text=fold(s);return terms.every(term=>text.includes(term))};
  for(const e of events){
    if((isBlock(e)?filters.blocks:filters.events)&&matches(e.title+' '+e.details))byDate.get(e.eventDate)?.events.push(e);
  }
  if(filters.tasks)for(const task of tasks){
    if(task.dueDate&&(filters.completed||!task.completed)&&(!filters.project||task.projectId===filters.project)&&matches(task.title))
      byDate.get(task.dueDate)?.tasks.push(task);
  }
  for(const day of days){
    day.events.sort((a,b)=>(a.startTime??'').localeCompare(b.startTime??'')||a.title.localeCompare(b.title,'tr'));
    const rank=[1,0,2,3];
    day.tasks.sort((a,b)=>Number(a.completed)-Number(b.completed)||rank[b.priority]-rank[a.priority]);
  }
  return days;
}

// A chain of overlapping events shares the same columns. Reuse a column as soon as it is free.
export function positions(events:CalendarEvent[]){
  const items=events.filter(e=>e.startTime).map(event=>{
    const start=minutes(event.startTime!);
    const end=event.endDate&&event.endDate!==event.eventDate?1440:event.endTime?minutes(event.endTime):start+30;
    return {event,start,end:Math.min(1440,Math.max(start+24,end)),column:0,columns:1};
  }).sort((a,b)=>a.start-b.start||b.end-a.end);
  let ends:number[]=[],first=0;
  function finish(to:number){for(let j=first;j<to;j++)items[j].columns=ends.length}
  items.forEach((item,i)=>{
    if(ends.every(end=>end<=item.start)){finish(i);first=i;ends=[]}
    const free=ends.findIndex(end=>end<=item.start);
    item.column=free<0?ends.length:free;
    ends[item.column]=item.end;
  });
  finish(items.length);
  return items;
}
