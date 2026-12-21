import {language,ui} from '../ui/language';
import {remember} from '../search/library';
import {openTemporalPicker} from '../ui/TemporalField';
import {confirmAction} from '../ui/Interactions';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {Plus,Repeat2,ChevronLeft,ChevronRight,Search,CalendarDays,RefreshCw} from 'lucide-react';
import {loginStore} from '../identity/login';import {loginSettings} from '../identity/config';
import type {TaskOwner} from '../tasks/client';
import {freshId} from '../work/client';
import {datesFor,label,moveDate} from '../calendar/calendarModel';
import {PracticeRow} from './PracticeRow';
import {PracticeEditor} from './PracticeEditor';
import {Meter,Pages} from './TrackingUI';
import {isDone,names,weekdays} from './trackingModel';
import {call,changed,fresh,list,localDay,runtimeMessage,subscribeRuntime,type Practice,type RecordItem,type Page} from './client';

const message=(e:unknown)=>e instanceof Error?e.message:ui("İşlem tamamlanamadı.","Could not complete the action.");
type PracticeTab={initialMode?:Practice['mode'];onMode?:(mode:string)=>void};
export function CadenceView({initialMode,onMode,onAccount,initialId=''}:PracticeTab&{onAccount:()=>void;initialId?:string}){
 const s=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
 if(!window.__TAURI__||s.phase!=='signedIn'||s.expiresAt<=Date.now()||loginSettings.kind!=='ready')return <section className="empty-state"><h2>{ui("Ritmini kurmak için giriş yap.","Sign in to start tracking.")}</h2><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section>;
 const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:s.userId.toLowerCase()};
 return <CadenceBoard initialMode={initialMode} onMode={onMode} key={owner.projectRef+owner.userId} owner={owner} initialId={initialId}/>;
}
export function CadenceBoard({initialMode='habit',onMode,owner,initialId=''}:PracticeTab&{owner:TaskOwner;initialId?:string}){
 const runtimeStatus=useSyncExternalStore(subscribeRuntime,()=>runtimeMessage(owner));
 const [date,setDate]=useState(localDay),[query,setQuery]=useState(''),[mode,setMode]=useState<Practice['mode']>(initialMode),[offset,setOffset]=useState(0);
 const [page,setPage]=useState<Page|null>(null),[refresh,setRefresh]=useState(0),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [editing,setEditing]=useState<RecordItem|'new'|null>(null),[draft,setDraft]=useState<Practice>(fresh);const newId=useRef('');
 const [history,setHistory]=useState(false),[search,setSearch]=useState(false),[onlyPlanned,setOnlyPlanned]=useState(false);
 const [loadError,setLoadError]=useState('');
 const picker=useRef<HTMLInputElement>(null);
 const blank=()=>({...fresh(),mode,startDate:date});
 const key=JSON.stringify([mode,date,query,offset,onlyPlanned]);
 const [loadedKey,setLoadedKey]=useState('');
 const dirty=!!editing&&JSON.stringify(draft)!==JSON.stringify(editing==='new'?blank():editing.payload);
 useEffect(()=>{
   let live=true;
   setLoading(true);setLoadError('');
   const timer=setTimeout(()=>{
     list(owner,date,query,mode,offset,null,onlyPlanned).then(v=>{
       if(!live)return;
       if(offset&&!v.items.length){setOffset(Math.max(0,offset-50));return}
       setPage(v);setLoadedKey(key);
     }).catch(e=>{if(live){setPage(null);setLoadError(message(e))}}).finally(()=>{if(live)setLoading(false)});
   },query?140:0);
   return()=>{live=false;clearTimeout(timer)}
 },[owner.projectRef,owner.userId,key,refresh]);
 useEffect(()=>{const wake=()=>setRefresh(n=>n+1);window.addEventListener('metis-cadence-changed',wake);window.addEventListener('metis-workspace-updated',wake);window.addEventListener('focus',wake);return()=>{window.removeEventListener('metis-workspace-updated',wake);window.removeEventListener('metis-cadence-changed',wake);window.removeEventListener('focus',wake)}},[]);
 useEffect(()=>{if(!initialId)return;if(initialId==="new"){open("new");return}let alive=true;call<RecordItem>('cadence_get',owner,{id:initialId}).then(v=>{if(alive){setEditing(v);setMode(v.payload.mode);onMode?.(v.payload.mode);setDraft(v.payload)}}).catch(e=>{if(alive)setError(message(e))});return()=>{alive=false}},[owner.projectRef,owner.userId,initialId]);
 async function run(job:()=>Promise<void>){if(busy)return;setBusy(true);setError('');setNotice('');try{await job();setLoading(true);changed()}catch(e){setError(message(e))}finally{setBusy(false)}}
 async function open(v:RecordItem|'new'){if(busy)return;if(dirty&&!await confirmAction(ui("Kaydedilmemiş plan değişiklikleri silinsin mi?","Discard unsaved plan changes?"),ui("Kaydetmeden devam et","Continue without saving")))return;if(v!=='new')remember(owner,'practice',v.id);setEditing(v);setDraft(v==='new'?blank():structuredClone(v.payload));if(v==='new')newId.current=freshId();setError('');setNotice('')}
 const update=(p:Partial<Practice>)=>setDraft(v=>({...v,...p}));
 async function save(){if(!editing)return;const p={...draft,title:draft.title.trim(),unit:draft.unit.trim()};await run(async()=>{await call<RecordItem>('cadence_save',owner,{id:editing==='new'?newId.current:editing.id,digest:editing==='new'?'':editing.digest,payload:p});if(editing==='new'){setOffset(0);setQuery('');setOnlyPlanned(false);setHistory(false);setDate(p.startDate)}setEditing(null);setNotice(ui("Plan kaydedildi.","Plan saved."));});}
 async function check(item:RecordItem,step:string,value:number){const log=item.logs.find(v=>v.payload.stepId===step);await run(async()=>{await call('cadence_check',owner,{id:item.id,day:date,step,value,expected:log?.digest??''})})}
 async function generate(id:string){await run(async()=>{const r=await call<{created:number;skipped:number;blocked:number}>('cadence_generate',owner,{id,day:date,automatic:false});if(r.created)window.dispatchEvent(new Event('metis-workspace-updated'));setNotice((language==="en"?`${r.created} tasks created · ${r.skipped} already created · ${r.blocked} need review.`:`${r.created} görev oluşturuldu · ${r.skipped} daha önce oluşturulmuş · ${r.blocked} kaynak/çakışma kontrolü bekliyor.`))})}
 function selectDate(day:string){
   if(day<'0002-01-01'||day>'9999-12-31'||day.length!==10)return;
   setDate(day);setOffset(0);setNotice('');setError('')
 }
 const rows=loadedKey===key?page?.items??[]:[];
 const planned=rows.filter(v=>v.scheduled&&!v.payload.paused);
 const done=planned.filter(isDone).length;
 const today=localDay();
 const isTask=mode==='task';
 const week=datesFor(date,'week');
 const shift=(n:number)=>selectDate(moveDate(date,'day',n*(history?30:7)));
 const close=async ()=>{if(!busy&&(!dirty||await confirmAction(ui("Kaydedilmemiş değişiklikler silinsin mi?","Discard unsaved changes?"),ui("Kaydetmeden devam et","Continue without saving")))){setEditing(null);setError('')}};
 const filtered=!!query||onlyPlanned;
 const reset=()=>{setOffset(0);setQuery('');setOnlyPlanned(false)};
 const dayLabel=(day:string)=>label(day,{day:'numeric',month:'long',year:'numeric'});
 return <section className="cadence-board" data-workspace-dirty={dirty}>
 <div className="tr-line tr-tools">
   <div className="tr-line tr-date">
     <button className="tr-icon" aria-label={history?ui("Önceki 30 gün","Previous 30 days"):ui("Önceki hafta","Previous week")} onClick={()=>shift(-1)}><ChevronLeft size={17}/></button>
     <button className="tr-date-button" onClick={e=>openTemporalPicker(picker.current,e.currentTarget)}><CalendarDays size={16}/>{history?label(moveDate(date,'day',-29),{day:'numeric',month:'short'})+' – ':''}{dayLabel(date)}</button>
     <input ref={picker} type="date" min="0002-01-01" max="9999-12-31" aria-label={ui("Gün seç","Select day")} value={date} onChange={e=>selectDate(e.target.value)}/>
     <button className="tr-icon" aria-label={history?ui("Sonraki 30 gün","Next 30 days"):ui("Sonraki hafta","Next week")} onClick={()=>shift(1)}><ChevronRight size={17}/></button>
     <button className="text-button" onClick={()=>selectDate(today)}>{ui("Bugün","Today")}</button>
   </div>
   <div className="tr-line tr-right">
     {!isTask&&<div className="tr-line tr-options">
       <button aria-pressed={!history} onClick={()=>setHistory(false)}>{ui("Günlük","Daily")}</button>
       <button aria-pressed={history} onClick={()=>{setHistory(true);setOnlyPlanned(false);setOffset(0)}}>{ui("30 gün","30 days")}</button>
     </div>}
     <button className="tr-icon" aria-label={ui("Plan ara","Search plans")} title={ui("Ara","Search")} aria-expanded={search} onClick={()=>{if(search){setQuery('');setOffset(0)}setSearch(!search)}}><Search size={17}/></button>
     <button className="tr-icon" aria-label={ui("Yenile","Refresh")} title={ui("Yenile","Refresh")} disabled={loading} onClick={()=>setRefresh(n=>n+1)}><RefreshCw size={15}/></button>
     <button className="primary-button" disabled={busy} onClick={()=>open('new')}><Plus size={17}/> {isTask?ui("Tekrar","Repeat"):names[mode]} {ui("ekle","add")}</button>
   </div>
 </div>
 {search&&<input className="tr-search" type="search" autoFocus placeholder={ui("Başlık veya açıklama ara","Search titles or descriptions")} aria-label={ui("Başlık veya açıklama ara","Search titles or descriptions")} maxLength={100} value={query}
   onChange={e=>{setQuery(e.target.value);setOffset(0)}} onKeyDown={e=>{if(e.key==='Escape'){setSearch(false);setQuery('');setOffset(0)}}}/>}
 {!history&&<div className="tr-week">{week.map((day,i)=><button key={day} data-today={day===today} aria-pressed={date===day}
   aria-label={dayLabel(day)} onClick={()=>selectDate(day)}><span>{weekdays[i]}</span><strong>{Number(day.slice(-2))}</strong></button>)}</div>}
 {isTask&&<div className="tr-auto">
   <label className="tr-checkbox"><input type="checkbox" checked={page?.automatic??false} disabled={busy||!page||loading} onChange={e=>{
     const enabled=e.target.checked;void run(async()=>{await call('cadence_auto',owner,{enabled});setNotice(enabled?ui("Otomatik oluşturma açıldı.","Automatic creation enabled."):ui("Otomatik oluşturma kapatıldı.","Automatic creation disabled."))})
   }}/> {ui("Uygulama açıkken bugünün görevlerini otomatik oluştur","Create today’s tasks automatically while Metis is open")}</label>
   <small>{ui("Kaçırdığın görevleri son 90 günden bir tarih seçerek ekleyebilirsin.","Add missed tasks by choosing a date in the last 90 days.")}</small>
 </div>}
 {runtimeStatus&&<p role="status" className="workspace-notice">{runtimeStatus}</p>}
 {(loadError||(!editing&&error))&&<p role="alert" className="workspace-error">{loadError||error}</p>}
 {notice&&<p role="status" className="workspace-notice">{notice}</p>}
 {!history?<div className="tr-line tr-summary">
   <div className="tr-line">{!!planned.length&&<>
     <strong>{date>today?planned.length:done+' / '+planned.length}</strong>
     {page&&page.total>50?'bu sayfada ':''}{date>today?ui("planlandı","planned"):ui("tamamlandı","completed")}
     {date<=today&&<Meter value={done} total={planned.length}/>}
   </>}</div>
   <label className="tr-checkbox"><input type="checkbox" checked={onlyPlanned} onChange={e=>{setOnlyPlanned(e.target.checked);setOffset(0)}}/> {ui("Yalnızca programdakiler","Scheduled only")}</label>
 </div>:<div className="tr-line tr-summary tr-legend">
   <span><i data-level="done"/>{ui("Tamamlandı","Completed")}</span><span><i data-level="some"/>{ui("Kısmen","Partial")}</span><span><i data-level="planned"/>{ui("Bekliyor","Waiting")}</span><span><i data-level="off"/>{ui("Program dışı","Not scheduled")}</span>
 </div>}
 <div aria-busy={loading||busy}>
   {rows.map(item=><PracticeRow key={item.id+date} item={item} date={date} history={history} busy={loading||busy}
     select={day=>{selectDate(day);setHistory(false)}} edit={()=>open(item)}
     check={(step,value)=>void check(item,step,value)} generate={()=>void generate(item.id)}
     pause={()=>void run(async()=>{await call('cadence_save',owner,{id:item.id,digest:item.digest,payload:{...item.payload,paused:!item.payload.paused}})})}/>)}
   {!loading&&!loadError&&!rows.length&&<div className="tr-empty">
     <Repeat2 size={26}/><h3>{filtered?ui("Eşleşen plan yok","No matching plans"):mode==='habit'?ui("İlk alışkanlığını seç","Choose your first habit"):mode==='routine'?ui("Gününü adımlara ayır","Break your day into steps"):ui("Düzenli işlerini planla","Plan recurring work")}</h3>
     {filtered?<button className="text-button" onClick={reset}>{ui("Filtreleri temizle","Clear filters")}</button>:<>
       <p>{mode==='habit'?ui("Bir hedef belirle ve her gün ilerlemeni işaretle.","Set a goal and mark your progress each day."):mode==='routine'?ui("Her gün tekrarladığın işleri tek listede topla.","Keep daily activities together in one list."):ui("Oluşturduğun işler Görevler listene eklenir.","Created tasks appear in Tasks.")}</p>
       <button className="secondary-button" onClick={()=>open('new')}>{ui("Başla","Start")}</button>
     </>}
   </div>}
 </div>
 {page&&<Pages offset={offset} total={page.total} disabled={busy||loading} change={setOffset}/>}
 {editing&&<PracticeEditor draft={draft} owner={owner} update={update} creating={editing==='new'} save={()=>void save()} busy={busy} error={error} close={close}/>}
 </section>
}
