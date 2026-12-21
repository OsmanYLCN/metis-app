import {ui} from '../ui/language';
import {TemporalField} from '../ui/TemporalField';
import {useState} from 'react';
import { Picker } from '../work/WorkEditor';
import type { TaskOwner } from '../tasks/client';
import { zones, type EventPlan, type Recurrence } from './client';
export function EventPlanning({owner,plan,onChange,disabled}:{owner:TaskOwner;plan:EventPlan;onChange:(p:EventPlan)=>void;disabled:boolean}){
 const [choosing,setChoosing]=useState(false);
 const r=plan.recurrence;
 const repeat=(next:Partial<Recurrence>)=>onChange({...plan,recurrence:{...r,...next},exceptions:[]});
 return <fieldset disabled={disabled} className="cal-planning">
 <div className="cal-pair">
   <label>{ui("Tür","Type")}<select value={plan.category} onChange={e=>onChange({...plan,category:e.target.value as EventPlan['category']})}>
    <option value="event">{ui("Etkinlik","Event")}</option><option value="block">{ui("Odak zamanı","Focus time")}</option><option value="reminder">{ui("Hatırlatma","Reminder")}</option></select></label>
   <label>{ui("Tekrar","Repeat")}<select value={r.frequency} onChange={e=>repeat({frequency:e.target.value as Recurrence['frequency'],interval:1,weekdays:[],until:null,count:null})}>
    <option value="none">{ui("Tek sefer","Once")}</option><option value="daily">{ui("Günlük","Daily")}</option><option value="weekly">{ui("Haftalık","Weekly")}</option>
    <option value="monthly">{ui("Aylık","Monthly")}</option><option value="yearly">{ui("Yıllık","Yearly")}</option></select></label>
 </div>
 {r.frequency!=='none'&&<><label>{ui("Her kaç","Every")} {({daily:ui("günde","days"),weekly:'haftada',monthly:'ayda',yearly:ui("yılda","years")} as const)[r.frequency]} {ui("bir?","interval?")}<input type="number" min={1} max={99} value={r.interval} onChange={e=>repeat({interval:Number(e.target.value)})}/></label>
 {r.frequency==='weekly'&&<div className="note-tools">{[ui("Pzt","Mon"),ui("Sal","Tue"),ui("Çar","Wed"),ui("Per","Thu"),ui("Cum","Fri"),ui("Cmt","Sat"),ui("Paz","Sun")].map((v,i)=><button type="button" key={v} aria-pressed={r.weekdays.includes(i+1)} onClick={()=>repeat({weekdays:r.weekdays.includes(i+1)?r.weekdays.filter(n=>n!==i+1):[...r.weekdays,i+1]})}>{r.weekdays.includes(i+1)?'✓ ':''}{v}</button>)}</div>}
 <div className="cal-pair"><label>{ui("Son tarih (isteğe bağlı)","End date (optional)")}<TemporalField type="date" value={r.until??''} onChange={e=>repeat({until:e.target.value||null})}/></label><label>{ui("Tekrar sınırı","Repeat limit")}<input type="number" min={1} max={2000} placeholder={ui("Sınırsız","Unlimited")} value={r.count??''} onChange={e=>repeat({count:e.target.value?Number(e.target.value):null})}/></label></div>
 <small>{ui("İki sınır varsa önce gelen geçerli. Ayda bulunmayan tarihler atlanır. Tekrar kuralını değiştirirsen özel tarihler sıfırlanır.","The earlier limit applies. Missing dates are skipped. Changing recurrence resets custom dates.")}</small></>}
 <details><summary>{ui("Saat dilimi ·","Time zone ·")} {plan.timeZone==='floating'?ui("Yerel saat","Local time"):plan.timeZone}</summary>
   <label>{ui("Saat dilimi","Time zone")}<select value={plan.timeZone} onChange={e=>onChange({...plan,timeZone:e.target.value})}>
     {[...new Set([plan.timeZone,...zones()])].map(z=><option value={z} key={z}>{z==='floating'?ui("Her yerde aynı saat","Same time everywhere"):z}</option>)}
   </select></label>
 </details>
 <details onToggle={e=>setChoosing(e.currentTarget.open)}><summary>{plan.taskId?ui("Görev bağlı","Task linked"):ui("Göreve bağla","Link task")}</summary>
 {plan.taskId?<button type="button" className="text-button" onClick={()=>onChange({...plan,taskId:null})}>{ui("Bağı kaldır","Unlink")}</button>:
 choosing&&<Picker owner={owner} kind="task" exclude="" onPick={v=>onChange({...plan,taskId:v.id})}/>}</details>
 {plan.exceptions.length>0&&<details><summary>{ui("Özel tarihler ·","Custom dates ·")} {plan.exceptions.length}</summary>{plan.exceptions.map(ex=><div className="work-actions" key={ex.date}><span>{ex.date} → {ex.cancelled?ui("Atlandı","Skipped"):ex.movedDate}</span><button type="button" className="text-button" onClick={()=>onChange({...plan,exceptions:plan.exceptions.filter(x=>x.date!==ex.date)})}>{ui("Geri al","Undo")}</button></div>)}</details>}
 </fieldset>
}
