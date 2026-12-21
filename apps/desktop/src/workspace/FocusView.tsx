import {dateLocale,ui} from '../ui/language';
import {useEffect,useRef,useState} from 'react';
import {confirmAction,notify,notifyError} from '../ui/Interactions';
import type {TaskOwner,Task} from '../tasks/client';
import type {Entry} from './client';
import {freshId} from '../work/client';
import {day,duration,logs,modes,projectsFor,tasksFor,total,type Log} from './time';
import './productivity.css';

type Clock={entry:Log;start:number;elapsed:number;limit:number;rest:boolean;breakSeconds?:number};
function restore(key:string):Clock|null{
 try{
  const c=JSON.parse(localStorage.getItem(key)||'null');
  if(c?.entry?.id&&typeof c.entry.label==='string'&&Number.isFinite(c.start)&&Number.isFinite(c.elapsed)&&c.limit>0&&c.limit<=86400)return c;
 }catch{/* Start idle when storage isn't available. */}
 return null;
}
const elapsed=(c:Clock,now:number)=>Math.min(c.limit,c.elapsed+(c.start?Math.max(0,now-c.start):0)/1000);
type Props={owner:TaskOwner;visible:boolean;project:string;open:()=>void};
export function FocusView({owner,visible,project,open}:Props){
 const key='metis.clock.'+owner.projectRef+'.'+owner.userId;
 const [clock,setClock]=useState(()=>restore(key)),[now,tick]=useState(Date.now);
 const [mode,setMode]=useState<Log['mode']>('focus'),[minutes,setMinutes]=useState(25),[pause,setPause]=useState(5);
 const [pid,setPid]=useState(project),[tid,setTid]=useState(''),[label,setLabel]=useState(''),[date,setDate]=useState(day());
 const [tasks,setTasks]=useState<Task[]>([]),[projects,setProjects]=useState<Entry[]>([]),[items,setItems]=useState<Log[]>([]);
 const [full,setFull]=useState(false),[failed,setFailed]=useState(false),[busy,setBusy]=useState(false),[limit,setLimit]=useState(10);
 const [weeksAgo,setWeeksAgo]=useState(0);
 const current=useRef(clock),logVersion=useRef(0);
 const saving=useRef(false),generation=useRef(0);
 function change(c:Clock|null){
  current.current=c;setClock(c);tick(Date.now());setFailed(false);
  try{if(c)localStorage.setItem(key,JSON.stringify(c));else localStorage.removeItem(key)}
  catch{notifyError(ui("Sayaç bu pencere kapanınca kaybolabilir.","Closing this window may lose the timer."))}
 }
 useEffect(()=>{
  if(!visible){setFull(false);return}
  if(project){setPid(project);setTid('')}
  const version=++generation.current;
  Promise.all([tasksFor(owner),projectsFor(owner)]).then(([t,p])=>{
   if(generation.current===version){setTasks(t);setProjects(p)}
  }).catch(()=>notifyError(ui("Süreler veya çalışma listesi okunamadı.","Could not load times or work list.")));
  const before=logVersion.current;
  logs(owner).then(l=>{if(generation.current===version&&before===logVersion.current)setItems(l)}).catch(()=>notifyError(ui("Süreler okunamadı.","Could not load times.")));
 },[visible,project]);
 useEffect(()=>{
  if(!clock?.start)return;
  const timer=setInterval(()=>tick(Date.now()),500);
  return ()=>clearInterval(timer);
 },[clock]);
 useEffect(()=>{
  if(!full)return;
  const exit=(e:KeyboardEvent)=>{if(e.key==='Escape')setFull(false)};
  window.addEventListener('keydown',exit);return()=>window.removeEventListener('keydown',exit);
 },[full]);
 async function save(entry:Log|null,remove:string|null=null,automatic=false){
  if(saving.current)return;
  saving.current=true;setBusy(true);
  try{
   const result=await logs(owner,entry,remove);
   logVersion.current++;setItems(result);
   if(entry){
    const breakSeconds=clock?.breakSeconds??pause*60;
    change(automatic&&entry.mode==='focus'&&breakSeconds>0?{entry,rest:true,elapsed:0,start:Date.now(),limit:breakSeconds}:null);
    notify(automatic?ui("Süre doldu. Çalışma kaydedildi.","Time up. Session saved."):ui("Çalışma kaydedildi.","Session saved."));
    window.dispatchEvent(new Event('metis-time-changed'));
   }
  }catch{if(entry&&clock)setFailed(true);notifyError(ui("Süre güncellenemedi. Tekrar dene.","Could not update time. Retry."))}
  finally{saving.current=false;setBusy(false)}
 }
 const seconds=clock?Math.floor(elapsed(clock,now)):0;
 const done=!!clock&&seconds>=clock.limit;
 useEffect(()=>{
  if(!clock||!done||failed)return;
  if(clock.rest){change(null);notify(ui("Mola bitti. Yeni bir tur başlatabilirsin.","Break over. Start another session."))}
  else void save({...clock.entry,seconds:clock.limit},null,true);
 },[clock,done,failed]);
 if(!visible)return clock?<button className="clock-return secondary-button" onClick={open}>{failed?ui("Kaydı dene","Retry save"):clock.rest?ui("Mola","Break"):ui("Odak","Focus")} · {duration(clock.entry.mode==='watch'?seconds:clock.limit-seconds)}</button>:null;
 const task=tasks.find(t=>t.id===tid);
 const name=(id:string)=>projects.find(p=>p.id===id)?.title||ui("Eski proje","Previous project");
 function begin(){
  const entry:Log={id:freshId(),day:mode==='manual'?date:day(),mode,seconds:minutes*60,projectId:pid,taskId:tid,label:(label.trim()||task?.title||(pid?name(pid):ui("Serbest çalışma","Free session"))).slice(0,200)};
  if(mode==='manual')void save(entry);
  else change({entry,start:Date.now(),elapsed:0,limit:mode==='watch'?86400:minutes*60,rest:false,breakSeconds:pause*60});
 }
 const week=Array.from({length:7},(_,i)=>{
  const d=new Date();d.setDate(d.getDate()+i-6-weeksAgo*7);
  return {day:day(d),title:d.toLocaleDateString(dateLocale,{weekday:'short'}),seconds:total(items.filter(l=>l.day===day(d)))};
 });
 const peak=Math.max(1,...week.map(d=>d.seconds));
 const stats=(field:'projectId'|'taskId')=>Array.from(new Set(items.map(l=>l[field]).filter(Boolean))).map(id=>{
  const list=items.filter(l=>l[field]===id);
  return {id,title:field==='projectId'?name(id):tasks.find(t=>t.id===id)?.title||list[0].label,seconds:total(list)};
 }).sort((a,b)=>b.seconds-a.seconds);
 return <section className="productivity">
 <div className={full?'clock-stage immersive':'clock-stage'}>
 <button className="text-button" onClick={()=>setFull(!full)}>{full?ui("Odaktan çık · Esc","Exit focus · Esc"):ui("Odak modu","Focus mode")}</button>
 {clock?<><strong>{clock.rest?ui("Mola","Break"):clock.entry.label}</strong>
 <output aria-live="off">{duration(clock.entry.mode==='watch'?seconds:clock.limit-seconds)}</output>
 <div className="c2-row">
 {!done&&<button disabled={busy} className="secondary-button" onClick={()=>change({...clock,start:clock.start?0:Date.now(),elapsed:elapsed(clock,Date.now())})}>{clock.start?ui("Duraklat","Pause"):ui("Sürdür","Resume")}</button>}
 {!clock.rest&&<button disabled={busy||!seconds} className="primary-button" onClick={()=>void save({...clock.entry,seconds})}>{failed?ui("Tekrar kaydet","Save again"):ui("Bitir ve kaydet","Finish and save")}</button>}
 <button disabled={busy} className="text-button" onClick={async()=>{if(clock.rest||await confirmAction(ui("Bu süre kaydedilmeden silinsin mi?","Discard this time without saving?"),ui("Sıfırla","Reset"))){if(!saving.current&&current.current===clock)change(null)}}}>{clock.rest?ui("Molayı bitir","End break"):ui("Sıfırla","Reset")}</button>
 </div></>:<>
 <div className="c2-row">{(Object.keys(modes) as Log['mode'][]).map(m=><button className="text-button" key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{modes[m]}</button>)}</div>
 <form onSubmit={e=>{e.preventDefault();begin()}}>
 <div className="c2-row">
 <label>{ui("Proje","Project")}<select value={pid} onChange={e=>{setPid(e.target.value);setTid('')}}><option value="">{ui("Projesiz","No project")}</option>{projects.map(p=><option value={p.id} key={p.id}>{p.title}</option>)}</select></label>
 <label>{ui("Görev","Task")}<select value={tid} onChange={e=>{setTid(e.target.value);const t=tasks.find(t=>t.id===e.target.value);if(t)setPid(t.projectId||'')}}><option value="">{ui("Görevsiz","No task")}</option>{tasks.filter(t=>!pid||t.projectId===pid).map(t=><option value={t.id} key={t.id}>{t.title}</option>)}</select></label>
 <label>{ui("Açıklama","Description")}<input placeholder={ui("İsteğe bağlı","Optional")} maxLength={200} value={label} onChange={e=>setLabel(e.target.value)}/></label>
 </div><div className="c2-row">
 {mode==='manual'&&<label>{ui("Tarih","Date")}<input type="date" required max={day()} value={date} onChange={e=>setDate(e.target.value)}/></label>}
 {mode!=='watch'&&<label>{ui("Süre (dk)","Duration (min)")}<input type="number" required min={1} max={1440} value={minutes||''} onChange={e=>setMinutes(+e.target.value)}/></label>}
 {mode==='focus'&&<label>{ui("Mola (dk)","Break (min)")}<input type="number" required min={0} max={60} value={pause} onChange={e=>setPause(+e.target.value)}/></label>}
 <button disabled={busy} className="primary-button">{mode==='manual'?ui("Süreyi kaydet","Save time"):ui("Başlat","Start")}</button></div>
 </form></>}
 </div>
 <div className="c2-row"><button className="text-button" onClick={()=>setWeeksAgo(weeksAgo+1)}>{ui("← Önceki hafta","← Previous week")}</button><button className="text-button" disabled={!weeksAgo} onClick={()=>setWeeksAgo(0)}>{ui("Bugüne dön","Today")}</button><button className="text-button" disabled={!weeksAgo} onClick={()=>setWeeksAgo(weeksAgo-1)}>{ui("Sonraki hafta →","Next week →")}</button></div>
 <h3>{weeksAgo?week[0].day+' – '+week[6].day:ui("Bugün · ","Today · ")+duration(week[6].seconds)+ui("　 Son 7 gün","　 Last 7 days")} · {duration(week.reduce((n,d)=>n+d.seconds,0))}</h3>
 <div className="clock-week">{week.map(d=><div key={d.day} title={d.day}>{duration(d.seconds)}<i style={{height:2+72*d.seconds/peak}}/>{d.title}</div>)}</div>
 {(['projectId','taskId'] as const).map(field=><details key={field}><summary>{field==='projectId'?ui("Proje","Project"):ui("Görev","Task")} {ui("toplamları · Tüm zamanlar","totals · All time")}</summary>{stats(field).map(s=><div className="c2-line" key={s.id}>{s.title}<b>{duration(s.seconds)}</b></div>)}</details>)}
 <h3>{ui("Geçmiş · Bu cihaz","History · This device")}</h3>
 {!items.length&&<p>{ui("Henüz çalışma kaydı yok.","No work sessions yet.")}</p>}
 {items.slice(0,limit).map(l=><div className="c2-line" key={l.id}><span>{l.day} · {modes[l.mode]} · {l.label}</span><b>{duration(l.seconds)}</b><button disabled={busy} className="text-button" onClick={async()=>{if(await confirmAction(ui("Süre kaydı silinsin mi?","Delete this time entry?"),ui("Sil","Delete")))void save(null,l.id)}}>{ui("Sil","Delete")}</button></div>)}
 {items.length>limit&&<button className="text-button" onClick={()=>setLimit(limit+20)}>{ui("Daha fazla göster","Show more")}</button>}
 </section>
}
