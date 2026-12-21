import {ui} from '../ui/language';
import {drag,type Reschedule} from './drag';
import {useLayoutEffect,useRef,type CSSProperties} from 'react';
import {ArrowUpRight,Check,CheckCheck,ChevronRight,Copy,Plus,Repeat2} from 'lucide-react';
import {CadenceDay} from '../cadence/CadenceDay';
import type {Task,TaskOwner} from '../tasks/client';
import type {CalendarEvent} from './client';
import {fullDate,isBlock,keyOf,label,positions,repeating,timeLabel,toTime,type Day} from './calendarModel';

export type Controls={
  reschedule:Reschedule;tone:(event:CalendarEvent)=>CSSProperties;
  select:(day:string)=>void;detail:(day:string)=>void;
  add:(day:string,time?:string)=>void;open:(e:CalendarEvent)=>void;
  tasks:(intent?:string)=>void;toggle:(task:Task)=>void;busy:boolean;
};
type Display={days:Day[];selected:string;today:string;controls:Controls};
const eventClass=(e:CalendarEvent)=>isBlock(e)?'cal-block':'cal-event';
const taskClass=(task:Task)=>task.completed?'cal-task cal-done':'cal-task';

export function MonthGrid({days,selected,today,controls}:Display){
  return <>
    <div className="cal-weekdays">{[ui("Pzt","Mon"),ui("Sal","Tue"),ui("Çar","Wed"),ui("Per","Thu"),ui("Cum","Fri"),ui("Cmt","Sat"),ui("Paz","Sun")].map(v=><span key={v}>{v}</span>)}</div>
    <div className="calendar-grid cal-grid">{days.map(({date,events,tasks},i)=>{
      const count=events.length+tasks.length;
      const title=fullDate(date);
      const shown=events.length&&tasks.length?1:2;
      return <div className={'cal-cell'+(date.slice(0,7)!==selected.slice(0,7)?' cal-outside':'')+(i%7>4?' cal-weekend':'')}
        key={date} data-selected={date===selected} data-today={date===today}>
        <button className="cal-hit" aria-label={title+' · '+count+' plan'} aria-pressed={date===selected}
          aria-current={today===date?'date':undefined} onClick={()=>controls.select(date)}
          onDoubleClick={()=>controls.add(date)}
          onKeyDown={e=>{
            const offset=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7} as Record<string,number>)[e.key];
            if(offset){e.preventDefault();e.currentTarget.closest('.cal-grid')?.querySelectorAll<HTMLButtonElement>('.cal-hit')[i+offset]?.focus()}
          }}/>
        <div className="cal-cell-top"><span>{Number(date.slice(8))}</span>
          <button aria-label={title+' etkinlik ekle'} onClick={()=>controls.add(date)}><Plus size={14}/></button></div>
        <div className="cal-lines">
          {events.slice(0,shown).map(e=><button key={keyOf(e)} style={controls.tone(e)} className={eventClass(e)} title={timeLabel(e)+' · '+e.title}
            aria-label={ui("Etkinliği aç · ","Open event · ")+e.title} onClick={()=>controls.open(e)}>{e.startTime&&<b>{e.startTime} </b>}{e.title}</button>)}
          {tasks.slice(0,2-Math.min(shown,events.length)).map(t=><button key={t.id} className={taskClass(t)}
            title={t.title} onClick={()=>controls.tasks('record:'+t.id)}>{t.title}</button>)}
          {count>2&&<button className="cal-more" onClick={()=>controls.detail(date)}>+{count-2} {ui("daha","more")}</button>}
        </div>
        {count>0&&<div className="cal-dots">{events.some(e=>!isBlock(e))&&<i className="cal-event"/>}
          {events.some(isBlock)&&<i className="cal-block"/>}{tasks.length>0&&<i className="cal-task"/>}</div>}
      </div>
    })}</div>
  </>
}

export function TimeGrid({days,selected,today,controls,minute}:Display&{minute:number}){
  const scroll=useRef<HTMLDivElement>(null);
  const headings=useRef<HTMLDivElement>(null);
  const first=days[0].date;
  const starts=days.flatMap(day=>positions(day.events).map(p=>p.start));
  const earliest=starts.length?Math.min(...starts):8*60;
  useLayoutEffect(()=>{
    const el=scroll.current;
    if(!el)return;
    el.scrollTop=Math.max(0,Math.min(8*60,earliest-40),earliest-el.clientHeight/3);
    const track=el.querySelector<HTMLElement>('.cal-track[data-selected=true]');
    el.scrollLeft=track?Math.max(0,track.offsetLeft-(el.clientWidth-track.clientWidth)/2):0;
    if(headings.current)headings.current.scrollLeft=el.scrollLeft;
  },[first,days.length,earliest]);
  const columns={ '--cal-days':days.length } as CSSProperties;
  return <div className="cal-time" style={columns}>
    <div className="cal-time-head" ref={headings}><div className="cal-time-row">
      <span>{ui("Tüm gün","All day")}</span>{days.map(day=><div key={day.date} data-selected={selected===day.date}>
        <button className="cal-col-title" aria-current={today===day.date?'date':undefined}
          onClick={()=>controls.detail(day.date)}>{label(day.date,{weekday:'short',day:'numeric'})}</button>
        {day.events.filter(e=>!e.startTime).slice(0,2).map(e=><button style={controls.tone(e)} className={'cal-strip '+eventClass(e)} key={keyOf(e)}
          title={e.title} onClick={()=>controls.open(e)}>{e.title}</button>)}
        {day.events.filter(e=>!e.startTime).length>2&&<button className="cal-strip" onClick={()=>controls.detail(day.date)}>{ui("Tümü ↗","All ↗")}</button>}
        {day.tasks.length>0&&<button className="cal-strip cal-task" onClick={()=>controls.detail(day.date)}>
          <CheckCheck size={13}/> {day.tasks.length} {ui("görev","tasks")}</button>}
      </div>)}
    </div></div>
    <div className="cal-hours" ref={scroll} onScroll={e=>{if(headings.current)headings.current.scrollLeft=e.currentTarget.scrollLeft}}>
      <div className="cal-time-row">
        <div className="cal-ruler">{Array.from({length:24},(_,i)=><span key={i}>{toTime(i*60)}</span>)}</div>
        {days.map(day=><div className="cal-track" data-date={day.date} key={day.date} data-selected={selected===day.date}>
          {Array.from({length:48},(_,i)=><button key={i} className="cal-slot" aria-label={fullDate(day.date)+' '+toTime(i*30)+' etkinlik ekle'}
            title={toTime(i*30)+' · Etkinlik ekle'} onClick={()=>controls.add(day.date,toTime(i*30))}
            tabIndex={day.date===selected&&i===18?0:-1}
            onKeyDown={e=>{
              const step=({ArrowUp:-1,ArrowDown:1,ArrowLeft:-48,ArrowRight:48} as Record<string,number>)[e.key];
              if(step){
                e.preventDefault();
                const next=days.indexOf(day)*48+i+step;
                if(Math.abs(step)>1||(i+step>=0&&i+step<48))
                  scroll.current?.querySelectorAll<HTMLButtonElement>('.cal-slot')[next]?.focus();
              }
            }}/>)}
          {positions(day.events).map(({event,start,end,column,columns})=>
            <button key={keyOf(event)} className={'cal-timed '+eventClass(event)} onClick={()=>controls.open(event)}
              onPointerDown={e=>{if(!controls.busy)drag(e,event,controls.reschedule)}}
              style={{...controls.tone(event),top:start,height:Math.max(14,end-start-1),left:100*column/columns+'%',width:100/columns+'%'}}
              aria-label={timeLabel(event)+' '+event.title} title={timeLabel(event)+' · '+event.title}>
              <span className="cal-resize" title={ui("Bitişi sürükle","Drag end")}/><strong>{event.title}</strong>{end-start>=40&&<small>{event.startTime}<span className="cal-end">{timeLabel(event).slice(5)}</span></small>}
            </button>)}
          {day.date===today&&<span className="cal-clock" style={{top:minute}}/>}
        </div>)}
      </div>
    </div>
  </div>
}

function TaskLine({task,controls,project}:{task:Task;controls:Controls;project?:string}){
  return <div className="cal-item">
    <button aria-label={task.completed?task.title+ui(" görevini yeniden aç"," reopen task"):task.title+ui(" görevini tamamla"," complete task")}
      className="cal-check" aria-pressed={task.completed} disabled={controls.busy} onClick={()=>controls.toggle(task)}>
      {task.completed&&<Check size={13}/>}</button>
    <button className="cal-name" onClick={()=>controls.tasks('record:'+task.id)}>
      <strong className={taskClass(task)}>{task.title}</strong>
      {(project||task.priority>0)&&<small>{[project,['',ui("Düşük","Low"),ui("Yüksek","High"),ui("Kritik","Critical")][task.priority]].filter(Boolean).join(' · ')}</small>}
    </button>
  </div>
}

function EventLine({event,controls,copy}:{event:CalendarEvent;controls:Controls;copy?:(event:CalendarEvent)=>void}){
  return <div style={controls.tone(event)} className={'cal-item '+eventClass(event)}>
    <button className="cal-name" aria-label={event.title} onClick={()=>controls.open(event)}>
      <small>{timeLabel(event)}{isBlock(event)&&' · Odak'}{event.plan?.category==='reminder'&&ui(" · Hatırlatma"," · Reminder")} {repeating(event)&&<Repeat2 size={13}/>}</small>
      <strong>{event.title}</strong>
      {event.details&&<span>{event.details}</span>}
      {event.adjusted&&<small>{ui("Yaz saati geçişine uyarlandı","Adjusted for daylight saving time")}</small>}
    </button>
    {copy&&!event.id.startsWith("remote-")&&!event.id.startsWith("holiday-")&&<button className="cal-icon" title={ui("Kopyala","Copy")} aria-label={event.title+ui(" etkinliğini kopyala"," duplicate event")} onClick={()=>copy(event)}><Copy size={15}/></button>}
  </div>
}

export function Agenda({days,selected,today,controls}:Display){
  const active=days.filter(d=>d.events.length+d.tasks.length);
  if(!active.length)return <p className="cal-empty">{ui("Bu ay gösterilecek plan yok.","No plans this month.")}</p>;
  return <div className="cal-list">{active.map(day=>
    <section key={day.date} data-selected={day.date===selected}>
      <button aria-current={day.date===today?'date':undefined} onClick={()=>controls.select(day.date)}>
        {label(day.date,{day:'numeric',month:'short',weekday:'short'})} <ChevronRight size={14}/></button>
      <div>{day.events.map(e=><EventLine key={keyOf(e)} event={e} controls={controls}/>)}
        {day.tasks.map(t=><TaskLine key={t.id} task={t} controls={controls}/>)}</div>
    </section>)}</div>
}

export function DayPlan({owner,day,controls,copy,projects,filtered,reset,hideCadence}:{
  owner:TaskOwner;day:Day;controls:Controls;copy:(event:CalendarEvent)=>void;projects:Map<string,string>;
  filtered:boolean;reset:()=>void;hideCadence:boolean;
}){
  return <>
    <header><h2>{fullDate(day.date)}</h2><button className="cal-icon" title={ui("Gün görünümü","Day view")} aria-label={ui("Gün görünümünü aç","Open day view")} onClick={()=>controls.detail(day.date)}><ArrowUpRight size={16}/></button></header>
    {day.events.map(e=><EventLine key={keyOf(e)} event={e} controls={controls} copy={copy}/>)}
    {!!day.tasks.length&&<h3>{ui("Görevler","Tasks")} <small>{day.tasks.filter(t=>t.completed).length} / {day.tasks.length}</small></h3>}
    {day.tasks.map(t=><TaskLine key={t.id} task={t} controls={controls} project={projects.get(t.projectId??'')}/>)}
    {!day.events.length&&!day.tasks.length&&<p>{filtered?ui("Bu gün için eşleşme yok.","No matches today."):ui("Bu gün için plan yok.","Nothing planned for this day.")}
      {filtered&&<button className="text-button" onClick={reset}>{ui("Filtreleri temizle","Clear filters")}</button>}</p>}
    <div className="cal-adds"><button className="text-button" onClick={()=>controls.add(day.date)}><Plus size={15}/> {ui("Etkinlik ekle","Add event")}</button>
      <button className="text-button" onClick={()=>controls.tasks('new-date:'+day.date)}><Plus size={15}/> {ui("Görev ekle","Add task")}</button>
      <button className="text-button" onClick={()=>controls.tasks()}>{ui("Tüm görevler","All tasks")} <ArrowUpRight size={13}/></button></div>
    {!hideCadence&&<CadenceDay owner={owner} day={day.date} hideEmpty/>}
  </>
}
