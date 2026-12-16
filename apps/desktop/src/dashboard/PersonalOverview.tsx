import {useEffect,useState} from 'react';
import {CalendarDays,CheckCheck,FolderKanban,StickyNote,Bell,Sparkles,Files,Target,Activity,Wallet,Columns3,CalendarPlus,Plus,Star,X} from 'lucide-react';
import {getTask,type TaskOwner,type Task} from '../tasks/client';
import {getEvent,type CalendarEvent} from '../calendar/client';
import {getEntry} from '../workspace/client';
import {getGoal,type Goal} from '../goals/client';
import {dayKey,type WorkspaceSummary} from '../workspace/summary';
import {offsetDay} from './Previews';
import {quickTypes,shortcuts,isQuickKind,type Favorite,type Shortcut} from './preferences';

type Nav={navigate:(route:string)=>void};
const icons={ 'Tasks:new':CheckCheck,'Notes:new':StickyNote,'Projects:new':FolderKanban,Calendar:CalendarDays,
  'Calendar:new':CalendarPlus,'Tasks:board':Columns3,Finance:Wallet,Habits:Activity,Files,Goals:Target,Notifications:Bell,Assistant:Sparkles };
export function Shortcuts({actions,navigate}:Nav&{actions:Shortcut[]}){
  return <div className="dashboard-actions" aria-label="Hızlı oluştur">{actions.map((key,i)=>{
    const Icon=icons[key];
    return <button key={key} className={i?'secondary-button':'primary-button'} onClick={()=>navigate(key)}><Icon size={17}/>{shortcuts[key]}</button>
  })}</div>
}

export function DayProgress({today,summary,navigate}:Nav&{today:string;summary:WorkspaceSummary}){
  const index=(new Date(today+'T12:00:00').getDay()+6)%7;
  const pair=summary.weekDays?.[index];
  if(!pair)return <small>Günlük dağılım okunamadı.</small>;
  const [total,done]=pair;
  return <section><div className="preview-heading"><button className="chart-heading" onClick={()=>navigate('Calendar:day:'+today)}>Bugünkü ilerleme</button><small>{done} / {total} görev</small></div>
    {total?<><progress className="day-meter" max={total} value={done} aria-label="Bugüne planlanan görevler"/>
      <small className="preview-muted">{done===total?'Bugünün görevlerini tamamladın.':(total-done)+' görev kaldı'}</small></>:
      <button className="text-button" onClick={()=>navigate('Tasks:new-date:'+today)}><Plus size={15}/>Bugüne görev ekle</button>}
  </section>
}

export function Dates({today,goals,tasks,events,navigate}:Nav&{today:string;goals:Goal[];tasks:Task[];events:CalendarEvent[]|null}){
  const end=dayKey(offsetDay(today,6));
  const dates=[
    ...goals.map(g=>({date:g.targetDate,title:g.title,route:'Goals:record:'+g.id,label:'Hedef'})),
    ...tasks.map(t=>({date:t.dueDate,title:t.title,route:'Tasks:record:'+t.id,label:'Görev'})),
    ...(events??[]).map(e=>({date:e.eventDate,title:e.title,route:'Calendar:record:'+e.id,label:e.startTime||'Etkinlik'})),
  ].filter(item=>item.date&&item.date>=today&&item.date<=end).sort((a,b)=>a.date!.localeCompare(b.date!)||a.label.localeCompare(b.label)).slice(0,5);
  return <section><div className="preview-heading"><button className="chart-heading" onClick={()=>navigate('Calendar')}>Yaklaşan tarihler</button><small>7 gün</small></div>
    {dates.map((d,i)=><button key={i} className="preview-line" onClick={()=>navigate(d.route)}>
      <small>{d.date===today?'Bugün':new Date(d.date+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'short'})}</small>
      <span>{d.title}</span><small>{d.label}</small>
    </button>)}
    {!events?<small className="preview-muted">Takvim okunamadı.</small>:!dates.length&&<small className="preview-muted">Önümüzdeki yedi gün boş.</small>}
  </section>
}

const routes={task:'Tasks',note:'Notes',project:'Projects',goal:'Goals',event:'Calendar'};
function lookup(owner:TaskOwner,{kind,id}:Favorite){
  switch(kind){
    case 'task':return getTask(owner,id);
    case 'goal':return getGoal(owner,id);
    case 'event':return getEvent(owner,id);
    default:return getEntry(owner,kind,id);
  }
}
type Match=Favorite&{title:string};
const key=({kind,id}:Favorite)=>kind+':'+id;
export function Favorites({owner,items,save,navigate,adding:editing,setAdding:setEditing}:Nav&{adding:boolean;setAdding:(v:boolean)=>void;owner:TaskOwner;items:Favorite[];save:(items:Favorite[])=>void}){

  const [names,setNames]=useState<Record<string,string>>({});
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<Match[]>([]);
  const [message,setMessage]=useState('');
  useEffect(()=>{
    let active=true;
    setNames({});
    void Promise.all(items.map(async f=>[key(f),await lookup(owner,f).then(r=>r.title).catch(()=>'')])).then(entries=>{
      if(active)setNames(Object.fromEntries(entries));
    });
    return ()=>{active=false};
  },[owner.projectRef,owner.userId,items]);
  useEffect(()=>{
    let active=true;
    setResults([]);setMessage('');
    if(!editing||!query.trim())return;
    setMessage('Aranıyor…');
    const timer=setTimeout(async()=>{
      try{
        const page=await window.__TAURI__!.core.invoke('workspace_search',{owner,query:query.trim(),kind:'all',offset:0}) as {items:Match[]};
        if(!active)return;
        const rows=page.items.filter(i=>isQuickKind(i.kind)&&/^[a-f0-9]{32}$/.test(i.id)&&typeof i.title==='string'&&!items.some(f=>key(f)===key(i))).slice(0,6);
        setResults(rows);setMessage(rows.length?'':'Eklenebilecek kayıt yok. Daha özel bir sözcük dene.');
      }catch{if(active)setMessage('Kayıtlar aranamadı.')}
    },200);
    return ()=>{active=false;clearTimeout(timer)};
  },[owner.projectRef,owner.userId,query,editing,items]);
  return <section className="favorite-list">
    <div className="preview-heading"><h2>Favoriler</h2>
      <button className="text-button" onClick={()=>navigate("Library")}>Kayıtları düzenle ↗</button>
      <button className="text-button" aria-expanded={editing} onClick={()=>{setEditing(!editing);setQuery('')}}>
        {editing?'Bitti':<><Plus size={14}/>Favori ekle</>}</button>
    </div>
    {editing&&<div className="favorite-picker">{items.length>=12?<small>Yeni kayıt için bir favoriyi kaldır.</small>:<>
      <input type="search" autoFocus aria-label="Favorilere kayıt ekle" placeholder="Görev, not, proje, hedef veya etkinlik ara" maxLength={100} value={query} onChange={e=>setQuery(e.target.value)}/>
      <small role="status">{message}</small>
      {results.map(r=><button key={key(r)} className="preview-line" onClick={()=>{save([...items,{kind:r.kind,id:r.id}]);setQuery('')}}>
        <Plus size={14}/><span>{r.title}</span><small>{quickTypes[r.kind]}</small></button>)}
    </>}</div>}
    {items.map(f=><div key={key(f)} className="favorite-entry">
      <button className="preview-line" disabled={!names[key(f)]} onClick={()=>navigate(routes[f.kind]+':record:'+f.id)}>
        <Star size={14}/><span>{(names[key(f)]??'Okunuyor…')||'Kayıt açılamadı'}</span><small>{quickTypes[f.kind]}</small></button>
      <button className="icon-button" aria-label={(names[key(f)]||quickTypes[f.kind])+' favorilerden kaldır'} onClick={()=>save(items.filter(i=>key(i)!==key(f)))}><X size={13}/></button>
    </div>)}
  </section>
}
