import {dateLocale,ui} from '../ui/language';
import {useState,type PointerEvent} from 'react';
import {ChevronLeft,ChevronRight,GripVertical} from 'lucide-react';
import {dayKey,shift,span,quadrant,laneLabel,stageName} from './planner';
import type {Task} from './client';
import type {Layout} from './TaskTools';

// Pointer capture also works when the desktop WebView intercepts native file drops.
export function dragMove(event:PointerEvent<HTMLElement>,onDrop:(target:string)=>void){
  if(event.button!==0)return;
  const node=event.currentTarget;
  const x=event.clientX,y=event.clientY;
  let over:HTMLElement|null=null,drag=false;
  node.setPointerCapture(event.pointerId);
  function move(e:globalThis.PointerEvent){
    if(!drag&&Math.hypot(e.clientX-x,e.clientY-y)<6)return;
    drag=true;
    node.classList.add('c1-moving');
    over?.classList.remove('c1-over');
    over=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-c1-drop]')??null;
    over?.classList.add('c1-over');
  }
  function finish(e:globalThis.PointerEvent){
    node.removeEventListener('pointermove',move);
    node.removeEventListener('pointerup',finish);
    node.removeEventListener('lostpointercapture',finish);
    node.classList.remove('c1-moving');
    over?.classList.remove('c1-over');
    if(!drag)return;
    const stop=(ev:MouseEvent)=>{ev.preventDefault();ev.stopImmediatePropagation()};
    node.addEventListener('click',stop,{once:true,capture:true});
    setTimeout(()=>node.removeEventListener('click',stop,true),0);
    if(e.type==='pointerup'&&over?.dataset.c1Drop)onDrop(over.dataset.c1Drop);
  }
  node.addEventListener('pointermove',move);
  node.addEventListener('pointerup',finish);
  node.addEventListener('lostpointercapture',finish);
}

const week=[ui("Pzt","Mon"),ui("Sal","Tue"),ui("Çar","Wed"),ui("Per","Thu"),ui("Cum","Fri"),ui("Cmt","Sat"),ui("Paz","Sun")];
const quadrants=[ui("Acil ve önemli","Urgent and important"),ui("Önemli · Planla","Important · Schedule"),ui("Acil · Devret","Urgent · Delegate"),ui("Daha sonra","Later")];
type Props={layout:Layout;tasks:Task[];today:string;locked:boolean;open:(t:Task)=>void;add:(day:string)=>void;move:(t:Task,day:string)=>void;pick:(t:Task)=>React.ReactNode};
export function TaskVisuals({layout,tasks,today,locked,open,add,move,pick}:Props){
  const [anchor,setAnchor]=useState(today);
  const date=new Date(anchor+'T12:00:00');
  const render=(t:Task,drag=false)=><div key={t.id} className="c1-visual-row" data-done={t.completed}>
    {pick(t)}
    <button disabled={locked} title={t.title+' · '+(t.planning?.status||laneLabel(stageName(t)))} className="c1-record" data-rank={t.priority}
      onPointerDown={drag?e=>dragMove(e,v=>move(t,v)):undefined} onClick={()=>open(t)}>
      {drag&&<GripVertical size={12}/>}{t.title}
    </button>
    {!drag&&<small>{t.dueDate?.slice(5).split('-').reverse().join('.')||'—'}</small>}
  </div>;
  if(layout==='matrix')return <>
    <p className="c1-help">{ui("Bugün ve geciken işler acil, yüksek ve kritik öncelikler önemli sayılır.","Today and overdue count as urgent. High and critical priorities count as important.")}</p>
    <div className="c1-matrix">{quadrants.map((name,i)=>{
      const matches=tasks.filter(t=>quadrant(t,today)===i);
      return <section key={name}><h3>{name} <small>{matches.length}</small></h3>{matches.map(t=>render(t))}</section>
    })}</div>
  </>;
  const month=layout==='calendar';
  const first=anchor.slice(0,7)+'-01';
  const start=month?shift(first,-((new Date(first+'T12:00:00').getDay()+6)%7)):anchor;
  const days=Array.from({length:month?42:14},(_,i)=>shift(start,i));
  function change(n:number){
    if(!month){setAnchor(shift(anchor,n*14));return}
    date.setDate(1);date.setMonth(date.getMonth()+n);setAnchor(dayKey(date));
  }
  const label=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString(dateLocale,{month:'short',day:'numeric',year:'numeric'});
  const undated=tasks.filter(t=>!t.dueDate&&(month||!t.planning?.startDate));
  const starts=Array.from(new Set(tasks.map(t=>month?t.dueDate:t.planning?.startDate||t.dueDate).filter((v):v is string=>!!v))).sort();
  return <>
    <div className="c1-line c1-period">
      <strong>{month?date.toLocaleDateString(dateLocale,{month:'long',year:'numeric'}):label(days[0])+' – '+label(days[13])}</strong>
      <button className="icon-button" aria-label={ui("Önceki dönem","Previous period")} onClick={()=>change(-1)}><ChevronLeft size={16}/></button>
      <button className="text-button" onClick={()=>setAnchor(today)}>{ui("Bugün","Today")}</button>
      <button className="icon-button" aria-label={ui("Sonraki dönem","Next period")} onClick={()=>change(1)}><ChevronRight size={16}/></button>
      {starts.length>0&&<select aria-label={ui("Görev tarihine git","Go to task date")} value="" onChange={e=>{if(e.target.value)setAnchor(e.target.value)}}><option value="">{ui("Tarihe git","Go to date")}</option>{starts.map(day=><option key={day} value={day}>{label(day)}</option>)}</select>}
    </div>
    {month?<>
      <small className="c1-help">{ui("Bitişi değiştirmek için görevi başka bir güne sürükle. Yeni görev için gün numarasına tıkla.","Drag to another day to change the deadline. Click a day number to add a task.")}</small>
      <div className="c1-month">{week.map(w=><strong key={w}>{w}</strong>)}{days.map(day=>
        <div key={day} data-c1-drop={day} data-faded={day.slice(0,7)!==anchor.slice(0,7)}>
          <button className="c1-day" aria-current={day===today?'date':undefined} aria-label={label(day)+ui(" görev ekle"," add task")} disabled={locked} onClick={()=>add(day)}>{Number(day.slice(-2))}</button>
          {tasks.filter(t=>t.dueDate===day).map(t=>render(t,true))}
        </div>)}</div>
    </>:<div className="c1-scroll"><div className="c1-timeline">
      <div className="c1-track"><strong>{ui("Görev","Task")}</strong>{days.map(d=><small key={d} aria-current={d===today?'date':undefined}>{d.slice(-2)}</small>)}</div>
      {tasks.map(t=>{
        const range=span(t,days);if(!range)return null;
        return <div className="c1-track" key={t.id}>{render(t)}<button disabled={locked} className="c1-bar" data-done={t.completed} title={[t.planning?.startDate,t.dueDate].filter(Boolean).join(' – ')} aria-label={t.title+ui(" tarihlerini düzenle"," edit dates")} style={{gridColumn:(range.left+2)+' / '+(range.right+3)}} onClick={()=>open(t)}/></div>
      })}
      {!tasks.some(t=>span(t,days))&&<p>{ui("Bu döneme planlanan görev yok.","No tasks scheduled this period.")}</p>}
    </div></div>}
    {undated.length>0&&<section className="c1-unscheduled"><h3>{month?ui("Bitiş tarihi yok","No due date"):ui("Tarihsiz","No date")} · {undated.length}</h3>{undated.map(t=>render(t,month))}</section>}
  </>
}
