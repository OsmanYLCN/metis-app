import {financeKey} from '../finance/planCloud';
import {AgendaPreview,FinancePreview,FilesPreview,NotesPreview,TrackingPreview,offsetDay} from './Previews';
import {call as fileCall,type FilePage} from '../files/client';
import {TaskCompletion,WeekProgress} from './ProgressCharts';
import {Dates,DayProgress,Favorites,Shortcuts} from './PersonalOverview';
import {NotificationSummary} from '../notifications/NotificationSummary';
import {financeTotals} from '../finance/totals';
import {LayoutEditor} from './Settings';
import type {Layout,Widget} from './preferences';
import {SlidersHorizontal,Star} from 'lucide-react';
import {CadenceDay} from '../cadence/CadenceDay';
import { dayKey, workspaceSummary, summaryDates, type WorkspaceSummary } from '../workspace/summary';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ArrowRight, CalendarClock, CheckCheck, FolderKanban, RefreshCw, Target } from 'lucide-react';
import { loginStore } from '../identity/login';
import { loginSettings } from '../identity/config';
import { listTasks, type Task, type TaskOwner } from '../tasks/client';
import { listEvents, type CalendarEvent } from '../calendar/client';
import { listEntries, type Entry } from '../workspace/client';
import { goalSummary, type GoalSummary } from '../goals/client';


type Props={navigate:(route:string)=>void;layout:Layout;change:(layout:Layout)=>void};
export function ProductOverview(props:Props) {
  const session = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  if (!window.__TAURI__ || session.phase !== 'signedIn' || session.expiresAt <= Date.now() || loginSettings.kind !== 'ready') return null;
  const owner = { projectRef: new URL(loginSettings.config.url).hostname.split('.')[0], userId: session.userId.toLowerCase() };
  return <Board key={`${owner.projectRef}:${owner.userId}`} owner={owner} {...props}/>;
}

function Board({ owner, navigate,layout,change }: Props & {owner:TaskOwner}) {
  const [adding,setAdding]=useState(false);
  const [editing,setEditing]=useState(false);
  const [today,setToday]=useState(()=>summaryDates().today);
  const [overdue,setOverdue]=useState<Task[]>([]);
  const [projects,setProjects]=useState<Entry[]>([]);
  const [money,setMoney]=useState<{income:number;expense:number}|null>(null);
  const showAgenda=!layout.hidden.includes('agenda')||!layout.hidden.includes('dates');
  const visibleAny=(...keys:Widget[])=>keys.some(k=>!layout.hidden.includes(k));
  const showToday=visibleAny('today');
  const needEvents=showAgenda||visibleAny('metrics','today');
  const needSummary=visibleAny('metrics','today','completion','progress','weekly','dayProgress');
  const needGoals=visibleAny('metrics','goals','progress','dates');
  const needWeek=visibleAny('upcoming','dates');
  const needNotes=visibleAny('notes');
  const needLate=visibleAny('overdue');
  const needProjects=visibleAny('projects');
  const showFiles=!layout.hidden.includes('files');
  const [files,setFiles]=useState<FilePage|null>(null);
  const [agenda,setAgenda]=useState<CalendarEvent[]|null>(null);
  const showRecent=!layout.hidden.includes('recentNotes');
  const [recentNotes,setRecentNotes]=useState<Entry[]>([]);
  const showFinance=!localStorage.getItem(financeKey(owner)+'.pin')&&localStorage.getItem(financeKey(owner)+'.mask')!=='on'&&!layout.hidden.includes('finance');
  useEffect(()=>{
    const update=()=>setToday(summaryDates().today);
    const timer=window.setInterval(update,60000);
    window.addEventListener('focus',update);
    return()=>{window.clearInterval(timer);window.removeEventListener('focus',update)};
  },[]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [notes, setNotes] = useState<Entry[]>([]);
  const [summary,setSummary]=useState<WorkspaceSummary|null>(null);
  const [soon,setSoon]=useState<Task[]>([]);
  const [goals, setGoals] = useState<GoalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    const dates=summaryDates();
    const filters={query:'',status:'open',priority:'all',sort:'due',...dates};
    const calendar=!needEvents?{all:null,today:[]}:showAgenda
      ?listEvents(owner,today,dayKey(offsetDay(today,6))).then(all=>({all,today:all.filter(e=>e.eventDate===today)}))
        .catch(async()=>({all:null,today:await listEvents(owner,today,today)}))
      :listEvents(owner,today,today).then(items=>({all:null,today:items}));
    Promise.all([
      showToday?listTasks(owner,0,null,{...filters,date:'today'}):null,
      needWeek?listTasks(owner,0,null,{...filters,date:'week'}):null,
      calendar,needSummary?workspaceSummary(owner):null,needGoals?goalSummary(owner):null,
      needNotes?listEntries(owner,'note','',0,'pinned','updated',true):null,
      needLate?listTasks(owner,0,null,{...filters,date:'overdue'}):null,
      needProjects?listEntries(owner,'project','',0,'active','updated',true):null,
      showFinance?financeTotals(owner,today.slice(0,7)).catch(()=>null):null,
      showRecent?listEntries(owner,'note','',0,'all','recent',true).catch(()=>null):null,
      showFiles?fileCall<FilePage>('files_list',owner,{folder:'all',note:'',query:'',trashed:false,offset:0,orderedIds:null}).catch(()=>null):null,
    ]).then(([todayPage,soonPage,eventItems,stats,goalItems,notePage,late,activeProjects,rows,recent,filePage])=>{
      if(!active)return;
      setOverdue(late?.items.slice(0,5)??[]);setProjects(activeProjects?.items??[]);
      setMoney(rows?.reduce((sum,row)=>{sum[row.kind]+=row.amountCents;return sum;},{income:0,expense:0})??null);
      setTasks(todayPage?.items.slice(0,5)??[]);setSoon(soonPage?.items??[]);setEvents(eventItems.today);setAgenda(eventItems.all);
      setSummary(stats);setGoals(goalItems);setNotes(notePage?.items??[]);setRecentNotes(recent?.items??[]);setFiles(filePage);
    })
      .catch(() => { if (active) setError('Genel bakış yüklenemedi. Yeniden dene.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [owner.projectRef, owner.userId, refresh,today,showFinance,showRecent,showAgenda,showFiles,showToday,needEvents,needSummary,needGoals,needWeek,needNotes,needLate,needProjects]);

  const todayTasks=tasks;
  const todayEvents=events;
  const activeGoals = goals?.upcoming ?? [];
  const favorites=<Favorites owner={owner} items={layout.favorites} navigate={navigate} adding={adding} setAdding={setAdding}
    save={items=>change({...layout,favorites:items,hidden:layout.hidden.filter(k=>k!=='favorites')})}/>;
  const cards:Record<Widget,React.ReactNode>={
    dayProgress:summary&&<DayProgress summary={summary} today={today} navigate={navigate}/>,
    dates:<Dates events={agenda} goals={activeGoals} tasks={soon} today={today} navigate={navigate}/>,
    favorites,
    metrics:<div className="overview-metrics"><button onClick={() => navigate('Calendar')}><CalendarClock/><span><strong>{(summary?.today ?? 0)+events.length}</strong> bugün</span></button><button onClick={() => navigate('Tasks:overdue')}><CheckCheck/><span><strong>{summary?.overdue ?? 0}</strong> geciken görev</span></button><button onClick={() => navigate('Projects')}><FolderKanban/><span><strong>{summary?.activeProjects ?? 0}</strong> aktif proje</span></button><button onClick={() => navigate('Goals')}><Target/><span><strong>{goals?.active ?? 0}</strong> aktif hedef</span></button></div>,
    today:<article className="panel"><div className="section-heading"><h2>Bugünün planı</h2><button className="text-button" onClick={() => navigate('Calendar')}>Takvim <ArrowRight size={14}/></button></div>{todayTasks.length || todayEvents.length ? <ul className="overview-list">{todayEvents.slice(0,5).map(event => <li key={`event-${event.id}-${event.occurrenceDate}`}><span>{event.startTime ?? 'Tüm gün'}</span><button className="text-button" onClick={()=>navigate(`Calendar:record:${event.id}`)}>{event.title}</button></li>)}{todayTasks.slice(0,5).map(task => <li key={`task-${task.id}`}><span>Görev</span><button className="text-button" onClick={()=>navigate(`Tasks:record:${task.id}`)}>{task.title}</button></li>)}</ul> : <button className="text-button plan-today" onClick={()=>navigate('Tasks:new-date:'+today)}>+ Bugüne görev ekle</button>}{((summary?.today ?? 0) > 5 || events.length > 5) && <p className="section-description">Tüm planları takvimde görebilirsin.</p>}</article>,
    upcoming:<article className="panel"><div className="section-heading"><h2>Sıradaki işler</h2><button className="text-button" onClick={() => navigate('Tasks:week')}>Görevler <ArrowRight size={14}/></button></div>{soon.length ? <ul className="overview-list">{soon.slice(0, 5).map(task => <li key={task.id}><span>{new Date(`${task.dueDate}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</span><button className="text-button" onClick={()=>navigate(`Tasks:record:${task.id}`)}>{task.title}</button></li>)}</ul> : <p className="section-description">Yaklaşan görev yok.</p>}</article>,
    completion:summary&&<TaskCompletion summary={summary} open={()=>navigate('Tasks:stats')}/>,
    weekly:summary&&<WeekProgress summary={summary} today={today} open={()=>navigate('Calendar')}/>,
    agenda:<AgendaPreview todayVisible={!layout.hidden.includes('today')} today={today} events={agenda} navigate={navigate}/>,
    progress:summary&&goals&&<TrackingPreview summary={summary} goals={goals} navigate={navigate}/>,
    files:<FilesPreview files={files} navigate={navigate}/>,
    notes:<NotesPreview notes={notes} pinned navigate={navigate}/>,
    recentNotes:<NotesPreview notes={recentNotes} navigate={navigate}/>,
    goals:<article className="panel analytics-goals"><div className="section-heading"><h2>Öncelikli hedefler</h2><button className="text-button" onClick={() => navigate('Goals')}>Tümü <ArrowRight size={14}/></button></div>{activeGoals.length ? <ul className="overview-list projects">{activeGoals.slice(0, 5).map(goal => <li key={goal.id}><button className="text-button" onClick={()=>navigate(`Goals:record:${goal.id}`)}>{goal.title}</button><span className="goal-meter"><progress aria-label={goal.title} value={goal.source?.percent??goal.progress} max={100}/>%{goal.source?.percent??goal.progress}</span></li>)}</ul> : <p className="section-description">Aktif hedef yok.</p>}</article>,
    habits:<CadenceDay onOpen={()=>navigate('Habits')} hideEmpty={layout.hideEmpty} owner={owner} day={today}/>,
    reminders:<NotificationSummary hideEmpty={layout.hideEmpty} onOpen={()=>navigate('Notifications')}/>,
    overdue:<article className="panel"><div className="section-heading"><h2>Geciken görevler</h2><button className="text-button" onClick={()=>navigate('Tasks:overdue')}>Tümü →</button></div>
      {overdue.length?<ul className="overview-list">{overdue.slice(0,5).map(t=><li key={t.id}><span>{new Date(t.dueDate+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'short'})}</span><button className="text-button" onClick={()=>navigate('Tasks:record:'+t.id)}>{t.title}</button></li>)}</ul>:<p className="section-description">Geciken görev yok.</p>}</article>,
    projects:<article className="panel"><div className="section-heading"><h2>Aktif projeler</h2><button className="text-button" onClick={()=>navigate('Projects')}>Tümü →</button></div>
      {projects.length?<ul className="overview-list projects">{projects.slice(0,5).map(p=><li key={p.id}><button className="text-button" onClick={()=>navigate('Projects:record:'+p.id)}>{p.title}</button><span>{new Date(p.updatedAt).toLocaleDateString('tr-TR')}</span></li>)}</ul>:<p className="section-description">Aktif proje yok.</p>}</article>,
    finance:!showFinance?<button className="text-button" onClick={()=>navigate('Finance')}>Finans özeti gizli · Finansı aç</button>:money?<FinancePreview money={money} open={()=>navigate('Finance:month:'+today.slice(0,7))}/>:<p role="status">Finans özeti alınamadı. Yeniden dene.</p>,
  };
  const empty:Partial<Record<Widget,boolean>>={
    favorites:!layout.favorites.length,
    dates:agenda?.length===0&&!soon.length&&!activeGoals.some(g=>g.targetDate&&g.targetDate>=today&&g.targetDate<=dayKey(offsetDay(today,6))),
    files:files?.total===0,upcoming:!soon.length,notes:!notes.length,recentNotes:!recentNotes.length,
    goals:!activeGoals.length,overdue:!overdue.length,projects:!projects.length,
  };
  const visible=layout.order.filter(key=>!layout.hidden.includes(key)&&(!layout.hideEmpty||!empty[key]));
  return <section className="product-overview" aria-busy={loading}>
    <div className="overview-toolbar">
      {layout.showShortcuts&&<Shortcuts actions={layout.actions} navigate={navigate}/>}
      <div className="overview-tools">
        <button className="icon-button" aria-label="Favorileri düzenle" aria-expanded={adding} title="Favorileri düzenle" onClick={()=>setAdding(!adding)}><Star size={16}/></button>
        <button className="icon-button" aria-label="Bölümleri düzenle" title="Bölümleri düzenle" aria-expanded={editing} onClick={()=>setEditing(!editing)}><SlidersHorizontal size={17}/></button>
        <button className="icon-button" aria-label="Yenile" title="Yenile" disabled={loading} onClick={()=>setRefresh(v=>v+1)}><RefreshCw size={16}/></button>
      </div>
    </div>
    {adding&&favorites}
    {editing&&<LayoutEditor layout={layout} change={change}/>}
    {error?<p className="workspace-error" role="alert">{error}</p>:loading?<p role="status">Planların okunuyor…</p>:
      <div className="widget-grid">{visible.filter(k=>k!=='favorites'||!adding).map(key=><div key={key} data-wide={layout.wide.includes(key)} className={'widget widget-'+key}>{cards[key]}</div>)}
        <p className="overview-quiet">Gösterilecek kayıt yok. <button className="text-button" onClick={()=>setEditing(true)}>Düzenle</button></p>
      </div>}
  </section>;
}
