import type {PointerEvent} from 'react';
import type {CalendarEvent} from './client';
import {minutes,toTime} from './calendarModel';

export type Reschedule=(e:CalendarEvent,date:string,start:string,end:string|null)=>void;
export function drag(e:PointerEvent<HTMLButtonElement>,event:CalendarEvent,save:Reschedule){
 if(event.id.startsWith("remote-")||e.button!==0||!event.startTime)return;
 const el=e.currentTarget;
 const resize=(e.target as HTMLElement).closest('.cal-resize');
 const offset=e.clientY-el.getBoundingClientRect().top;
 const original=minutes(event.startTime);
 const length=event.endTime?minutes(event.endTime)-original:30;
 if(length<=0||event.endDate&&event.endDate!==event.eventDate)return;
 const hint=document.createElement('div');hint.className='cal-drag-hint';
 const snap=(n:number)=>Math.round(n/15)*15;
 let changed=false,day='',start=original,end=original+length;
 const x=e.clientX,y=e.clientY;
 function move(p:globalThis.PointerEvent){
  if(!changed&&Math.hypot(p.clientX-x,p.clientY-y)<5)return;
  changed=true;
  const track=resize?el.closest<HTMLElement>('.cal-track'):document.elementFromPoint(p.clientX,p.clientY)?.closest<HTMLElement>('.cal-track');
  day=track?.dataset.date||'';
  if(!track){hint.remove();return}
  const minute=p.clientY-track.getBoundingClientRect().top;
  if(resize)end=Math.min(1439,Math.max(original+1,snap(minute)));
  else{start=Math.min(1439-length,Math.max(0,snap(minute-offset)));end=start+length}
  track.appendChild(hint);
  hint.style.top=start+'px';hint.style.height=(end-start)+'px';
  hint.textContent=toTime(start)+' – '+toTime(end);
 }
 function finish(p:globalThis.PointerEvent|KeyboardEvent){
  if('key' in p&&p.key!=='Escape')return;
  window.removeEventListener('pointermove',move);
  window.removeEventListener('pointerup',finish);
  window.removeEventListener('pointercancel',finish);
  window.removeEventListener('keydown',finish);
  hint.remove();
  if(!changed)return;
  const cancel=(ev:MouseEvent)=>{ev.preventDefault();ev.stopPropagation()};
  window.addEventListener('click',cancel,{capture:true,once:true});
  setTimeout(()=>window.removeEventListener('click',cancel,true),100);
  if(p.type==='pointerup'&&day&&(day!==event.eventDate||original!==start||end!==original+length))
   save(event,day,toTime(start),resize||event.endTime?toTime(end):null);
 }
 el.setPointerCapture(e.pointerId);
 window.addEventListener('pointermove',move);
 window.addEventListener('pointerup',finish);
 window.addEventListener('pointercancel',finish);
 window.addEventListener('keydown',finish);
}
