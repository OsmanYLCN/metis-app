import {ui} from '../ui/language';
import {LinkedCalendar} from './LinkedCalendar';
import {CalendarTools,Year} from './CalendarTools';
import {layerId,readSettings,writeSettings,holidays,type Settings} from './layers';
import {confirmAction,notify,notifyError} from '../ui/Interactions';
import type {Reschedule} from './drag';
import {eventOverlaps,saveEvent} from './client';
import {repeating} from './calendarModel';
import './advanced.css';
import {remember} from '../search/library';
import {openTemporalPicker} from '../ui/TemporalField';
import {useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {ChevronDown,ChevronLeft,ChevronRight,Plus,Search,SlidersHorizontal,X} from 'lucide-react';
import {loginStore} from '../identity/login';
import {loginSettings} from '../identity/config';
import {defaultPlan,deviceZone,zones} from '../planning/client';
import {completeTask,scheduledTasks,type Task,type TaskOwner} from '../tasks/client';
import {listEntries} from '../workspace/client';
import {getEvent,listEvents,type CalendarEvent} from './client';
import {clock,datesFor,emptyFilter,groupDays,isBlock,iso,label,local,moveDate,views,type View} from './calendarModel';
import {CalendarEditor,draftOf,finishAt,type EditorState} from './CalendarEditor';
import {Agenda,DayPlan,MonthGrid,TimeGrid,type Controls} from './CalendarDisplay';
import './calendar.css';

type BoardProps={owner:TaskOwner;onTasks:(intent?:string)=>void;initialId:string;initialDay?:string};
export function CalendarView({onAccount,onTasks,initialId='',initialDay}:Omit<BoardProps,'owner'|'initialId'>&{onAccount:()=>void;initialId?:string}){
  const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
  if(!window.__TAURI__||session.phase!=='signedIn'||session.expiresAt<=Date.now()||loginSettings.kind!=='ready')
    return <section className="empty-state"><h2>{ui("Takvimini görmek için giriş yap.","Sign in to see your calendar.")}</h2><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section>;
  const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:session.userId.toLowerCase()};
  return <CalendarBoard key={owner.projectRef+':'+owner.userId} owner={owner} onTasks={onTasks} initialId={initialId} initialDay={initialDay}/>;
}

const zoneOptions=[...new Set([deviceZone(),...zones().filter(z=>z!=='floating')])];
const newId=()=>crypto.randomUUID().replaceAll('-','');
const failure=(e:unknown)=>e instanceof Error?e.message:ui("Takvim açılamadı.","Could not open calendar.");
function period(selected:string,view:View,from:string,to:string){
  if(view==='year')return selected.slice(0,4);
  if(view==='day')return label(selected,{day:'numeric',month:'long',year:'numeric'});
  if(view==='week'){
    const sameYear=from.slice(0,4)===to.slice(0,4);
    return label(from,{day:'numeric',month:from.slice(0,7)===to.slice(0,7)?undefined:'short',year:sameYear?undefined:'numeric'})+
      ' – '+label(to,{day:'numeric',month:'short',year:'numeric'});
  }
  return label(selected,{month:'long',year:'numeric'});
}

export function CalendarBoard({owner,onTasks,initialId,initialDay}:BoardProps){
  const [tools,setTools]=useState(false);
  const [settings,setSettings]=useState(()=>readSettings(owner));
  function change(value:Settings){
    try{writeSettings(owner,value);setSettings(value)}
    catch{notifyError(ui("Takvim ayarları cihaza kaydedilemedi.","Calendar settings could not be saved."))}
  }
  const [selected,setSelected]=useState(()=>initialDay&&iso(local(initialDay))===initialDay?initialDay:iso(new Date()));
  const [view,setView]=useState<View>('month');
  const [zone,setZone]=useState(deviceZone),[now,setNow]=useState(()=>new Date());
  const [filters,setFilters]=useState(emptyFilter),[filtering,setFiltering]=useState(false),[searching,setSearching]=useState(false);
  const [editor,setEditor]=useState<EditorState>();
  const [loading,setLoading]=useState(true),[opening,setOpening]=useState(!!initialId),[saving,setSaving]=useState(false);
  const [error,setError]=useState(''),[openError,setOpenError]=useState(''),[refresh,setRefresh]=useState(0);
  const [google,setGoogle]=useState<CalendarEvent[]>([]),[outlook,setOutlook]=useState<CalendarEvent[]>([]);
  const [tasks,setTasks]=useState<Task[]>([]),[events,setEvents]=useState<CalendarEvent[]>([]);
  const [projects,setProjects]=useState(new Map<string,string>());
  const picker=useRef<HTMLInputElement>(null);
  const zoneLabel=zone===deviceZone()?'':zone.split('/').pop()?.replaceAll('_',' ');
  const current=useMemo(()=>clock(zone,now),[zone,now]);
  const dates=useMemo(()=>datesFor(selected,view),[selected,view]);
  const from=dates[0],to=dates[dates.length-1];
  const layers=useMemo(()=>new Map(settings.layers.map(l=>[l.id,l])),[settings]);
  const days=useMemo(()=>groupDays(dates,[...events,...google,...outlook,...holidays(dates)].filter(e=>!layers.get(layerId(settings,e.id))?.hidden),tasks,filters),[dates,events,google,outlook,tasks,filters,settings,layers]);
  const active=days.find(d=>d.date===selected)!;
  const scoped=days.filter(d=>view!=='month'||d.date.slice(0,7)===selected.slice(0,7));
  const filtersOn=!filters.events||!filters.tasks||!filters.blocks||!filters.completed||!!filters.project;
  const filtered=filtersOn||!!filters.search.trim();
  const busy=saving||opening;

  useEffect(()=>{
    const timer=setInterval(()=>setNow(new Date()),30000);
    const reload=()=>setRefresh(n=>n+1);
    window.addEventListener('metis-workspace-updated',reload);
    return ()=>{clearInterval(timer);window.removeEventListener('metis-workspace-updated',reload)};
  },[]);
  useEffect(()=>{
    let live=true;
    listEntries(owner,'project').then(page=>{
      if(live)setProjects(new Map(page.items.map(p=>[p.id,p.title])));
    }).catch(()=>{if(live)setProjects(new Map())});
    return ()=>{live=false};
  },[owner.projectRef,owner.userId,refresh]);
  useEffect(()=>{
    if(!initialId)return;
    let live=true;
    getEvent(owner,initialId).then(base=>{
      if(!live)return;
      setSelected(base.eventDate);setEditor({id:base.id,base,draft:draftOf(base)});
    }).catch(e=>{if(live)setOpenError(failure(e))}).finally(()=>{if(live)setOpening(false)});
    return ()=>{live=false};
  },[initialId,owner.projectRef,owner.userId]);
  useEffect(()=>{
    let live=true;
    setLoading(true);setError('');
    async function range(){
      const items:Task[]=[],entries:CalendarEvent[]=[];
      for(let i=0;i<dates.length&&live;i+=42){
        const a=dates[i],b=dates[Math.min(i+41,dates.length-1)];
        const [t,e]=await Promise.all([scheduledTasks(owner,a,b),listEvents(owner,a,b,zone)]);
        items.push(...t.filter(x=>x.dueDate&&x.dueDate>=a&&x.dueDate<=b));
        entries.push(...e.filter(x=>x.eventDate>=a&&x.eventDate<=b));
      }
      return {items,entries};
    }
    range().then(({items,entries})=>{
      if(live){setTasks(items);setEvents(entries)}
    }).catch(e=>{
      if(live){setError(failure(e));setEvents([]);setTasks([])}
    }).finally(()=>{if(live)setLoading(false)});
    return ()=>{live=false};
  },[owner.projectRef,owner.userId,from,to,zone,refresh]);

  const select=(date:string)=>{
    if(date>='1900-01-01'&&date<='9998-12-31'&&iso(local(date))===date)setSelected(date);
  };
  async function open(occurrence:CalendarEvent){
    if(occurrence.id.startsWith('holiday-')||occurrence.id.startsWith('remote-')){select(occurrence.eventDate);notify(occurrence.title);return}
    if(busy)return;
    setOpening(true);setOpenError('');
    try{
      const base=await getEvent(owner,occurrence.id);
      if(base.revision!==occurrence.revision){
        setRefresh(n=>n+1);setOpenError(ui("Etkinlik değişti. Güncel halini tekrar aç.","The event changed. Reopen the latest version."));return;
      }
      remember(owner,'event',base.id);select(occurrence.eventDate);setEditor({id:base.id,base,occurrence,draft:draftOf(base)});
    }catch(e){setOpenError(failure(e))}finally{setOpening(false)}
  }
  function add(date:string,time?:string){
    if(busy)return;
    select(date);setOpenError('');
    setEditor({id:newId(),draft:{title:'',details:'',eventDate:date,startTime:time??null,
      endTime:time?finishAt(time):null,plan:{...defaultPlan(),timeZone:zone}}});
  }
  function copy(event:CalendarEvent){
    if(busy)return;
    const overnight=event.endDate&&event.endDate!==event.eventDate;
    const source=overnight?event.plan?.timeZone??zone:zone;
    const original=event.plan?.exceptions.find(ex=>ex.date===event.occurrenceDate);
    if(overnight){
      setOpening(true);
      getEvent(owner,event.id).then(base=>{
        setEditor({id:newId(),draft:{...draftOf(base),eventDate:original?.movedDate??event.occurrenceDate??event.eventDate,
          startTime:original?original.startTime:base.startTime,endTime:original?original.endTime:base.endTime,
          plan:{...defaultPlan(),timeZone:source,category:base.plan?.category??'event'}}});
      }).catch(e=>setOpenError(failure(e))).finally(()=>setOpening(false));
    }else setEditor({id:newId(),draft:{...draftOf(event),plan:{...defaultPlan(),timeZone:zone,category:event.plan?.category??'event'}}});
  }
  async function toggle(task:Task){
    if(busy)return;
    setSaving(true);setOpenError('');
    try{
      const saved=await completeTask(owner,task.id,!task.completed);
      setTasks(previous=>previous.map(item=>item.id===saved.id?saved:item));
      setRefresh(n=>n+1);
    }catch(e){setOpenError(failure(e))}finally{setSaving(false)}
  }
  const reschedule:Reschedule=async (event,date,start,end)=>{
    if(event.id.startsWith('remote-'))return;
    if(busy)return;
    setSaving(true);setOpenError('');
    try{
      const base=await getEvent(owner,event.id);
      if(base.revision!==event.revision)throw Error(ui("Etkinlik değişti. Yenile ve tekrar dene.","Event changed. Refresh and retry."));
      const plan=base.plan??defaultPlan();
      if(plan.timeZone!=='floating'&&plan.timeZone!==zone)
        throw Error(ui("Taşımak için görünümün saat dilimini ","To move this event, change the time zone to ")+plan.timeZone+ui(" olarak değiştir."," first."));
      const draft={...draftOf(base),eventDate:date,startTime:start,endTime:end};
      const count=await eventOverlaps(owner,event.id,draft);
      const series=repeating(base);
      if((count||series)&&!await confirmAction((count?count+ui(" çakışma var. "," conflicts. "):'')+(series?ui("Yalnız bu tekrar değişsin mi?","Change this occurrence only?"):ui("Yeni saati kaydetmek istiyor musun?","Save the new time?")),ui("Kaydet","Save")))return;
      const original=event.occurrenceDate??event.eventDate;
      await saveEvent(owner,base,series?{...draftOf(base),plan:{...plan,exceptions:[...plan.exceptions.filter(x=>x.date!==original),{date:original,cancelled:false,movedDate:date,startTime:start,endTime:end}]}}:draft);
      select(date);setRefresh(n=>n+1);
    }catch(e){setOpenError(failure(e))}finally{setSaving(false)}
  };
  const controls:Controls={reschedule,tone:e=>({'--tone':layers.get(layerId(settings,e.id))?.color} as React.CSSProperties),select,detail:day=>{select(day);setView('day')},add,open,tasks:onTasks,toggle,busy};
  const display={days,selected,today:current.day,controls};
  const reset=()=>setFilters(emptyFilter);
  const unit=view==='year'?ui("yıl","years"):view==='day'?ui("gün","days"):view==='week'?'hafta':'ay';
  const closeSearch=()=>{setSearching(false);setFilters({...filters,search:''})};
  const showDay=view!=='week';
  return <section className="calendar-layout cal" aria-busy={loading||busy}>
    <div className="cal-toolbar">
      <div className="cal-tools">
        <button className="cal-icon" aria-label={ui("Önceki ","Previous ")+unit} onClick={()=>select(moveDate(selected,view,-1))}><ChevronLeft size={18}/></button>
        <button className="cal-today" onClick={()=>select(current.day)}>{ui("Bugün","Today")}</button>
        <button className="cal-icon" aria-label={ui("Sonraki ","Next ")+unit} onClick={()=>select(moveDate(selected,view,1))}><ChevronRight size={18}/></button>
        <div className="cal-date-picker"><button title={ui("Tarihe git","Go to date")} onClick={e=>openTemporalPicker(picker.current,e.currentTarget)}>
          {period(selected,view,from,to)} <ChevronDown size={15}/></button>
          <input ref={picker} type="date" aria-label={ui("Tarihe git","Go to date")} tabIndex={-1} min="1900-01-01" max="9998-12-31" value={selected} onChange={e=>select(e.target.value)}/>
        </div>
      </div>
      <div className="cal-tools">
        <button className="text-button" aria-expanded={tools} onClick={()=>setTools(!tools)}>{ui("Takvimler ve bağlantılar","Calendars and connections")}</button>
        <button className="cal-icon" aria-label={ui("Takvimde ara","Search calendar")} title={ui("Takvimde ara","Search calendar")} aria-expanded={searching}
          onClick={()=>searching?closeSearch():setSearching(true)}><Search size={17}/></button>
        <button className="cal-icon" aria-label={ui("Takvim filtreleri","Calendar filters")} title={ui("Filtreler ve saat dilimi","Filters and time zone")} aria-expanded={filtering}
          data-active={filtersOn||!!zoneLabel} onClick={()=>setFiltering(!filtering)}><SlidersHorizontal size={17}/></button>
        <button className="primary-button" disabled={busy} onClick={()=>add(selected)}><Plus size={16}/> {ui("Yeni etkinlik","New event")}</button>
      </div>
    </div>
    <div hidden={!tools}>
      <LinkedCalendar provider="google" owner={owner} from={from} to={to} zone={zone} local={events} setRows={setGoogle}/>
      <LinkedCalendar provider="outlook" owner={owner} from={from} to={to} zone={zone} local={events} setRows={setOutlook}/>
      <CalendarTools owner={owner} settings={settings} change={change} zone={zone} reload={()=>setRefresh(n=>n+1)}
      events={scoped.flatMap(d=>d.events.filter(e=>!e.id.startsWith('holiday-')&&!e.id.startsWith('remote-')))}
      birthday={()=>{
        const plan=defaultPlan();plan.timeZone='floating';plan.recurrence.frequency='yearly';
        setEditor({id:newId(),layer:'birth',draft:{title:'',details:'',eventDate:selected,startTime:null,endTime:null,plan}});
      }}/></div>
    <div className="cal-mode">
      <div role="group" aria-label={ui("Takvim görünümü","Calendar view")}>{(Object.keys(views) as View[]).map(key=>
        <button key={key} aria-pressed={view===key} onClick={()=>setView(key)}>{views[key]}</button>)}</div>
      <div className="cal-counts">
        <span className="cal-event">{scoped.reduce((n,d)=>n+d.events.filter(e=>!isBlock(e)).length,0)} {ui("etkinlik","events")}</span>
        <span className="cal-block">{scoped.reduce((n,d)=>n+d.events.filter(isBlock).length,0)} {ui("odak","focus")}</span>
        <span className="cal-task">{scoped.reduce((n,d)=>n+d.tasks.filter(t=>!t.completed).length,0)} {ui("açık görev","open tasks")}</span>
        {zoneLabel&&<span>{zoneLabel}</span>}
      </div>
    </div>
    {searching&&<div className="cal-search"><Search size={16}/>
      <input aria-label={ui("Görünen tarihlerde ara","Search visible dates")} autoFocus type="search" maxLength={200} placeholder={ui("Görünen tarihlerde etkinlik, not veya görev ara","Search events, notes or tasks on visible dates")}
        value={filters.search} onChange={e=>setFilters({...filters,search:e.target.value})}
        onKeyDown={e=>{if(e.key==='Escape')closeSearch()}}/>
      <button className="cal-icon" aria-label={ui("Aramayı kapat","Close search")} onClick={closeSearch}><X size={16}/></button></div>}
    {filtering&&<div className="cal-filters">
      {([['events',ui("Etkinlikler","Events")],['blocks',ui("Odak zamanları","Focus sessions")],['tasks',ui("Görevler","Tasks")],['completed',ui("Tamamlananlar","Completed")]] as const).map(([key,title])=>
        <label key={key}><input type="checkbox" checked={filters[key]} disabled={key==='completed'&&!filters.tasks}
          onChange={()=>setFilters({...filters,[key]:!filters[key]})}/>{title}</label>)}
      <label>{ui("Proje","Project")}<select disabled={!filters.tasks} value={filters.project} onChange={e=>setFilters({...filters,project:e.target.value})}>
        <option value="">{ui("Tüm görevler","All tasks")}</option>
        {[...new Set([...projects.keys(),...tasks.flatMap(t=>t.projectId?[t.projectId]:[]),filters.project])].filter(Boolean)
          .map(id=><option value={id} key={id}>{projects.get(id)??ui("Bağlı proje","Linked project")}</option>)}</select></label>
      <label>{ui("Saat dilimi","Time zone")}<select value={zone} onChange={e=>setZone(e.target.value)}>{zoneOptions.map(z=><option key={z}>{z}</option>)}</select></label>
      <button className="text-button" onClick={()=>{reset();setZone(deviceZone())}}>{ui("Sıfırla","Reset")}</button>
    </div>}
    {!filtering&&filtersOn&&<button className="text-button" onClick={reset}>{ui("Filtreleri temizle","Clear filters")} <X size={14}/></button>}
    {(error||openError)&&<p role="alert" className="workspace-error">{error||openError} <button className="text-button" onClick={()=>{setOpenError('');setRefresh(n=>n+1)}}>{ui("Yenile","Refresh")}</button></p>}
    <div className={'cal-content cal-'+view}>
      <div className="cal-board">
        {view==='year'?<Year days={days} today={current.day} selected={selected} choose={(date,month)=>{select(date);setView(month?'month':'day')}}/>:view==='month'?<MonthGrid {...display}/>:view==='agenda'?<Agenda {...display}/>:
          <TimeGrid {...display} minute={current.minute}/>}
      </div>
      {showDay&&<aside className="calendar-agenda cal-plan">
        <DayPlan day={active} owner={owner} projects={projects} controls={controls} copy={copy}
          filtered={filtered} reset={reset} hideCadence={filtered}/>
      </aside>}
    </div>
    {editor&&<CalendarEditor settings={settings} assign={(id,layer)=>change({...settings,assignment:{...settings.assignment,[id]:layer}})} owner={owner} editor={editor} close={()=>setEditor(undefined)}
      onTask={id=>requestAnimationFrame(()=>onTasks('record:'+id))} updated={date=>{
        setEditor(undefined);
        if(date)select(date);
        if(date&&!editor.base&&filtered)reset();
        setRefresh(n=>n+1);
      }}/>}
  </section>
}
