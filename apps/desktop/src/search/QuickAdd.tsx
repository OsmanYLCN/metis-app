import {dateLocale,ui} from '../ui/language';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft, Check, Inbox, Plus, Sparkles, X} from 'lucide-react';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction} from '../ui/Interactions';
import type {TaskOwner,TaskPriority} from '../tasks/client';
import type {NoteRecord} from '../notes/client';
import type {Recurrence} from '../planning/client';
import {captureTypes,type CaptureKind} from '../dashboard/preferences';
import {cents,money,today} from '../finance/money';
import {parseCapture,normalizeAmount} from './captureText';
import {archiveSource,commitCapture,newId,readSource,type Receipt} from './captureStore';
import {CaptureInbox,RepeatFields,SpendingAccount,frequencies} from './CaptureFields';
import './capture.css';

type Source={note:NoteRecord;at:Date};
type Overrides={name:string;date:string;start:string;end:string;amount:string;rule:Recurrence;url:string};
const kinds=(Object.keys(captureTypes) as CaptureKind[]).filter(k=>k!=='inbox');
const message=(e:unknown)=>e instanceof Error?e.message:ui("İşlem tamamlanamadı. Tekrar dene.","Could not complete the action. Try again.");
function amountLabel(value:string){
  try{return money(cents(normalizeAmount(value)))}catch{return ui("Tutarı kontrol et","Check the amount")}
}

export function QuickAdd({owner,initial,onClose,navigate,saved}:{
 owner:TaskOwner|null;initial:CaptureKind;onClose:()=>void;navigate:(route:string)=>void;saved:()=>void;
}){
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null);
 const [kind,setKind]=useState(initial),[raw,setRaw]=useState(''),[body,setBody]=useState('');
 const [source,setSource]=useState<Source>(),[over,setOver]=useState<Partial<Overrides>>({});
 const [smart,setSmart]=useState(true),[priority,setPriority]=useState<TaskPriority>(0),[pinned,setPinned]=useState(false);
 const [category,setCategory]=useState(ui("Diğer","Other")),[accountId,setAccount]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<Receipt>();
 const lock=useRef(false),alive=useRef(true),request=useRef('');
 const inbox=kind==='inbox',timed=kind==='event'||kind==='reminder';
 const [writtenAt,setWrittenAt]=useState(()=>new Date());
 const detected=useMemo(()=>parseCapture(smart?raw:'',kind,source?.at??writtenAt),[raw,kind,smart,source,writtenAt]);
 const name=over.name??(detected.matched?detected.title:raw.trim());
 const date=over.date??(detected.date||(timed||kind==='expense'?today():''));
 const start=over.start??detected.start,end=over.end??detected.end;
 const amount=over.amount??detected.amount,url=over.url??detected.url;
 const rule=over.rule??{frequency:detected.frequency,interval:detected.interval,weekdays:detected.weekdays,until:null,count:null};
 const dirty=!!(raw!==(source?.note.payload.title??'')||body!==(source?.note.payload.body??'')||
   priority||pinned!==(source?.note.payload.pinned??false)||accountId||category!==ui("Diğer","Other")||Object.keys(over).length);
 const suggestion=detected.suggested;
 const offer=!inbox&&smart&&suggestion!=='task'&&kind!==suggestion&&!(timed&&suggestion==='reminder');
 const preview=[captureTypes[kind],name,(timed||['task','goal','expense'].includes(kind))&&date&&
   new Date(date+'T12:00:00').toLocaleDateString(dateLocale,{day:'numeric',month:'long',year:'numeric'}),
   timed&&start&&(start+(end?' – '+end:'')),timed&&rule.frequency!=='none'&&frequencies[rule.frequency],
   kind==='expense'&&amount&&amountLabel(amount)].filter(Boolean).join(' · ');

 useEffect(()=>{
   alive.current=true;
   const previous=document.activeElement as HTMLElement|null;
   dialog.current?.showModal();input.current?.focus();
   return()=>{alive.current=false;if(previous?.isConnected)previous.focus()};
 },[]);
 async function discard(){return !lock.current&&(!dirty||await confirmAction(ui("Kaydedilmemiş değişiklikler silinsin mi?","Discard unsaved changes?"),ui("Kaydetmeden devam et","Continue without saving")))}
 async function close(){if(await discard())onClose()}
 function focus(){requestAnimationFrame(()=>{input.current?.focus();dialog.current?.scrollTo(0,0)})}
 function reset(next:CaptureKind,item?:Source){
   setKind(next);setSource(item);setRaw(item?.note.payload.title??'');setBody(item?.note.payload.body??'');
   setOver({});setPriority(0);setPinned(item?.note.payload.pinned??false);setSmart(true);
   setCategory(ui("Diğer","Other"));setAccount('');setResult(undefined);setError('');request.current='';focus();
 }
 function switchKind(next:CaptureKind){
   if(kind===next||busy)return;
   setKind(next);setResult(undefined);setError('');
   // Keep the original text and explicit edits when comparing destinations.
   if(next==='inbox'){setOver({});setSmart(true)}
 }
 async function run(fn:()=>Promise<void>){
   if(lock.current)return;
   lock.current=true;setBusy(true);setError('');
   try{await fn()}catch(e){if(alive.current)setError(message(e))}
   finally{lock.current=false;if(alive.current)setBusy(false)}
 }
 async function convert(id:string,stamp:string){
   if(!owner||!await discard())return;
   await run(async()=>{
     const note=await readSource(owner,id);
     if(!alive.current)return;
     const at=Number.isFinite(Date.parse(stamp))?new Date(stamp):new Date();
     const guess=parseCapture(note.payload.title,'task',at).suggested;
     reset(guess==='task'&&note.payload.body?'note':guess,{note,at});
   });
 }
 async function save(){
   if(!owner||lock.current)return;
   if(kind==='task'&&body!==(source?.note.payload.body??'')&&!await confirmAction(ui("Görevde içerik alanı yok. Yalnızca başlık, son tarih ve öncelik kaydedilsin mi?","Tasks have no body field. Save just the title, due date and priority?"),ui("Görevi kaydet","Save task")))return;
   if(detected.warning){setError(detected.warning+ui(" Metni düzelt veya otomatik algılamayı kapat."," Edit the text or disable automatic detection."));return}
   const pending=result?.pending;
   if(pending){setError(ui("Önce bekleyen arşivleme işlemini tamamla.","Finish archiving first."));return}
   await run(async()=>{
     const receipt=await commitCapture(owner,request.current||=newId(),{
       kind,title:name,body,date,start,end,priority,pinned,recurrence:rule,amount,category,accountId,url
     },source?.note);
     if(!alive.current)return;
     reset(source?'inbox':kind);setResult(receipt);saved();
   });
 }
 function update(fields:Partial<Overrides>){setOver({...over,...fields});setError('')}
 return <dialog className="global-search quick-add" ref={dialog} aria-labelledby="quick-title" onCancel={e=>{e.preventDefault();void close()}}>
   <div className="section-heading">
     <h2 id="quick-title">{inbox?<Inbox size={18}/>:<Plus size={18}/>}{inbox?ui("Gelen kutusu","Inbox"):source?ui("Kaydı dönüştür","Convert item"):ui("Hızlı ekle","Quick add")}</h2>
     <div className="capture-actions">
       <button className="text-button" disabled={busy||!!result?.pending} onClick={async()=>{
         if(source){if(await discard())reset('inbox')}
         else switchKind(inbox?'task':'inbox');
       }}>{source?<><ArrowLeft size={15}/>{ui("Kutuya dön","Back to inbox")}</>:inbox?<><Plus size={15}/>{ui("Hızlı ekle","Quick add")}</>:<><Inbox size={15}/>{ui("Gelen kutusu","Inbox")}</>}</button>
       <button className="icon-button" disabled={busy} aria-label={ui("Hızlı eklemeyi kapat","Close quick add")} onClick={close}><X size={17}/></button>
     </div>
   </div>
   {!owner?<><p>{ui("Kayıt oluşturmak için Windows uygulamasında oturum aç.","Sign in to the Windows app to create items.")}</p><button className="primary-button" onClick={()=>navigate('Settings:account')}>{ui("Hesabıma git","My account")}</button></>:
   <form data-workspace-dirty={dirty||busy} aria-busy={busy} onSubmit={e=>{e.preventDefault();void save()}}>
    <fieldset disabled={busy||!!result?.pending}>
     {!inbox&&<div className="search-kinds" role="group" aria-label={ui("Kayıt türü","Item type")}>{kinds.map(k=>
       <button type="button" key={k} aria-pressed={kind===k} onClick={()=>switchKind(k)}>{captureTypes[k]}</button>)}</div>}
     <label>{inbox?ui("Aklında ne var?","What’s on your mind?"):ui("Başlık","Title")}
       <input ref={input} required={kind!=='link'} maxLength={inbox?200:4096}
         placeholder={inbox?ui("Bir fikir, bağlantı veya daha sonra planlayacağın bir iş","An idea, link or task to plan later"):kind==='expense'?ui('Dün market 320,50 TL','Yesterday groceries 320.50 TL'):kind==='link'?ui("Adres veya kısa bir başlık","Address or short title"):ui('Yarın saat 14:30 diş randevusu','Tomorrow at 14:30 dentist')}
         value={raw} onChange={e=>{setRaw(e.target.value);setWrittenAt(new Date());setResult(undefined);setError('')}}/>
     </label>
     {inbox?<small>{ui("Notlar’daki Gelen kutusu koleksiyonuna eklenir. Türünü ve tarihini daha sonra seçebilirsin.","Added to the Inbox collection in Notes. Choose the type and date later.")}</small>:<>
       <div className="capture-smart">
         <button type="button" aria-pressed={smart} onClick={()=>{setSmart(!smart);setOver({});setError('')}}>
           <Sparkles size={14}/> {smart?ui("Otomatik algılama açık","Automatic detection on"):ui("Otomatik algılama kapalı","Automatic detection off")}
         </button>
         {offer&&<button type="button" onClick={()=>switchKind(suggestion)}>{captureTypes[suggestion]} {ui("olarak düzenle →","edit as →")}</button>}
         {!!Object.keys(over).length&&<button type="button" onClick={()=>{setOver({});setError('')}}>{ui("Metinden yeniden al","Read text again")}</button>}
       </div>
       {(detected.matched||over.name!==undefined)&&<label>{ui("Kaydedilecek ad","Name to save")}
         <input maxLength={200} required value={name} onChange={e=>update({name:e.target.value})}/>
       </label>}
       {kind==='link'&&<label>{ui("Web adresi","Web address")}<input type="url" required maxLength={4096} placeholder="https://" value={url} onChange={e=>update({url:e.target.value})}/></label>}
       {kind==='expense'&&<div className="quick-fields">
         <label>{ui("Tutar (₺)","Amount (₺)")}<input inputMode="decimal" required maxLength={18} value={amount} placeholder="0,00" onChange={e=>update({amount:e.target.value})}/></label>
         <label>{ui("Kategori","Category")}<input required maxLength={60} value={category} onChange={e=>setCategory(e.target.value)}/></label>
       </div>}
     </>}
     {kind!=='task'&&<label>{kind==='expense'?ui("Açıklama","Description"):ui("İçerik","Content")}<textarea rows={inbox?2:3}
       value={body} maxLength={timed?5000:kind==='goal'?10000:kind==='expense'?2000:20000} onChange={e=>setBody(e.target.value)}/></label>}
     {kind==='task'&&body&&<small>{ui("Göreve yalnızca başlık, tarih ve öncelik aktarılır.","Only the title, date and priority transfer to a task.")} {source?ui("İçerik arşivlenen notta kalır.","The content stays in the archived note."):ui("İçerik bu görevde kaydedilmez.","Content is not saved with this task.")}</small>}
     {!inbox&&<>
       <div className="quick-fields">
         {(timed||kind==='goal'||kind==='expense'||kind==='task')&&<label>{timed?ui("Etkinlik günü","Event day"):kind==='goal'?ui("Hedef tarihi","Target date"):kind==='expense'?ui("Harcama tarihi","Expense date"):ui("Son tarih","Due date")}
           <TemporalField type="date" required={timed||kind==='expense'} min="0001-01-01" max="9999-12-31" value={date} onChange={e=>update({date:e.target.value})}/></label>}
         {kind==='task'&&<label>{ui("Öncelik","Priority")}<select value={priority} onChange={e=>setPriority(Number(e.target.value) as TaskPriority)}>
           {['Normal',ui("Düşük","Low"),ui("Yüksek","High"),ui("Kritik","Critical")].map((v,i)=><option key={i} value={i}>{v}</option>)}</select></label>}
         {timed&&<>
           <label>{kind==='reminder'?ui("Hatırlatma saati","Reminder time"):ui("Başlangıç","Start")}<TemporalField type="time" required={kind==='reminder'} value={start} onChange={e=>update({start:e.target.value})}/></label>
           <label>{ui("Bitiş","End")}<TemporalField type="time" value={end} onChange={e=>update({end:e.target.value})}/></label>
         </>}
         {kind==='expense'&&<SpendingAccount owner={owner} date={date} value={accountId} change={setAccount}/>}
         {(kind==='note'||kind==='link')&&<label className="workspace-check"><input type="checkbox" checked={pinned} onChange={e=>setPinned(e.target.checked)}/> {ui("Notu sabitle","Pin note")}</label>}
       </div>
       {!timed&&smart&&(detected.start||detected.frequency!=='none')&&kind==='task'&&<small>{ui("Saat ve tekrar görev başlığında kalır. Bildirim almak için Hatırlatma’yı seç.","Time and recurrence stay in the task title. Choose Reminder for notifications.")}</small>}
       {timed&&<RepeatFields rule={rule} date={date} change={rule=>update({rule})}/>}
       {kind==='reminder'&&<small>{ui("Hatırlatma takvime eklenir. Windows uyarıları için Metis açık ve bildirimler etkin olmalı. Sessiz saatler geçerlidir.","Reminders appear on your calendar. Keep Metis open with notifications enabled for Windows alerts. Quiet hours apply.")}</small>}
       {kind==='link'&&<small>{ui("Notlar → Bağlantılar koleksiyonuna kaydedilir.","Saved to the Links collection in Notes.")}</small>}
       {source&&kind!=='note'&&kind!=='link'&&<small>{ui("Kaydettikten sonra kaynak not arşive taşınır.","The source note will be archived after saving.")}</small>}
       {raw&&<div className="capture-preview"><strong>{ui("Ön izleme","Preview")}</strong><span>{preview}</span></div>}
       {detected.warning&&!error&&<p role="alert">{detected.warning}</p>}
     </>}
     <div className="quick-buttons">
       <button type="button" className="secondary-button" onClick={close}>{ui("Kapat","Close")}</button>
       <button type="submit" className="primary-button" disabled={!name.trim()}>{busy?ui("İşleniyor…","Processing…"):inbox?ui("Kutuya ekle","Add to inbox"):source?ui("Dönüştür ve kaydet","Convert and save"):ui("Kaydet","Save")}</button>
     </div>
    </fieldset>
    {error&&<p role="alert">{error}</p>}
    {result&&<div className="quick-receipt" role="status"><Check size={15}/> {result.label} {ui("kaydedildi.","saved.")} <button type="button" className="text-button" onClick={()=>navigate(result.route)}>{ui("Kaydı aç →","Open record →")}</button>
      {result.pending&&<p>{ui("Kaynak not arşivlenemedi. Yeni kayıt oluşturuldu.","Item created but the source note could not be archived.")} <button type="button" className="text-button" disabled={busy} onClick={()=>run(async()=>{
        await archiveSource(owner,result.pending!);setResult({...result,pending:undefined});
      })}>{ui("Yalnızca arşivlemeyi dene","Retry archiving only")}</button></p>}
    </div>}
    {inbox&&!result?.pending&&<fieldset disabled={busy} onKeyDown={e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault()}}>
      <CaptureInbox key={result?.route} owner={owner} open={convert} view={id=>navigate('Notes:record:'+id)}/>
    </fieldset>}
   </form>}
 </dialog>;
}
