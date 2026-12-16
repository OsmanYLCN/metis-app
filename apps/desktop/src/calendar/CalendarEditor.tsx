import {RecordLinks} from './CalendarTools';
import {layerId,type Settings} from './layers';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction} from '../ui/Interactions';
import {useEffect,useRef,useState} from 'react';
import {Trash2,X} from 'lucide-react';
import {EventPlanning} from '../planning/EventPlanning';
import {defaultPlan,deviceZone,type EventPlan} from '../planning/client';
import type {TaskOwner} from '../tasks/client';
import {createEvent,deleteEvent,eventOverlaps,saveEvent,type CalendarEvent,type EventDraft} from './client';
import {label,minutes,repeating,toTime} from './calendarModel';

export type EditorState={base?:CalendarEvent;occurrence?:CalendarEvent;draft:EventDraft;id:string;layer?:string};
export const draftOf=(event:CalendarEvent):EventDraft=>({
  title:event.title,details:event.details,eventDate:event.eventDate,startTime:event.startTime,endTime:event.endTime,
  plan:event.plan??defaultPlan()
});
export const finishAt=(start:string,duration=60)=>toTime(Math.min(1439,minutes(start)+duration));

export function CalendarEditor({owner,editor,close,updated,onTask,settings,assign}:{
  owner:TaskOwner;settings:Settings;assign:(id:string,value:string)=>void;editor:EditorState;close:()=>void;updated:(date?:string)=>void;onTask:(id:string)=>void;
}){
  const {base,occurrence}=editor;
  const initialLayer=editor.layer??layerId(settings,editor.id);
  const [layer,setLayer]=useState(initialLayer);
  const [draft,setDraft]=useState(editor.draft);
  const plan=draft.plan!;
  const dialog=useRef<HTMLDialogElement>(null);
  const [busy,setBusy]=useState(false),[deleting,setDeleting]=useState(false),[error,setError]=useState('');
  const [overlap,setOverlap]=useState('');
  const [time,setTime]=useState(!!draft.startTime);
  const date=occurrence?.occurrenceDate??base?.eventDate;
  const special=base?.plan?.exceptions.find(ex=>ex.date===date);
  const [move,setMove]=useState(special?.movedDate??date??'');
  const dirty=layer!==initialLayer||JSON.stringify(draft)!==JSON.stringify(editor.draft);
  const moving=move!==(special?.movedDate??date??'');
  const changed=dirty||moving||time!==!!editor.draft.startTime;
  const series=base&&repeating(base);
  const {startTime:start,endTime:end,eventDate:day}=draft;
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  useEffect(()=>{
    setOverlap('');
    if(!day||!start||!end||start>=end)return;
    let live=true;
    const timer=setTimeout(()=>eventOverlaps(owner,base?.id??'',draft)
      .then(n=>{if(live&&n)setOverlap(n+' etkinlikle saat çakışıyor. Yine de kaydedebilirsin.')})
      .catch(()=>{if(live)setOverlap('Saat çakışması kontrol edilemedi.')}),220);
    return ()=>{live=false;clearTimeout(timer)};
  },[owner.projectRef,owner.userId,base?.id,start,end,day,plan.timeZone]);
  async function discard(){
    return !busy&&(!changed||await confirmAction('Kaydedilmemiş değişikliklerden vazgeçilsin mi?','Kaydetmeden devam et'));
  }
  async function cancel(){if(await discard())close()}
  function setPlan(next:EventPlan){
    const block=next.category==='block';
    const timed=block||next.category==='reminder';
    const startTime=timed?start||'09:00':start;
    if(timed)setTime(true);
    setDraft({...draft,plan:next,startTime,endTime:block?end||finishAt(startTime!):end});
  }
  async function run(action:()=>Promise<string|undefined>){
    if(busy)return;
    setBusy(true);setError('');
    try{updated(await action())}
    catch(e){setError(e instanceof Error?e.message:'İşlem tamamlanamadı.');setBusy(false)}
  }
  async function save(){
    if(!draft.title.trim()||busy||deleting)return;
    if(moving&&series&&occurrence){
      if(!move||dirty){setError('Tek tarihi taşımak için seri değişikliklerini geri al ve yeni tarihi seç.');return}
      changeOccurrence(false);return;
    }
    if(end&&start&&end<=start){setError('Bitiş saati başlangıçtan sonra olmalı.');return}
    if(plan.recurrence.until&&plan.recurrence.until<day){setError('Tekrar bitişi etkinlikten önce olamaz.');return}
    if(base?.plan?.exceptions.length&&!plan.exceptions.length&&
      !await confirmAction('Serideki özel tarihler kaldırılacak. Devam edilsin mi?','Tarihleri kaldır'))return;
    void run(async()=>{
      const next={...draft,title:draft.title.trim()};
      const result=base?await saveEvent(owner,base,next):await createEvent(owner,editor.id,next);
      if(layer!==layerId(settings,result.id))assign(result.id,layer);
      return !base||result.eventDate!==base.eventDate?result.eventDate:undefined;
    });
  }
  function changeOccurrence(cancelled:boolean){
    if(!base||!date||dirty||!base.plan)return;
    const exception={date,cancelled,movedDate:cancelled?date:move,
      startTime:special?special.startTime:base.startTime,endTime:special?special.endTime:base.endTime};
    void run(async()=>{
      await saveEvent(owner,base,{...draft,plan:{...plan,exceptions:[...plan.exceptions.filter(e=>e.date!==date),exception]}});
      return cancelled?undefined:move;
    });
  }
  return <dialog className="cal-dialog" ref={dialog} aria-labelledby="cal-title" onCancel={e=>{e.preventDefault();cancel()}}>
    <form data-workspace-dirty={changed} onSubmit={e=>{e.preventDefault();save()}}
      onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();e.currentTarget.requestSubmit()}}}>
      <header><h2 id="cal-title">{!base?'Yeni etkinlik':series?'Seriyi düzenle':'Etkinliği düzenle'}</h2>
        <button className="cal-icon" type="button" disabled={busy} onClick={cancel} aria-label="Kapat"><X size={18}/></button>
      </header>
      <fieldset disabled={busy||deleting} className="cal-fields">
        <input autoFocus className="cal-title-input" aria-label="Başlık" placeholder="Etkinlik adı" required maxLength={200}
          value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/>
        <div className="cal-pair"><label>Tarih<TemporalField type="date" required value={day} min="1900-01-01" max="9998-12-31"
          onChange={e=>setDraft({...draft,eventDate:e.target.value,plan:{...plan,exceptions:[]}})}/></label>
          <label className="cal-all"><input type="checkbox" checked={!time} disabled={plan.category!=='event'} onChange={e=>{
            setTime(!e.target.checked);
            setDraft({...draft,startTime:e.target.checked?null:'09:00',endTime:e.target.checked?null:'10:00'});
          }}/> Tüm gün</label></div>
        {time&&<>
          <div className="cal-pair">
            <label>Başlangıç<TemporalField type="time" required value={start??''} onChange={e=>{
              const next=e.target.value;
              const duration=start&&end&&end>start?minutes(end)-minutes(start):60;
              setDraft({...draft,startTime:next||null,endTime:next&&(end||plan.category==='block')?finishAt(next,duration):null});
            }}/></label>
            <label>Bitiş<TemporalField type="time" required={plan.category==='block'} disabled={!start} value={end??''}
              onChange={e=>setDraft({...draft,endTime:e.target.value||null})}/></label>
          </div>
          {start&&<div className="cal-durations">{[15,30,60,90].map(n=>
            <button key={n} type="button" disabled={minutes(start)+n>=1440} aria-pressed={!!end&&minutes(end)-minutes(start)===n}
              onClick={()=>setDraft({...draft,endTime:finishAt(start,n)})}>{n===60?'1 saat':n+' dk'}</button>)}</div>}
          {overlap&&<small role="status">{overlap}</small>}
        </>}
        <label>Takvim<select value={layer} onChange={e=>setLayer(e.target.value)}>{settings.layers.filter(l=>l.id!=="holiday").map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        {base&&<RecordLinks owner={owner} id={base.id}/>}
        <EventPlanning owner={owner} disabled={busy} plan={plan} onChange={setPlan}/>
        {plan.taskId&&<button className="text-button" type="button" onClick={async ()=>{if(await discard()){close();onTask(plan.taskId!)}}}>Bağlı görevi aç ↗</button>}
        <details open={!!editor.draft.details}><summary>Not {draft.details&&'· '+draft.details.length}</summary>
          <textarea aria-label="Not" rows={3} maxLength={5000} value={draft.details} onChange={e=>setDraft({...draft,details:e.target.value})}/></details>
        {series&&occurrence&&dirty&&<small>Kaydettiğinde değişiklik tüm seriye uygulanır.</small>}
        {series&&occurrence&&date&&<fieldset className="cal-single" disabled={dirty||busy}>
          <legend>Yalnızca {label(date,{day:'numeric',month:'long',year:'numeric'})}</legend>
          <label>Yeni tarih · {plan.timeZone==='floating'?deviceZone():plan.timeZone}
            <TemporalField type="date" value={move} onChange={e=>setMove(e.target.value)}/></label>
          <div>
          {moving&&<button type="button" className="text-button" onClick={()=>setMove(special?.movedDate??date)}>Taşımaktan vazgeç</button>}
          <button className="text-button" type="button" disabled={moving} onClick={()=>changeOccurrence(true)}>Bu tekrarı atla</button></div>
        </fieldset>}
      </fieldset>
      {error&&<p role="alert">{error}</p>}
      <footer>{deleting&&base?<><span>{series?'Tüm seri silinsin mi?':'Etkinlik silinsin mi?'}</span>
        <button type="button" className="text-button" disabled={busy} onClick={()=>setDeleting(false)}>İptal</button>
        <button className="primary-button" type="button" disabled={busy} onClick={()=>void run(async()=>{await deleteEvent(owner,base);return undefined})}>Evet, sil</button>
      </>:<>
        {base&&<button type="button" className="cal-icon" title={series?'Seriyi sil':'Etkinliği sil'} aria-label={series?'Seriyi sil':'Etkinliği sil'} disabled={busy}
          onClick={()=>setDeleting(true)}><Trash2 size={17}/></button>}
        <button type="button" className="text-button" disabled={busy} onClick={cancel}>Vazgeç</button>
        <button className="primary-button" title="Ctrl+S" disabled={busy||!draft.title.trim()}>{busy?'Kaydediliyor…':moving?'Tarihi taşı':'Kaydet'}</button>
      </>}</footer>
    </form>
  </dialog>
}
