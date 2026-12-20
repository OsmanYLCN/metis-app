import {ui} from '../ui/language';
import {TemporalField} from '../ui/TemporalField';
import {ChevronDown,ChevronUp,Plus,X} from 'lucide-react';
import {Picker} from '../work/WorkEditor';
import {freshId,openRecord} from '../work/client';
import {zones,type Recurrence} from '../planning/client';
import type {TaskOwner} from '../tasks/client';
import type {Practice} from './client';
import {frequencies,names,weekdays} from './trackingModel';
import {TrackingDialog} from './TrackingUI';

const ideas:Record<Practice['mode'],{title:string;target?:number;unit?:string;steps?:string[]}[]>={
  habit:[{title:ui("Su iç","Drink water"),target:8,unit:'bardak'},{title:ui("Kitap oku","Read a book"),target:20,unit:'sayfa'},{title:'Yürüyüş',target:30,unit:'dk'}],
  routine:[{title:'Sabah rutini',steps:[ui("Su iç","Drink water"),'Esneme yap','Gününü planla']},{title:'Günü kapat',steps:['Masayı topla','Yarını planla',ui("Kitap oku","Read a book")]}],
  task:[{title:'Günün planını hazırla'},{title:'Giderleri kaydet'}]
};

export function PracticeEditor({draft,update,creating,owner,busy,error,save,close}:{
  draft:Practice;update:(patch:Partial<Practice>)=>void;creating:boolean;owner:TaskOwner;
  busy:boolean;error:string;save:()=>void;close:()=>void;
}){
  const {mode,steps,recurrence:r}=draft;
  const repeat=(patch:Partial<Recurrence>)=>update({recurrence:{...r,...patch}});
  function move(index:number,delta:number){
    const next=[...steps];
    [next[index],next[index+delta]]=[next[index+delta],next[index]];
    update({steps:next});
  }
  const valid=draft.title.trim()&&draft.unit.trim()&&(mode!=='routine'||(steps.length&&steps.every(step=>step.title.trim())));
  return <TrackingDialog title={names[mode]+(creating?' ekle':ui(" düzenle"," edit"))} close={close} disabled={busy}>
    <form className="cadence-editor" onSubmit={e=>{e.preventDefault();if(valid&&!busy)save()}}
      onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();e.currentTarget.requestSubmit()}}}>
      <fieldset disabled={busy} className="tr-fields">
        <label>{ui("Başlık","Title")}<input data-title required maxLength={200} value={draft.title} onChange={e=>update({title:e.target.value})}/></label>
        {creating&&!draft.title&&!steps.length&&<div className="tr-line tr-options">
          <small>Örnekler</small>{ideas[mode].map(idea=><button key={idea.title} type="button" onClick={()=>update({
            title:idea.title,target:idea.target??1,unit:idea.unit??'kez',steps:(idea.steps??[]).map(title=>({title,id:freshId()}))
          })}>{idea.title}</button>)}
        </div>}
        {mode==='habit'&&<div className="tr-two">
          <label>Günlük hedef<input type="number" min={1} max={10000} required value={draft.target||''} onChange={e=>update({target:Number(e.target.value)})}/></label>
          <label>{ui("Birim","Unit")}<input required maxLength={40} value={draft.unit} onChange={e=>update({unit:e.target.value})}/></label>
        </div>}
        {mode==='routine'&&<div className="tr-steps">
          {steps.map((s,i)=><div className="tr-line" key={s.id}>
            <small>{i+1}</small><input required aria-label="Rutin adımı" maxLength={200} value={s.title} onChange={e=>update({steps:steps.map(v=>v.id===s.id?{...v,title:e.target.value}:v)})}/>
            <button type="button" className="tr-icon" disabled={!i} aria-label="Adımı yukarı taşı" onClick={()=>move(i,-1)}><ChevronUp size={16}/></button>
            <button type="button" className="tr-icon" disabled={i===steps.length-1} aria-label="Adımı aşağı taşı" onClick={()=>move(i,1)}><ChevronDown size={16}/></button>
            <button type="button" className="tr-icon" aria-label={ui("Adımı kaldır","Remove step")} onClick={()=>update({steps:steps.filter(v=>v.id!==s.id)})}><X size={16}/></button>
          </div>)}
          <button type="button" className="text-button" disabled={steps.length>=30} onClick={()=>update({steps:[...steps,{id:freshId(),title:''}]})}><Plus size={15}/> {ui("Adım ekle","Add step")}</button>
          {!creating&&<small>Önceki günlerde kaydettiğin adımlar korunur.</small>}
        </div>}
        <div className="tr-two">
          <label>{ui("Başlangıç","Start")}<TemporalField type="date" required value={draft.startDate} onChange={e=>update({startDate:e.target.value})}/></label>
          <label>{ui("Tekrar","Repeat")}<select aria-label={ui("Tekrar","Repeat")} value={r.frequency} onChange={e=>{
            const frequency=e.target.value as Recurrence['frequency'];
            repeat({frequency,weekdays:[],interval:1,...(frequency==='none'?{until:null,count:null}:{})})
          }}>{Object.entries(frequencies).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        </div>
        {r.frequency==='weekly'&&<div className="tr-options">
          <div className="tr-line">{weekdays.map((name,i)=><button key={name} type="button" aria-pressed={r.weekdays.includes(i+1)}
            onClick={()=>repeat({weekdays:r.weekdays.includes(i+1)?r.weekdays.filter(n=>n!==i+1):[...r.weekdays,i+1]})}>{name}</button>)}</div>
          <div className="tr-line"><button type="button" onClick={()=>repeat({weekdays:[1,2,3,4,5]})}>{ui("Hafta içi","Weekdays")}</button>
            <button type="button" onClick={()=>repeat({weekdays:[6,7]})}>{ui("Hafta sonu","Weekend")}</button>
            {!r.weekdays.length&&<small>Başlangıcın olduğu gün tekrarlanır.</small>}</div>
        </div>}
        <details open={r.interval>1||!!r.until||!!r.count||draft.paused}>
          <summary>Program ayrıntıları</summary>
          {r.frequency!=='none'&&<>
            <label>Tekrar aralığı ({{daily:ui("gün","days"),weekly:'hafta',monthly:'ay',yearly:ui("yıl","years")}[r.frequency]})<input required type="number" min={1} max={99} value={r.interval||''} onChange={e=>repeat({interval:Number(e.target.value)})}/></label>
            <div className="tr-two">
              <label>{ui("Son tarih","Due date")}<TemporalField type="date" min={draft.startDate} value={r.until??''} onChange={e=>repeat({until:e.target.value||null})}/></label>
              <label>{ui("Tekrar sınırı","Repeat limit")}<input type="number" min={1} max={2000} placeholder={ui("Sınırsız","Unlimited")} value={r.count??''} onChange={e=>repeat({count:e.target.value?Number(e.target.value):null})}/></label>
            </div>
          </>}
          <label>{ui("Saat dilimi","Time zone")}<input list="cadence-zones" required value={draft.timeZone} onChange={e=>update({timeZone:e.target.value})}/></label>
          <datalist id="cadence-zones">{zones().filter(v=>v!=='floating').map(v=><option key={v}>{v}</option>)}</datalist>
          <label className="tr-checkbox"><input type="checkbox" checked={draft.paused} onChange={e=>update({paused:e.target.checked})}/> {ui("Duraklat","Pause")}</label>
        </details>
        <details open={!!draft.details}><summary>{ui("Açıklama","Description")}</summary><textarea aria-label={ui("Açıklama","Description")} maxLength={5000} value={draft.details} onChange={e=>update({details:e.target.value})}/></details>
 <details><summary>{draft.goalId?'Bağlı hedef':'Hedefe bağla'}</summary>{draft.goalId?<div className="work-actions"><button type="button" className="text-button" onClick={()=>openRecord({kind:'goal',id:draft.goalId!})}>Bağlı hedefi aç</button><button type="button" className="text-button" onClick={()=>update({goalId:null})}>{ui("Bağı kaldır","Unlink")}</button></div>:<Picker owner={owner} kind="goal" exclude="" onPick={v=>update({goalId:v.id})}/>}<small>Katkılar hedef ekranında görünür. Hedefin yüzdesi kendi seçtiğin ilerleme kaynağından hesaplanır.</small></details>
 {draft.mode==='task'&&<details><summary>Görevlerin projesi</summary>{draft.projectId?<div className="work-actions"><button type="button" className="text-button" onClick={()=>openRecord({kind:'project',id:draft.projectId!})}>Projeyi aç</button><button type="button" className="text-button" onClick={()=>update({projectId:null})}>{ui("Bağı kaldır","Unlink")}</button></div>:<Picker owner={owner} kind="project" exclude="" onPick={v=>update({projectId:v.id})}/>}<small>Oluşturulmuş görevler sonradan kuralı değiştirince değişmez. Aynı gün için silinen görev yeniden üretilmez.</small></details>}
      </fieldset>
      {error&&<p role="alert" className="workspace-error">{error}</p>}
      <footer className="tr-line"><button type="button" disabled={busy} className="text-button" onClick={close}>{ui("Vazgeç","Cancel")}</button>
        <button className="primary-button" disabled={busy||!valid}>{busy?'Kaydediliyor…':'Planı kaydet'}</button></footer>
    </form>
  </TrackingDialog>
}
