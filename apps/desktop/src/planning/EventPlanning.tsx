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
   <label>Tür<select value={plan.category} onChange={e=>onChange({...plan,category:e.target.value as EventPlan['category']})}>
    <option value="event">Etkinlik</option><option value="block">Odak zamanı</option><option value="reminder">Hatırlatma</option></select></label>
   <label>Tekrar<select value={r.frequency} onChange={e=>repeat({frequency:e.target.value as Recurrence['frequency'],interval:1,weekdays:[],until:null,count:null})}>
    <option value="none">Tek sefer</option><option value="daily">Günlük</option><option value="weekly">Haftalık</option>
    <option value="monthly">Aylık</option><option value="yearly">Yıllık</option></select></label>
 </div>
 {r.frequency!=='none'&&<><label>Her kaç {({daily:'günde',weekly:'haftada',monthly:'ayda',yearly:'yılda'} as const)[r.frequency]} bir?<input type="number" min={1} max={99} value={r.interval} onChange={e=>repeat({interval:Number(e.target.value)})}/></label>
 {r.frequency==='weekly'&&<div className="note-tools">{['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map((v,i)=><button type="button" key={v} aria-pressed={r.weekdays.includes(i+1)} onClick={()=>repeat({weekdays:r.weekdays.includes(i+1)?r.weekdays.filter(n=>n!==i+1):[...r.weekdays,i+1]})}>{r.weekdays.includes(i+1)?'✓ ':''}{v}</button>)}</div>}
 <div className="cal-pair"><label>Son tarih (isteğe bağlı)<TemporalField type="date" value={r.until??''} onChange={e=>repeat({until:e.target.value||null})}/></label><label>Tekrar sınırı<input type="number" min={1} max={2000} placeholder="Sınırsız" value={r.count??''} onChange={e=>repeat({count:e.target.value?Number(e.target.value):null})}/></label></div>
 <small>İki sınır varsa önce gelen geçerli. Ayda bulunmayan tarihler atlanır. Tekrar kuralını değiştirirsen özel tarihler sıfırlanır.</small></>}
 <details><summary>Saat dilimi · {plan.timeZone==='floating'?'Yerel saat':plan.timeZone}</summary>
   <label>Saat dilimi<select value={plan.timeZone} onChange={e=>onChange({...plan,timeZone:e.target.value})}>
     {[...new Set([plan.timeZone,...zones()])].map(z=><option value={z} key={z}>{z==='floating'?'Her yerde aynı saat':z}</option>)}
   </select></label>
 </details>
 <details onToggle={e=>setChoosing(e.currentTarget.open)}><summary>{plan.taskId?'Görev bağlı':'Göreve bağla'}</summary>
 {plan.taskId?<button type="button" className="text-button" onClick={()=>onChange({...plan,taskId:null})}>Bağı kaldır</button>:
 choosing&&<Picker owner={owner} kind="task" exclude="" onPick={v=>onChange({...plan,taskId:v.id})}/>}</details>
 {plan.exceptions.length>0&&<details><summary>Özel tarihler · {plan.exceptions.length}</summary>{plan.exceptions.map(ex=><div className="work-actions" key={ex.date}><span>{ex.date} → {ex.cancelled?'Atlandı':ex.movedDate}</span><button type="button" className="text-button" onClick={()=>onChange({...plan,exceptions:plan.exceptions.filter(x=>x.date!==ex.date)})}>Geri al</button></div>)}</details>}
 </fieldset>
}
