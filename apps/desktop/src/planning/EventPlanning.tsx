import { Picker } from '../work/WorkEditor';
import { openRecord } from '../work/client';
import type { TaskOwner } from '../tasks/client';
import { zones, type EventPlan, type Recurrence } from './client';
export function EventPlanning({owner,plan,onChange,disabled}:{owner:TaskOwner;plan:EventPlan;onChange:(p:EventPlan)=>void;disabled:boolean}){
 const r=plan.recurrence;const repeat=(next:Partial<Recurrence>)=>onChange({...plan,recurrence:{...r,...next},exceptions:[]});
 return <fieldset disabled={disabled} className="work-fields"><legend>Tekrar ve zaman planı</legend>
 <label>Tür<select value={plan.category} onChange={e=>onChange({...plan,category:e.target.value as EventPlan['category']})}><option value="event">Etkinlik</option><option value="block">Odaklanma / zaman bloğu</option></select></label>
 {plan.category==='block'&&<small>Zaman bloğu için başlangıç ve bitiş saati gerekir.</small>}
 <label>Saat dilimi<input list="calendar-zones" value={plan.timeZone} onChange={e=>onChange({...plan,timeZone:e.target.value})}/><datalist id="calendar-zones">{zones().map(z=><option value={z} key={z}/>)}</datalist></label>
 <small>floating: bulunduğun yerde aynı saat. Diğer dilimler seyahatte yerel saate çevrilir.</small>
 <label>Tekrar<select value={r.frequency} onChange={e=>repeat({frequency:e.target.value as Recurrence['frequency'],weekdays:[],until:null,count:null})}><option value="none">Tek sefer</option><option value="daily">Günlük</option><option value="weekly">Haftalık</option><option value="monthly">Aylık</option><option value="yearly">Yıllık</option></select></label>
 {r.frequency!=='none'&&<><label>Kaç arayla?<input type="number" min={1} max={99} value={r.interval} onChange={e=>repeat({interval:Number(e.target.value)})}/></label>
 {r.frequency==='weekly'&&<div className="note-tools">{['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map((v,i)=><button type="button" key={v} aria-pressed={r.weekdays.includes(i+1)} onClick={()=>repeat({weekdays:r.weekdays.includes(i+1)?r.weekdays.filter(n=>n!==i+1):[...r.weekdays,i+1]})}>{r.weekdays.includes(i+1)?'✓ ':''}{v}</button>)}</div>}
 <div className="work-two"><label>Son tarih (isteğe bağlı)<input type="date" value={r.until??''} onChange={e=>repeat({until:e.target.value||null})}/></label><label>Tekrar sınırı<input type="number" min={1} max={2000} placeholder="Sınırsız" value={r.count??''} onChange={e=>repeat({count:e.target.value?Number(e.target.value):null})}/></label></div>
 <small>İki sınır varsa önce gelen geçerli. Ayda bulunmayan tarihler atlanır. Tekrar kuralını değiştirirsen özel tarihler sıfırlanır.</small></>}
 <details><summary>Göreve bağla</summary>{plan.taskId?<><button type="button" className="text-button" onClick={()=>openRecord({kind:'task',id:plan.taskId!})}>Bağlı görevi aç</button><button type="button" className="text-button" onClick={()=>onChange({...plan,taskId:null})}>Bağı kaldır</button></>:<Picker owner={owner} kind="task" exclude="" onPick={v=>onChange({...plan,taskId:v.id})}/>}</details>
 {plan.exceptions.length>0&&<details><summary>Özel tarihler · {plan.exceptions.length}</summary>{plan.exceptions.map(ex=><div className="work-actions" key={ex.date}><span>{ex.date} → {ex.cancelled?'Atlandı':ex.movedDate}</span><button type="button" className="text-button" onClick={()=>onChange({...plan,exceptions:plan.exceptions.filter(x=>x.date!==ex.date)})}>Geri al</button></div>)}</details>}
 </fieldset>
}
