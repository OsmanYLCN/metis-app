import {useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Paperclip,Plus,X} from 'lucide-react';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction,notify} from '../ui/Interactions';
import {createEvent,getEvent,deleteEvent} from '../calendar/client';
import {defaultPlan} from '../planning/client';
import {call as practice,changed,fresh,localDay} from '../cadence/client';
import {call as files,type FilePage,type FileRecord} from '../files/client';
import {freshId,getWork,type Schedule,type Detail,type Work,type TaskPlan} from '../work/client';
import type {Task,TaskOwner} from './client';
import {blankPlan,lanes,priorityNames,shift,templateOf,writeSet,readSet} from './planner';

type Props={owner:TaskOwner;task:Task;draft:Work;update:(w:Partial<Work>)=>void;schedule:Schedule;setSchedule:(s:Schedule)=>void;detail:Detail;dirty:boolean};
export function TaskPlanFields({owner,task,draft,update,schedule,setSchedule,detail,dirty}:Props){
  const plan=draft.taskPlan??blankPlan();
  const patch=(p:Partial<TaskPlan>)=>update({taskPlan:{...plan,...p}});
  const [template,setTemplate]=useState(task.title);
  const [message,setMessage]=useState('');
  function move(i:number,d:number){
    const checklist=plan.checklist.slice();
    checklist.splice(i+d,0,...checklist.splice(i,1));patch({checklist});
  }
  async function saveTemplate(){
    const name=template.trim();
    if(!name)return;
    if(readSet(owner,'templates').some(t=>t.name===name)&&!await confirmAction('Bu isimde bir şablon var. Güncellensin mi?','Güncelle'))return;
    try{writeSet(owner,'templates',name,templateOf(name,schedule.priority,draft));setMessage('Yeni görev menüsünde kullanabilirsin.')}
    catch{setMessage('Şablon kaydedilemedi. En fazla 30 şablon saklanabilir.')}
  }
  return <>
    <div className="work-two">
      <label>Başlangıç<TemporalField type="date" value={plan.startDate} max={schedule.dueDate||'9999-12-31'} onChange={e=>patch({startDate:e.target.value})}/></label>
      <label>Bitiş<TemporalField type="date" min={plan.startDate||undefined} value={schedule.dueDate} onChange={e=>setSchedule({...schedule,dueDate:e.target.value})}/></label>
      <label>Öncelik<select value={schedule.priority} onChange={e=>setSchedule({...schedule,priority:Number(e.target.value)})}>{priorityNames.map((v,i)=><option value={i} key={v}>{v}</option>)}</select></label>
      <label>Grup<input placeholder="Ev, iş, okul…" maxLength={60} value={plan.group} onChange={e=>patch({group:e.target.value})}/></label>
      <label>Özel durum<input maxLength={60} placeholder={lanes[draft.stage]} value={plan.status} onChange={e=>patch({status:e.target.value})}/></label>
    </div>
    {schedule.dueDate&&schedule.dueDate<plan.startDate&&<small role="alert">Bitiş başlangıçtan önce olamaz.</small>}
    <details open={plan.checklist.length>0||undefined}><summary>Kontrol listesi · {plan.checklist.filter(s=>s.done).length}/{plan.checklist.length}</summary>
      {plan.checklist.map((step,i)=><div className="c1-check" key={i}>
        <input type="checkbox" aria-label={'Adım '+(i+1)+' tamamlandı'} checked={step.done} onChange={e=>patch({checklist:plan.checklist.map((s,n)=>i===n?{...s,done:e.target.checked}:s)})}/>
        <input aria-label={'Adım '+(i+1)} placeholder="Adım yaz" maxLength={200} value={step.title} onChange={e=>patch({checklist:plan.checklist.map((s,n)=>i===n?{...s,title:e.target.value}:s)})}/>
        <button type="button" className="icon-button" aria-label="Yukarı taşı" disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={14}/></button>
        <button type="button" className="icon-button" aria-label="Aşağı taşı" disabled={i===plan.checklist.length-1} onClick={()=>move(i,1)}><ArrowDown size={14}/></button>
        <button type="button" className="icon-button" aria-label="Adımı kaldır" onClick={()=>patch({checklist:plan.checklist.filter((_,n)=>i!==n)})}><X size={15}/></button>
      </div>)}
      <button type="button" className="text-button" disabled={plan.checklist.length>=100} onClick={()=>patch({checklist:[...plan.checklist,{title:'',done:false}]})}><Plus size={15}/>Adım ekle</button>
    </details>
    <Attachments owner={owner} ids={plan.attachments} set={attachments=>patch({attachments})}/>
    <Schedules owner={owner} detail={detail} task={task} dirty={dirty}/>
    <details><summary>Şablon olarak sakla</summary>
      <p>Bu cihazda açıklama, durum, grup, süre, öncelik, etiketler ve kontrol listesi saklanır. Yeni görevde tüm adımlar işaretsiz başlar.</p>
      <div className="work-picker"><input aria-label="Şablon adı" value={template} maxLength={200} onChange={e=>setTemplate(e.target.value)}/>
        <button type="button" className="secondary-button" disabled={dirty||!template.trim()} onClick={saveTemplate}>Şablonu kaydet</button></div>
      <small role="status">{dirty?'Önce ayrıntıları kaydet.':message}</small>
    </details>
  </>
}

function Attachments({owner,ids,set}:{owner:TaskOwner;ids:string[];set:(v:string[])=>void}){
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[choices,setChoices]=useState<FileRecord[]>([]);
  const [names,setNames]=useState<Record<string,string>>({}),[error,setError]=useState(false);
  useEffect(()=>{
    if(!open)return;
    let active=true;
    for(const id of ids)if(!names[id])void files<FileRecord>('files_get',owner,{id,kind:'file'}).then(f=>{
      if(active)setNames(old=>({...old,[id]:f.payload.title+(f.payload.lifecycle==='trashed'?' · Çöpte':'')}));
    }).catch(()=>{if(active)setNames(old=>({...old,[id]:'Dosya bulunamadı'}))});
    return()=>{active=false};
  },[open,ids.join()]);
  useEffect(()=>{
    if(!open)return;
    let active=true;
    const timer=setTimeout(()=>void files<FilePage>('files_list',owner,{folder:'all',note:'',query,trashed:false,offset:0,options:{category:'file',sort:'default',attached:false,large:false}})
      .then(page=>{if(active){setChoices(page.items.filter(r=>r.kind==='file'));setError(false)}}).catch(()=>{if(active)setError(true)}),180);
    return()=>{active=false;clearTimeout(timer)};
  },[open,query]);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}><summary>Dosya ekleri · {ids.length}</summary>
    {ids.map(id=><div className="work-reference" key={id}>
      <button type="button" className="text-button" onClick={()=>window.dispatchEvent(new CustomEvent('metis-open-record',{detail:{id,kind:'file'}}))}><Paperclip size={15}/>{names[id]||'Dosya'}</button>
      <button type="button" className="text-button" onClick={()=>set(ids.filter(v=>v!==id))}>Bağı kaldır</button>
    </div>)}
    <div className="work-picker"><input type="search" value={query} placeholder="Dosyalarda ara" aria-label="Dosyalarda ara" maxLength={100} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Dosya ekle" value="" disabled={ids.length>=20} onChange={e=>{if(e.target.value)set([...ids,e.target.value])}}>
        <option value="">Dosya seç…</option>{choices.filter(f=>!ids.includes(f.id)).map(f=><option key={f.id} value={f.id}>{f.payload.title}</option>)}
      </select></div>
    <small>{error?'Dosyalar yüklenemedi.':'Dosyalar bölümündeki bir belgeyi bağla. Bağı kaldırmak dosyayı silmez.'}</small>
  </details>
}

function Schedules({owner,task,detail,dirty}:Pick<Props,'owner'|'task'|'detail'|'dirty'>){
  const [date,setDate]=useState(task.dueDate||localDay()),[time,setTime]=useState('09:00');
  const [start,setStart]=useState(shift(task.dueDate||localDay(),1)),[until,setUntil]=useState('');
  const [frequency,setFrequency]=useState<'daily'|'weekly'|'monthly'|'yearly'>('weekly'),[interval,setInterval]=useState(1);
  const [busy,setBusy]=useState(false),[msg,setMsg]=useState('');
  const [related,setRelated]=useState(detail.related);
  const reminders=related.filter(r=>r.relation==='reminder');
  const reminderId=useRef(freshId()),ruleId=useRef(freshId());
  useEffect(()=>{setRelated(detail.related)},[detail]);
  const [created,setCreated]=useState(false);
  async function run(action:()=>Promise<void>){
    if(busy||dirty)return;
    setBusy(true);setMsg('');
    try{await action()}catch(e){setMsg(e instanceof Error?e.message:'İşlem tamamlanamadı.')}finally{setBusy(false)}
  }
  async function addReminder(){
    await createEvent(owner,reminderId.current,{title:task.title,details:'',eventDate:date,startTime:time,endTime:null,
      plan:{...defaultPlan(),category:'reminder',taskId:task.id}});
    const next=await getWork(owner,'task',task.id);
    setRelated(next.related);reminderId.current=freshId();notify('Hatırlatma takvime eklendi.');
  }
  async function repeat(){
    const base=fresh();
    await practice('cadence_save',owner,{id:ruleId.current,digest:'',payload:{...base,title:task.title,mode:'task',startDate:start,projectId:task.projectId,
      recurrence:{...base.recurrence,frequency,interval,until:until||null}}});
    changed();setCreated(true);
  }
  return <details aria-busy={busy}><summary>Hatırlatmalar ve tekrar · {reminders.length}</summary>
    {dirty&&<small>Önce görev ayrıntılarını kaydet.</small>}
    <fieldset disabled={busy||dirty} className="c1-schedule">
      {reminders.map(r=><div className="work-reference" key={r.id}>
        <span>{r.date} · {r.time}</span><button type="button" className="text-button" onClick={()=>void run(async()=>{
          if(!await confirmAction('Bu hatırlatma takvimden silinsin mi?','Sil'))return;
          const current=await getEvent(owner,r.id);
          if(current.plan?.taskId!==task.id||current.plan?.category!=='reminder'||current.startTime!==r.time||current.eventDate!==r.date)throw new Error('Hatırlatma değişmiş. Takvimden kontrol et.');
          await deleteEvent(owner,current);setRelated(prev=>prev.filter(v=>v.id!==r.id));
        })}>Sil</button>
      </div>)}
      <div className="work-two">
        <label>Hatırlatma tarihi<TemporalField type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
        <label>Saat<TemporalField type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
      </div>
      <button type="button" className="secondary-button" disabled={!date||!time||reminders.some(r=>r.date===date&&r.time===time)} onClick={()=>void run(addReminder)}>Hatırlatma ekle</button>
      <p>Hatırlatmalar takvime ayrı kaydedilir. Görev tamamlandığında da takvimde kalır.</p>
      <h4>Tekrarlayan görev oluştur</h4>
      <div className="work-two">
        <label>İlk yeni görev<TemporalField type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
        <label>Son gün (isteğe bağlı)<TemporalField type="date" min={start} value={until} onChange={e=>setUntil(e.target.value)}/></label>
        <label>Her<input type="number" min={1} max={99} value={interval} onChange={e=>setInterval(Number(e.target.value))}/></label>
        <label>Dönem<select value={frequency} onChange={e=>setFrequency(e.target.value as typeof frequency)}>
          <option value="daily">Gün</option><option value="weekly">Hafta</option><option value="monthly">Ay</option><option value="yearly">Yıl</option>
        </select></label>
      </div>
      <p>Yeni görevler aynı başlık ve projeyle oluşur. Otomatik oluşturmayı Takip → Tekrarlayan görevler bölümünden yönetebilirsin.</p>
      {created?<strong role="status">Tekrar planı Takip’e eklendi.</strong>:<button type="button" className="secondary-button" disabled={!start||!!until&&until<start||interval<1||interval>99||!Number.isInteger(interval)} onClick={()=>void run(repeat)}>Tekrar planı ekle</button>}
    </fieldset>
    {msg&&<p role="alert">{msg}</p>}
  </details>
}
