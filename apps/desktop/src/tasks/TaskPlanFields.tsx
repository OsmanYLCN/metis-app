import {ui} from '../ui/language';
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
import {blankPlan,lanes,laneLabel,priorityNames,shift,templateOf,writeSet,readSet} from './planner';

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
    if(readSet(owner,'templates').some(t=>t.name===name)&&!await confirmAction(ui("Bu isimde bir şablon var. Güncellensin mi?","Template exists. Update it?"),ui("Güncelle","Update")))return;
    try{writeSet(owner,'templates',name,templateOf(name,schedule.priority,draft));setMessage(ui("Yeni görev menüsünde kullanabilirsin.","Available in the new task menu."))}
    catch{setMessage(ui("Şablon kaydedilemedi. En fazla 30 şablon saklanabilir.","Could not save template. Limit 30 templates."))}
  }
  return <>
    <div className="work-two">
      <label>{ui("Başlangıç","Start")}<TemporalField type="date" value={plan.startDate} max={schedule.dueDate||'9999-12-31'} onChange={e=>patch({startDate:e.target.value})}/></label>
      <label>{ui("Bitiş","End")}<TemporalField type="date" min={plan.startDate||undefined} value={schedule.dueDate} onChange={e=>setSchedule({...schedule,dueDate:e.target.value})}/></label>
      <label>{ui("Öncelik","Priority")}<select value={schedule.priority} onChange={e=>setSchedule({...schedule,priority:Number(e.target.value)})}>{priorityNames.map((v,i)=><option value={i} key={v}>{v}</option>)}</select></label>
      <label>{ui("Grup","Group")}<input placeholder={ui("Ev, iş, okul…","Home, work, school…")} maxLength={60} value={plan.group} onChange={e=>patch({group:e.target.value})}/></label>
      <label>{ui("Özel durum","Custom status")}<input maxLength={60} placeholder={laneLabel(lanes[draft.stage])} value={plan.status} onChange={e=>patch({status:e.target.value})}/></label>
    </div>
    {schedule.dueDate&&schedule.dueDate<plan.startDate&&<small role="alert">{ui("Bitiş başlangıçtan önce olamaz.","End cannot be before start.")}</small>}
    <details open={plan.checklist.length>0||undefined}><summary>{ui("Kontrol listesi ·","Checklist ·")} {plan.checklist.filter(s=>s.done).length}/{plan.checklist.length}</summary>
      {plan.checklist.map((step,i)=><div className="c1-check" key={i}>
        <input type="checkbox" aria-label={ui("Adım ","Step ")+(i+1)+ui(" tamamlandı"," completed")} checked={step.done} onChange={e=>patch({checklist:plan.checklist.map((s,n)=>i===n?{...s,done:e.target.checked}:s)})}/>
        <input aria-label={ui("Adım ","Step ")+(i+1)} placeholder={ui("Adım yaz","Enter step")} maxLength={200} value={step.title} onChange={e=>patch({checklist:plan.checklist.map((s,n)=>i===n?{...s,title:e.target.value}:s)})}/>
        <button type="button" className="icon-button" aria-label={ui("Yukarı taşı","Move up")} disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={14}/></button>
        <button type="button" className="icon-button" aria-label={ui("Aşağı taşı","Move down")} disabled={i===plan.checklist.length-1} onClick={()=>move(i,1)}><ArrowDown size={14}/></button>
        <button type="button" className="icon-button" aria-label={ui("Adımı kaldır","Remove step")} onClick={()=>patch({checklist:plan.checklist.filter((_,n)=>i!==n)})}><X size={15}/></button>
      </div>)}
      <button type="button" className="text-button" disabled={plan.checklist.length>=100} onClick={()=>patch({checklist:[...plan.checklist,{title:'',done:false}]})}><Plus size={15}/>{ui("Adım ekle","Add step")}</button>
    </details>
    <Attachments owner={owner} ids={plan.attachments} set={attachments=>patch({attachments})}/>
    <Schedules owner={owner} detail={detail} task={task} dirty={dirty}/>
    <details><summary>{ui("Şablon olarak sakla","Save as template")}</summary>
      <p>{ui("Bu cihazda açıklama, durum, grup, süre, öncelik, etiketler ve kontrol listesi saklanır. Yeni görevde tüm adımlar işaretsiz başlar.","Description, status, group, duration, priority, tags and checklist stay on this device. New tasks start with unchecked steps.")}</p>
      <div className="work-picker"><input aria-label={ui("Şablon adı","Template name")} value={template} maxLength={200} onChange={e=>setTemplate(e.target.value)}/>
        <button type="button" className="secondary-button" disabled={dirty||!template.trim()} onClick={saveTemplate}>{ui("Şablonu kaydet","Save template")}</button></div>
      <small role="status">{dirty?ui("Önce ayrıntıları kaydet.","Save details first."):message}</small>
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
      if(active)setNames(old=>({...old,[id]:f.payload.title+(f.payload.lifecycle==='trashed'?ui(" · Çöpte"," · In trash"):'')}));
    }).catch(()=>{if(active)setNames(old=>({...old,[id]:ui("Dosya bulunamadı","File not found")}))});
    return()=>{active=false};
  },[open,ids.join()]);
  useEffect(()=>{
    if(!open)return;
    let active=true;
    const timer=setTimeout(()=>void files<FilePage>('files_list',owner,{folder:'all',note:'',query,trashed:false,offset:0,options:{category:'file',sort:'default',attached:false,large:false}})
      .then(page=>{if(active){setChoices(page.items.filter(r=>r.kind==='file'));setError(false)}}).catch(()=>{if(active)setError(true)}),180);
    return()=>{active=false;clearTimeout(timer)};
  },[open,query]);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}><summary>{ui("Dosya ekleri ·","Attachments ·")} {ids.length}</summary>
    {ids.map(id=><div className="work-reference" key={id}>
      <button type="button" className="text-button" onClick={()=>window.dispatchEvent(new CustomEvent('metis-open-record',{detail:{id,kind:'file'}}))}><Paperclip size={15}/>{names[id]||'Dosya'}</button>
      <button type="button" className="text-button" onClick={()=>set(ids.filter(v=>v!==id))}>{ui("Bağı kaldır","Unlink")}</button>
    </div>)}
    <div className="work-picker"><input type="search" value={query} placeholder={ui("Dosyalarda ara","Search files")} aria-label={ui("Dosyalarda ara","Search files")} maxLength={100} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label={ui("Dosya ekle","Add file")} value="" disabled={ids.length>=20} onChange={e=>{if(e.target.value)set([...ids,e.target.value])}}>
        <option value="">{ui("Dosya seç…","Choose file…")}</option>{choices.filter(f=>!ids.includes(f.id)).map(f=><option key={f.id} value={f.id}>{f.payload.title}</option>)}
      </select></div>
    <small>{error?ui("Dosyalar yüklenemedi.","Could not load files."):ui("Dosyalar bölümündeki bir belgeyi bağla. Bağı kaldırmak dosyayı silmez.","Link a document from Files. Unlinking keeps the file.")}</small>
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
    try{await action()}catch(e){setMsg(e instanceof Error?e.message:ui("İşlem tamamlanamadı.","Could not complete the action."))}finally{setBusy(false)}
  }
  async function addReminder(){
    await createEvent(owner,reminderId.current,{title:task.title,details:'',eventDate:date,startTime:time,endTime:null,
      plan:{...defaultPlan(),category:'reminder',taskId:task.id}});
    const next=await getWork(owner,'task',task.id);
    setRelated(next.related);reminderId.current=freshId();notify(ui("Hatırlatma takvime eklendi.","Reminder added to calendar."));
  }
  async function repeat(){
    const base=fresh();
    await practice('cadence_save',owner,{id:ruleId.current,digest:'',payload:{...base,title:task.title,mode:'task',startDate:start,projectId:task.projectId,
      recurrence:{...base.recurrence,frequency,interval,until:until||null}}});
    changed();setCreated(true);
  }
  return <details aria-busy={busy}><summary>{ui("Hatırlatmalar ve tekrar ·","Reminders and repeats ·")} {reminders.length}</summary>
    {dirty&&<small>{ui("Önce görev ayrıntılarını kaydet.","Save task details first.")}</small>}
    <fieldset disabled={busy||dirty} className="c1-schedule">
      {reminders.map(r=><div className="work-reference" key={r.id}>
        <span>{r.date} · {r.time}</span><button type="button" className="text-button" onClick={()=>void run(async()=>{
          if(!await confirmAction(ui("Bu hatırlatma takvimden silinsin mi?","Delete this reminder from calendar?"),ui("Sil","Delete")))return;
          const current=await getEvent(owner,r.id);
          if(current.plan?.taskId!==task.id||current.plan?.category!=='reminder'||current.startTime!==r.time||current.eventDate!==r.date)throw new Error(ui("Hatırlatma değişmiş. Takvimden kontrol et.","Reminder changed. Check Calendar."));
          await deleteEvent(owner,current);setRelated(prev=>prev.filter(v=>v.id!==r.id));
        })}>{ui("Sil","Delete")}</button>
      </div>)}
      <div className="work-two">
        <label>{ui("Hatırlatma tarihi","Reminder date")}<TemporalField type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
        <label>{ui("Saat","Time")}<TemporalField type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
      </div>
      <button type="button" className="secondary-button" disabled={!date||!time||reminders.some(r=>r.date===date&&r.time===time)} onClick={()=>void run(addReminder)}>{ui("Hatırlatma ekle","Add reminder")}</button>
      <p>{ui("Hatırlatmalar takvime ayrı kaydedilir. Görev tamamlandığında da takvimde kalır.","Reminders are saved separately in Calendar and remain after completion.")}</p>
      <h4>{ui("Tekrarlayan görev oluştur","Create recurring task")}</h4>
      <div className="work-two">
        <label>{ui("İlk yeni görev","First new task")}<TemporalField type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
        <label>{ui("Son gün (isteğe bağlı)","Last day (optional)")}<TemporalField type="date" min={start} value={until} onChange={e=>setUntil(e.target.value)}/></label>
        <label>{ui("Her","Every")}<input type="number" min={1} max={99} value={interval} onChange={e=>setInterval(Number(e.target.value))}/></label>
        <label>{ui("Dönem","Period")}<select value={frequency} onChange={e=>setFrequency(e.target.value as typeof frequency)}>
          <option value="daily">{ui("Gün","Day")}</option><option value="weekly">{ui("Hafta","Week")}</option><option value="monthly">{ui("Ay","Month")}</option><option value="yearly">{ui("Yıl","Year")}</option>
        </select></label>
      </div>
      <p>{ui("Yeni görevler aynı başlık ve projeyle oluşur. Otomatik oluşturmayı Takip → Tekrarlayan görevler bölümünden yönetebilirsin.","New tasks keep the title and project. Manage automatic creation under Tracking → Recurring tasks.")}</p>
      {created?<strong role="status">{ui("Tekrar planı Takip’e eklendi.","Schedule added to Tracking.")}</strong>:<button type="button" className="secondary-button" disabled={!start||!!until&&until<start||interval<1||interval>99||!Number.isInteger(interval)} onClick={()=>void run(repeat)}>{ui("Tekrar planı ekle","Add schedule")}</button>}
    </fieldset>
    {msg&&<p role="alert">{msg}</p>}
  </details>
}
