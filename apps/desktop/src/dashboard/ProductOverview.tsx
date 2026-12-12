import {NotificationSummary} from '../notifications/NotificationSummary';
import {financeTotals} from '../finance/totals';
import {LayoutEditor} from './Settings';
import type {Layout,Widget} from './preferences';
import {SlidersHorizontal} from 'lucide-react';
import {CadenceDay} from '../cadence/CadenceDay';
import { workspaceSummary, summaryDates, type WorkspaceSummary } from '../workspace/summary';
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
  const [editing,setEditing]=useState(false);
  const [today,setToday]=useState(()=>summaryDates().today);
  const [overdue,setOverdue]=useState<Task[]>([]);
  const [projects,setProjects]=useState<Entry[]>([]);
  const [money,setMoney]=useState<{income:number;expense:number}|null>(null);
  const showRecent=!layout.hidden.includes('recentNotes');
  const [recentNotes,setRecentNotes]=useState<Entry[]>([]);
  const showFinance=!layout.hidden.includes('finance');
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
    Promise.all([listTasks(owner,0,null,{...filters,date:'today'}),listTasks(owner,0,null,{...filters,date:'week'}),listEvents(owner,dates.today,dates.today),workspaceSummary(owner),goalSummary(owner),listEntries(owner,'note','',0,'pinned'),listTasks(owner,0,null,{...filters,date:'overdue'}),listEntries(owner,'project','',0,'active'),showFinance?financeTotals(owner,today.slice(0,7)).catch(()=>null):null,
      showRecent?listEntries(owner,'note','',0,'all','recent'):null])
      .then(([todayPage,soonPage,eventItems,stats,goalItems,notePage,late,activeProjects,rows,recent])=>{if(active){setOverdue(late.items);setProjects(activeProjects.items);setMoney(rows?.reduce((sum,row)=>{sum[row.kind]+=row.amountCents;return sum;},{income:0,expense:0})??null);setTasks(todayPage.items);setSoon(soonPage.items);setEvents(eventItems);setSummary(stats);setGoals(goalItems);setNotes(notePage.items);setRecentNotes(recent?.items??[]);}})
      .catch(() => { if (active) setError('Genel bakış yüklenemedi. Yeniden dene.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [owner.projectRef, owner.userId, refresh,today,showFinance,showRecent]);

  const todayTasks=tasks;
  const todayEvents=events;
  const activeGoals = goals?.upcoming ?? [];
  const currency=(n:number)=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(n/100);
  const cards:Record<Widget,React.ReactNode>={
    metrics:<div className="overview-metrics"><button onClick={() => navigate('Calendar')}><CalendarClock/><span><strong>{(summary?.today ?? 0)+events.length}</strong> bugün</span></button><button onClick={() => navigate('Tasks:overdue')}><CheckCheck/><span><strong>{summary?.overdue ?? 0}</strong> geciken görev</span></button><button onClick={() => navigate('Projects')}><FolderKanban/><span><strong>{summary?.activeProjects ?? 0}</strong> aktif proje</span></button><button onClick={() => navigate('Goals')}><Target/><span><strong>{goals?.active ?? 0}</strong> aktif hedef</span></button></div>,
    today:<article className="panel"><div className="section-heading"><h2>Bugünün planı</h2><button className="text-button" onClick={() => navigate('Calendar')}>Takvim <ArrowRight size={14}/></button></div>{todayTasks.length || todayEvents.length ? <ul className="overview-list">{todayEvents.slice(0,5).map(event => <li key={`event-${event.id}-${event.occurrenceDate}`}><span>{event.startTime ?? 'Tüm gün'}</span><button className="text-button" onClick={()=>navigate(`Calendar:record:${event.id}`)}>{event.title}</button></li>)}{todayTasks.slice(0,5).map(task => <li key={`task-${task.id}`}><span>Görev</span><button className="text-button" onClick={()=>navigate(`Tasks:record:${task.id}`)}>{task.title}</button></li>)}</ul> : <p className="section-description">Bugün için plan yok.</p>}{((summary?.today ?? 0) > 5 || events.length > 5) && <p className="section-description">Tüm planları takvimde görebilirsin.</p>}</article>,
    upcoming:<article className="panel"><div className="section-heading"><h2>Sıradaki işler</h2><button className="text-button" onClick={() => navigate('Tasks:week')}>Görevler <ArrowRight size={14}/></button></div>{soon.length ? <ul className="overview-list">{soon.slice(0, 5).map(task => <li key={task.id}><span>{new Date(`${task.dueDate}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</span><button className="text-button" onClick={()=>navigate(`Tasks:record:${task.id}`)}>{task.title}</button></li>)}</ul> : <p className="section-description">Önümüzdeki yedi günde görev yok.</p>}</article>,
    weekly:<article className="panel">
      <div className="section-heading"><h2>Haftalık ilerleme</h2><button className="text-button" onClick={()=>navigate('Tasks:stats')}>İstatistikler <ArrowRight size={14}/></button></div>
      {summary?.weekTotal?<div className="analytics-progress">
        <span>Bu haftaya planlanan görevler · Pazartesi – Pazar</span>
        <strong>{summary.weekCompleted} / {summary.weekTotal} tamamlandı</strong>
        <i><b style={{width:summary.weekCompleted/summary.weekTotal*100+'%'}}/></i>
      </div>:<p>Bu haftaya planlanmış görev yok.</p>}
    </article>,
    notes:<article className="panel analytics-goals"><div className="section-heading"><h2>Sabit notlar</h2><button className="text-button" onClick={()=>navigate('Notes:pinned')}>Notları aç <ArrowRight size={14}/></button></div>{notes.length?<ul className="overview-list projects">{notes.slice(0,5).map(note=><li key={note.id}><button className="text-button" onClick={()=>navigate(`Notes:record:${note.id}`)}>{note.title}</button><span>{new Date(note.updatedAt).toLocaleDateString('tr-TR')}</span></li>)}</ul>:<p className="section-description">Önemli notlarını sabitle; burada görünsün.</p>}</article>,
    recentNotes:<article className="panel analytics-goals"><div className="section-heading"><h2>Son düzenlenen notlar</h2><button className="text-button" onClick={()=>navigate('Notes')}>Notları aç <ArrowRight size={14}/></button></div>{recentNotes.length?<ul className="overview-list projects">{recentNotes.slice(0,5).map(note=><li key={note.id}><button className="text-button" onClick={()=>navigate(`Notes:record:${note.id}`)}>{note.title}</button><span>{new Date(note.updatedAt).toLocaleDateString('tr-TR')}</span></li>)}</ul>:<p className="section-description">Henüz not yok.</p>}</article>,
    goals:<article className="panel analytics-goals"><div className="section-heading"><h2>Öncelikli hedefler</h2><button className="text-button" onClick={() => navigate('Goals')}>Tümü <ArrowRight size={14}/></button></div><p className="section-description">{goals?.active ?? 0} aktif · {goals?.overdue ?? 0} geciken · Ortalama %{goals?.averageProgress ?? 0} ilerleme. Tarihi en yakın beş aktif hedef gösterilir.</p>{activeGoals.length ? <ul className="overview-list projects">{activeGoals.slice(0, 5).map(goal => <li key={goal.id}><button className="text-button" onClick={()=>navigate(`Goals:record:${goal.id}`)}>{goal.title}</button><span>%{(goal.source?.percent??goal.progress)}</span></li>)}</ul> : <p className="section-description">İlk hedefin için alan hazır.</p>}</article>,
    habits:<CadenceDay owner={owner} day={today}/>,
    reminders:<NotificationSummary onOpen={()=>navigate('Notifications')}/>,
    overdue:<article className="panel"><div className="section-heading"><h2>Geciken görevler</h2><button className="text-button" onClick={()=>navigate('Tasks:overdue')}>Tümü →</button></div>
      {overdue.length?<ul className="overview-list">{overdue.slice(0,5).map(t=><li key={t.id}><span>{new Date(t.dueDate+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'short'})}</span><button className="text-button" onClick={()=>navigate('Tasks:record:'+t.id)}>{t.title}</button></li>)}</ul>:<p className="section-description">Geciken görev yok.</p>}</article>,
    projects:<article className="panel"><div className="section-heading"><h2>Aktif projeler</h2><button className="text-button" onClick={()=>navigate('Projects')}>Tümü →</button></div>
      {projects.length?<ul className="overview-list projects">{projects.slice(0,5).map(p=><li key={p.id}><button className="text-button" onClick={()=>navigate('Projects:record:'+p.id)}>{p.title}</button><span>{new Date(p.updatedAt).toLocaleDateString('tr-TR')}</span></li>)}</ul>:<p className="section-description">Aktif proje yok.</p>}</article>,
    finance:<article className="panel"><div className="section-heading"><h2>Aylık finans özeti</h2><button className="text-button" onClick={()=>navigate('Finance:month:'+today.slice(0,7))}>Finans →</button></div>
      {money?<dl className="widget-money"><dt>Gelir</dt><dd>{currency(money.income)}</dd><dt>Gider</dt><dd>{currency(money.expense)}</dd><dt>Net</dt><dd>{currency(money.income-money.expense)}</dd></dl>:<p role="status">Finans özeti alınamadı. Yeniden dene.</p>}</article>,
  };
  return <section className="product-overview" aria-busy={loading}>
    <div className="section-heading"><h2>Günlük özet</h2><div className="work-actions">
      <button className="text-button" aria-expanded={editing} onClick={()=>setEditing(!editing)}><SlidersHorizontal size={15}/>{editing?'Düzeni kapat':'Bölümleri düzenle'}</button>
      <button className="text-button" disabled={loading} onClick={()=>setRefresh(v=>v+1)}><RefreshCw size={14}/> Yenile</button>
    </div></div>
    {editing&&<LayoutEditor layout={layout} change={change}/>}
    {error?<p className="workspace-error" role="alert">{error}</p>:loading?<p role="status">Planların okunuyor…</p>:
      <div className="widget-grid">{layout.order.filter(key=>!layout.hidden.includes(key)).map(key=><div key={key} className={'widget widget-'+key}>{cards[key]}</div>)}</div>}
  </section>;
}
