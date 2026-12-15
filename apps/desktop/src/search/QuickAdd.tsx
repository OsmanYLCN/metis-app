import {TemporalField} from '../ui/TemporalField';
import {confirmAction} from '../ui/Interactions';
import {useEffect,useRef,useState} from 'react';
import {X, Plus} from 'lucide-react';
import {createTask,type TaskOwner,type TaskPriority} from '../tasks/client';
import {createEntry} from '../workspace/client';
import {createGoal} from '../goals/client';
import {createEvent} from '../calendar/client';
import {summaryDates} from '../workspace/summary';

import {quickTypes,type QuickKind} from '../dashboard/preferences';
export {quickTypes,type QuickKind};
const destinations={task:'Tasks',note:'Notes',project:'Projects',goal:'Goals',event:'Calendar'};
const newId=()=>crypto.randomUUID().replaceAll('-','');

export function QuickAdd({owner,initial,onClose,navigate,saved}:{
 owner:TaskOwner|null;initial:QuickKind;onClose:()=>void;navigate:(route:string)=>void;saved:()=>void;
}){
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null);
 const [kind,setKind]=useState(initial),[title,setTitle]=useState(''),[body,setBody]=useState('');
 const [date,setDate]=useState(initial==='event'?summaryDates().today:''),[priority,setPriority]=useState<TaskPriority>(0);
 const [start,setStart]=useState(''),[end,setEnd]=useState(''),[pinned,setPinned]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<{label:string;route:string}|null>(null);
 const lock=useRef(false),alive=useRef(true),request=useRef('');
 const dirty=!!(title.trim()||body||priority||start||end||pinned||date&&(kind!=='event'||date!==summaryDates().today));
 useEffect(()=>{
   alive.current=true;
   const previous=document.activeElement as HTMLElement|null;
   dialog.current?.showModal();input.current?.focus();
   return()=>{alive.current=false;if(previous?.isConnected)previous.focus()};
 },[]);
 async function close(){if(!lock.current&&(!dirty||await confirmAction('Hızlı ekleme taslağı silinsin mi?','Taslağı sil')))onClose()}
 function reset(next:QuickKind){
   setKind(next);setBody('');setTitle('');setPriority(0);setPinned(false);setStart('');setEnd('');
   setDate(next==='event'?summaryDates().today:'');setError('');request.current='';
   requestAnimationFrame(()=>input.current?.focus());
 }
 async function save(){
   if(!owner||lock.current||!title.trim())return;
   if(kind==='event'&&(!date||!!start!==!!end||start&&start>=end)){setError('Etkinlik için bir gün ve geçerli bir saat aralığı seç. Tüm gün için iki saati de boş bırak.');return}
   lock.current=true;setBusy(true);setError('');
   const id=request.current ||= newId(),name=title.trim();
   try{
     switch(kind){
       case 'task':await createTask(owner,id,name,{dueDate:date||null,priority});break;
       case 'goal':await createGoal(owner,id,{title:name,description:body,state:'active',progress:0,targetDate:date||null});break;
       case 'event':await createEvent(owner,id,{title:name,details:body,eventDate:date,startTime:start||null,endTime:end||null});break;
       default:await createEntry(owner,kind,id,{title:name,body,state:'active',pinned:kind==='note'&&pinned});
     }
     if(!alive.current)return;
     reset(kind);setResult({label:name,route:destinations[kind]+':record:'+id});saved();
   }catch(e){if(alive.current)setError(e instanceof Error?e.message:'Kayıt oluşturulamadı.')}
   finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 return <dialog className="global-search quick-add" ref={dialog} aria-labelledby="quick-title" onCancel={e=>{e.preventDefault();close()}}>
   <div className="section-heading"><h2 id="quick-title"><Plus size={18}/> Hızlı ekle</h2><button className="icon-button" disabled={busy} aria-label="Hızlı eklemeyi kapat" onClick={close}><X size={17}/></button></div>
   {!owner?<><p>Kayıt oluşturmak için Windows uygulamasında oturum aç.</p><button className="primary-button" onClick={()=>navigate('Settings:account')}>Hesabıma git</button></>:
   <form data-workspace-dirty={dirty||busy} aria-busy={busy} onSubmit={e=>{e.preventDefault();void save()}}>
    <fieldset disabled={busy}>
     <div className="search-kinds">{(Object.keys(quickTypes) as QuickKind[]).map(k=><button type="button" key={k} aria-pressed={kind===k} onClick={async ()=>{
       if(k!==kind&&(!dirty||await confirmAction('Kayıt türünü değiştirip taslağı temizlemek istiyor musun?','Türü değiştir'))){reset(k);setResult(null)}
     }}>{quickTypes[k]}</button>)}</div>
     <label>Başlık<input ref={input} required maxLength={200} placeholder={quickTypes[kind]+' başlığı'} value={title} onChange={e=>setTitle(e.target.value)}/></label>
     {kind!=='task'&&<label>İçerik<textarea rows={4} value={body} maxLength={kind==='event'?5000:kind==='goal'?10000:20000} onChange={e=>setBody(e.target.value)}/></label>}
     <div className="quick-fields">
       {['task','event','goal'].includes(kind)&&<label>{kind==='event'?'Etkinlik günü':kind==='goal'?'Hedef tarihi':'Son tarih'}<TemporalField type="date" required={kind==='event'} min="0001-01-01" max="9999-12-31" value={date} onChange={e=>setDate(e.target.value)}/></label>}
       {kind==='task'&&<label>Öncelik<select value={priority} onChange={e=>setPriority(Number(e.target.value) as TaskPriority)}>{['Normal','Düşük','Yüksek','Kritik'].map((v,i)=><option key={v} value={i}>{v}</option>)}</select></label>}
       {kind==='event'&&<><label>Başlangıç<TemporalField type="time" value={start} onChange={e=>setStart(e.target.value)}/></label><label>Bitiş<TemporalField type="time" value={end} onChange={e=>setEnd(e.target.value)}/></label></>}
       {kind==='note'&&<label className="workspace-check"><input type="checkbox" checked={pinned} onChange={e=>setPinned(e.target.checked)}/> Notu sabitle</label>}
     </div>
     {kind==='event'&&<small>Saatleri boş bırakırsan tüm gün olarak kaydedilir.</small>}
     {error&&<p role="alert">{error}</p>}
     {result&&<div className="quick-receipt" role="status">{result.label} kaydedildi. <button type="button" className="text-button" onClick={()=>navigate(result.route)}>Kaydı aç →</button></div>}
     <div className="quick-buttons"><button type="button" className="secondary-button" onClick={close}>Kapat</button><button type="submit" className="primary-button" disabled={!title.trim()}>{busy?'Kaydediliyor…':'Kaydet'}</button></div>
    </fieldset>
   </form>}
 </dialog>;
}
