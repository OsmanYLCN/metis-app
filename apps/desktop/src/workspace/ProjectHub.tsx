import {ui} from '../ui/language';
import {useEffect,useState} from 'react';
import type {TaskOwner,Task} from '../tasks/client';
import {freshId,getWork,openRecord,saveWork,type Work} from '../work/client';
import {connections,keyOf,preferences,type Row} from '../search/library';
import {connectRecords} from '../search/operations';
import {call,money,type RecordItem} from '../finance/money';
import {day,duration,logs,tasksFor,total} from './time';
import {localCommit} from '../storage/localCommit';

const tabs={overview:ui("Özet","Summary"),timeline:'Gantt',note:ui("Notlar","Notes"),file:ui("Dosyalar","Files"),event:ui("Takvim","Calendar"),finance:ui("Masraflar","Expenses"),time:ui("Süreler","Time")};
type Tab=keyof typeof tabs;
const deadline=(w:Work)=>w.fields.find(f=>f.kind==='date'&&['Teslim tarihi','Deadline'].includes(f.label));
const display=(iso:string)=>iso?iso.split('-').reverse().join('.'):ui("Tarihsiz","No date");
async function read(owner:TaskOwner,id:string){
 const [detail,tasks,entries,result]=await Promise.all([
  getWork(owner,'project',id),tasksFor(owner,id),logs(owner),
  window.__TAURI__!.core.invoke('workspace_search',{owner,kind:'all',query:'',offset:0,filters:{library:true}}) as Promise<{items:Row[]}>
 ]);
 const rows=result.items.filter(r=>r.lifecycle==='active');
 const linked=connections(rows,preferences(owner).links).get('project:'+id)??new Set<string>();
 const amounts=new Map<string,number>();
 for(const row of rows.filter(r=>r.kind==='finance'&&linked.has(keyOf(r)))){
  try{
   const {payload:p}=await call<RecordItem>('money_get',owner,{kind:'finance',id:row.id});
   if('direction' in p)amounts.set(row.id,p.direction==='expense'&&!p.book.voided?p.amountCents:0);
  }catch{/* An unreadable amount must never be treated as zero. */}
 }
 return {detail,tasks,rows,linked,amounts,times:entries.filter(l=>l.projectId===id)};
}
export function ProjectHub({owner,id,blocked,refresh}:{owner:TaskOwner;id:string;blocked:boolean;refresh:()=>void}){
 const [data,setData]=useState<Awaited<ReturnType<typeof read>>>();
 const [tab,setTab]=useState<Tab>('overview'),[query,setQuery]=useState('');
 const [error,setError]=useState(''),[saving,setSaving]=useState(false),[version,reload]=useState(0);
 useEffect(()=>{
  let live=true;
  const update=()=>reload(n=>n+1);
  read(owner,id).then(d=>{if(live)setData(d)}).catch(()=>{if(live)setError(ui("Proje özeti okunamadı.","Could not load project summary."))});
  window.addEventListener(localCommit,update);window.addEventListener('metis-time-changed',update);
  return()=>{live=false;window.removeEventListener(localCommit,update);window.removeEventListener('metis-time-changed',update)};
 },[owner.userId,owner.projectRef,id,version]);
 async function commit(action:()=>Promise<void>){
  if(blocked||document.querySelector('.work-editor[data-workspace-dirty="true"]')){setError(ui("Önce proje değişikliklerini kaydet.","Save project changes first."));return}
  setSaving(true);setError('');
  try{await action();setQuery('');refresh();reload(n=>n+1)}
  catch{setError(ui("Değişiklik kaydedilemedi. Projeyi yenileyip tekrar dene.","Could not save. Refresh project and retry."))}
  finally{setSaving(false)}
 }
 const retry=<button className="text-button" onClick={()=>{setError('');reload(n=>n+1)}}>{ui("Yenile","Refresh")}</button>;
 if(!data)return <p>{error||ui("Proje yükleniyor…","Loading project…")} {error&&retry}</p>;
 const {tasks,rows,linked,detail:{work,digest},times,amounts}=data;
 const project=rows.find(r=>r.kind==='project'&&r.id===id);
 const due=deadline(work);
 const costs=rows.some(r=>r.kind==='finance'&&linked.has(keyOf(r))&&!amounts.has(r.id))?ui("Eksik tutar","Missing amount"):money([...amounts.values()].reduce((a,b)=>a+b,0));
 const selected=rows.filter(r=>r.kind===tab&&linked.has(keyOf(r))).sort((a,b)=>a.date.localeCompare(b.date));
 const matches=rows.filter(r=>r.kind===tab&&!linked.has(keyOf(r))&&r.title.toLocaleLowerCase('tr').includes(query.trim().toLocaleLowerCase('tr')));
 const done=tasks.filter(t=>t.completed).length;
 const milestones=work.milestones;
 const estimate=tasks.reduce((sum,t)=>sum+(t.planning?.minutes||0),0);
 return <section className="productivity">
 <div className="c2-row">{(Object.keys(tabs) as Tab[]).map(t=><button key={t} className="text-button" aria-pressed={tab===t} onClick={()=>{setTab(t);setQuery('')}}>{tabs[t]}</button>)}</div>
 {error&&<p role="alert">{error} {retry}</p>}
 {tab==='overview'?<>
 <div className="c2-line"><span>{done}/{tasks.length} {ui("görev","tasks")}</span><progress max={tasks.length||1} value={done}/><span>{milestones.filter(m=>m.completed).length}/{milestones.length} {ui("kilometre taşı","milestone")}</span></div>
 <div className="c2-line"><button className="text-button" onClick={()=>setTab('time')}>{duration(total(times))} {ui("çalışıldı","worked")}{estimate?' / '+duration(estimate*60)+' tahmin':''}</button><button className="text-button" onClick={()=>setTab('finance')}>{costs} {ui("masraf","expenses")}</button></div>
 <form key={digest} className="c2-row" onSubmit={e=>{
  e.preventDefault();
  const value=String(new FormData(e.currentTarget).get('date')||'');
  const fields=work.fields.filter(f=>f!==due);
  if(value)fields.push({id:due?.id||freshId(),label:due?.label??ui("Teslim tarihi","Deadline"),kind:'date',value});
  void commit(()=>saveWork(owner,'project',id,digest,{...work,fields}));
 }}>
 <label>{ui("Teslim tarihi","Deadline")}<input name="date" type="date" defaultValue={due?.value}/></label>
 <button disabled={saving||blocked} className="secondary-button">{ui("Tarihi kaydet","Save date")}</button>
 {due&&due.value<day()&&<span>{ui("Teslim tarihi geçti","Overdue")}</span>}
 </form></>:tab==='timeline'?<Gantt tasks={tasks} milestones={milestones} due={due?.value}/>:
 tab==='time'?<>
 <div className="c2-line">{ui("Toplam","Total")} {duration(total(times))}<button className="secondary-button" onClick={()=>openRecord({kind:'focus',id})}>{ui("Odaklan","Focus")}</button></div>
 {tasks.map(t=>{const actual=total(times.filter(l=>l.taskId===t.id));return <div className="c2-line" key={t.id}><button className="text-button" onClick={()=>openRecord({kind:'task',id:t.id})}>{t.title}</button>{duration(actual)} {t.planning?.minutes?' / '+duration(t.planning.minutes*60)+' tahmin':''}</div>})}
 <h4>{ui("Çalışma geçmişi","Run history")}</h4>
 {times.map(t=><div key={t.id} className="c2-line">{display(t.day)} · {t.label}<b>{duration(t.seconds)}</b></div>)}</>:
 <>
 {tab==='finance'&&<p>{ui("Masraf toplamı ·","Total expenses ·")} {costs}　{ui("Gelir ve iptaller hariç.","Excludes income and cancellations.")}</p>}
 {selected.length===0&&<p>{ui("Bu projeye bağlı kayıt yok.","No items linked to this project.")}</p>}
 {selected.map(r=><div className="c2-line" key={r.id}>
 <button className="text-button" onClick={()=>openRecord(r)}>{r.title}</button>
 {r.date&&display(r.date)} {tab==='finance'&&(amounts.get(r.id)?money(amounts.get(r.id)!):amounts.has(r.id)?ui("Toplam dışı","Excluded"):ui("Okunamadı","Unavailable"))}
 <button className="text-button" disabled={!project||blocked||saving} onClick={()=>void commit(()=>connectRecords(owner,project!,r,true))}>{ui("Bağı kaldır","Unlink")}</button></div>)}
 <details key={tab}><summary>{ui("Mevcut kayıt bağla","Link existing item")}</summary>
 <input aria-label={ui("Kayıt ara","Find a record")} placeholder={ui("Başlığa göre ara","Search by title")} value={query} onChange={e=>setQuery(e.target.value)}/>
 {!matches.length&&<p>{ui("Uygun kayıt yok.","No eligible items.")}</p>}
 {matches.slice(0,30).map(r=><div key={r.id} className="c2-line">{r.title} {r.date&&display(r.date)}<button className="text-button" disabled={!project||blocked||saving} onClick={()=>void commit(()=>connectRecords(owner,project!,r,false))}>{ui("Bağla","Connect")}</button></div>)}
 {matches.length>30&&<small>{ui("İlk 30 sonuç gösteriliyor. Arayarak daraltabilirsin.","First 30 results. Search to narrow them.")}</small>}
 </details></>}
 </section>
}

function Gantt({tasks,milestones,due}:{tasks:Task[];milestones:Work['milestones'];due?:string}){
 const rows=[
  ...tasks.map(t=>({...t,start:t.planning?.startDate||t.dueDate,end:t.dueDate||t.planning?.startDate,task:true})),
  ...milestones.map(m=>({...m,start:m.dueDate,end:m.dueDate,task:false})),
  ...due?[{id:'delivery',title:ui("Teslim","Due"),start:due,end:due,task:false,completed:false}]:[]
 ].sort((a,b)=>(a.start||'z').localeCompare(b.start||'z'));
 if(!rows.length)return <p>{ui("Görev veya kilometre taşı ekleyerek başla.","Start with a task or milestone.")}</p>;
 const dates=rows.flatMap(r=>[r.start||'',r.end||'']).filter(Boolean).sort();
 const first=dates[0],last=dates[dates.length-1];
 const unit=100/((Date.parse(last)-Date.parse(first))/86400000+1);
 const left=(date:string)=>unit*(Date.parse(date)-Date.parse(first))/86400000;
 return <div>
 {first&&<div className="c2-line">{display(first)}<span>{display(last)}</span></div>}
 {rows.map(r=><div className="gantt-row" key={r.id}>
 <button className="text-button" disabled={!r.task} onClick={()=>openRecord({kind:'task',id:r.id})}>{r.completed?'✓ ':r.task?'':'◆ '}{r.title}</button>
 <div>{first<=day()&&last>=day()&&<span title={ui("Bugün","Today")} style={{position:"absolute",left:left(day())+"%",height:"150%",top:"-25%",borderLeft:"1px dashed currentColor"}}/>}{r.start&&r.end&&<i data-done={r.completed} style={{left:left(r.start)+'%',width:Math.max(unit,left(r.end)-left(r.start)+unit)+'%'}}/>}</div>
 <small>{r.start&&r.start!==r.end&&display(r.start)+' – '}{display(r.end||'')}</small>
 </div>)}
 </div>
}
