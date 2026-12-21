import {ui} from '../ui/language';
import {useState} from 'react';
import {Check,Flame,Minus,Pause,Pencil,Play,Plus,RotateCcw,Target} from 'lucide-react';
import {label} from '../calendar/calendarModel';
import {openRecord} from '../work/client';
import type {RecordItem} from './client';
import {canLog,isDone,schedule,totals} from './trackingModel';
import {Meter} from './TrackingUI';

export function PracticeRow({item,date,history,busy,select,edit,check,pause,generate}:{
  item:RecordItem;date:string;history:boolean;busy:boolean;select:(day:string)=>void;
  edit:()=>void;check:(step:string,value:number)=>void;pause:()=>void;generate:()=>void;
}){
  const {payload:p,logs,task}=item;
  const [amount,setAmount]=useState<string|null>(null);
  const current=item.history.at(-1);
  const value=current?.value??0,target=current?.target??p.target,done=isDone(item);
  const locked=busy||!canLog(item,date,'habit');
  const planned=item.scheduled&&!p.paused;
  const reason=p.paused?ui("Duraklatıldı","Paused"):!item.scheduled?ui("Program dışı","Not scheduled"):date>item.today?ui("Gelecek tarih","Future date"):'';
  const steps=[...p.steps,...logs.filter(l=>!p.steps.some(s=>s.id===l.payload.stepId))
    .map(l=>({id:l.payload.stepId,title:l.payload.title+ui(" (önceki adım)"," (previous step)")}))];
  const stats=totals([item],30);
  return <article className="tr-row" data-done={done}>
    <div className="tr-line tr-row-head">
      <div className="tr-name">
        <h3><button onClick={edit} disabled={busy}>{p.title}</button></h3>
        <div className="tr-line tr-meta">
          <span>{history?stats.done+' / '+stats.count+ui(" gün"," days"):schedule(p)}</span>
          {!history&&reason&&<span>{reason}</span>}
          {p.mode!=='task'&&item.streak>0&&<span title={ui("Seçili güne kadar, son 366 gün içinde","Through selected day, up to 366 days")}><Flame size={13}/>{item.streak} {ui("gün seri","day streak")}</span>}
          {p.goalId&&<button className="text-button" onClick={()=>openRecord({kind:'goal',id:p.goalId!})}><Target size={13}/> {ui("Hedef","Goal")}</button>}
        </div>
      </div>
      {!history&&p.mode==='habit'&&<div className="tr-line tr-counter" data-workspace-dirty={amount!==null}>
        {(target>1||value>1)&&<>
          <button className="tr-icon" aria-label={p.title+' azalt'} disabled={locked||amount!==null||!value} onClick={()=>check('habit',value-1)}><Minus size={16}/></button>
          {amount===null?<button className="tr-amount" title={ui("Miktar gir","Enter amount")} disabled={locked} onClick={()=>setAmount(String(value))}>
            <span>{value} / {target} {p.unit}</span><Meter value={value} total={target}/></button>:
            <form className="tr-line" onSubmit={e=>{e.preventDefault();if(!locked){check('habit',Number(amount));setAmount(null)}}}>
              <input type="number" aria-label={ui("Miktar","Amount")} autoFocus required min={0} max={10000} value={amount}
                onFocus={e=>e.currentTarget.select()} onChange={e=>setAmount(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setAmount(null)}}/>
              <button className="text-button" disabled={locked}>{ui("Kaydet","Save")}</button>
              <button className="tr-icon" type="button" aria-label={ui("Vazgeç","Cancel")} onClick={()=>setAmount(null)}>×</button>
            </form>}
          <button className="tr-icon" aria-label={p.title+ui(" artır"," increase")} disabled={locked||amount!==null||value>=10000} onClick={()=>check('habit',value+1)}><Plus size={16}/></button>
        </>}
        <button className="tr-tick" aria-label={done?ui("Geri al","Undo"):ui("Tamamla","Complete")} title={done?ui("Geri al","Undo"):ui("Tamamla","Complete")} disabled={locked||amount!==null}
          onClick={()=>check('habit',done?0:target)}>{done?<><Check size={18}/><RotateCcw size={15}/></>:<Check size={17}/>}</button>
      </div>}
      {!history&&p.mode==='routine'&&<div className="tr-amount">{value} / {target} {ui("adım","steps")}<Meter value={value} total={target}/></div>}
      {p.mode==='task'&&(task?<button className="text-button" onClick={()=>openRecord({kind:'task',id:task.id})}>{task.completed?ui("✓ Tamamlanan görevi aç","✓ Open completed task"):ui("Oluşturulan görevi aç","Open created task")}</button>:
        item.generated?<small>{ui("Bu günün görevi artık cihazda yok.","This day’s task is no longer on the device.")}</small>:
        <button className="secondary-button" disabled={busy||!planned||date>item.today||(Date.parse(item.today)-Date.parse(date))/86400000>90} onClick={generate}>{ui("Bu günün görevini oluştur","Create task for this day")}</button>)}
      <div className="tr-line tr-actions">
        <button className="tr-icon" title={p.paused?ui("Sürdür","Resume"):ui("Duraklat","Pause")} aria-label={p.paused?ui("Sürdür","Resume"):ui("Duraklat","Pause")} disabled={busy||amount!==null} onClick={pause}>{p.paused?<Play size={15}/>:<Pause size={15}/>}</button>
        <button className="tr-icon" title={ui("Düzenle","Edit")} aria-label={ui("Düzenle","Edit")} disabled={busy} onClick={edit}><Pencil size={15}/></button>
      </div>
    </div>
    {history?<div className="tr-heat">{item.history.map(h=>{
      const future=h.day>item.today;
      const text=label(h.day,{day:'numeric',month:'long'})+' · '+(future?ui("Gelecek tarih","Future date"):h.value+' / '+h.target)+(h.scheduled?'':ui(" · Program dışı"," · Off schedule"));
      return <button key={h.day} data-level={future?'future':h.done?'done':h.value?'some':h.scheduled?'planned':'off'}
        title={text} aria-label={text} onClick={()=>select(h.day)}>{Number(h.day.slice(-2))}</button>
    })}</div>:<>
      {p.details&&<p className="tr-details" title={p.details}>{p.details}</p>}
      {p.mode==='routine'&&(planned||logs.length>0)&&<div className="tr-checklist">{steps.map(step=>
        <label className="tr-checkbox" key={step.id}>
          <input type="checkbox" checked={!!logs.find(l=>l.payload.stepId===step.id)?.payload.value} disabled={busy||!canLog(item,date,step.id)}
            onChange={e=>check(step.id,e.target.checked?1:0)}/><span>{step.title}</span>
        </label>)}</div>}
    </>}
  </article>
}
