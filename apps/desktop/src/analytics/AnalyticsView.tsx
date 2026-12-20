import {dateLocale,ui} from '../ui/language';
import {TemporalField} from '../ui/TemporalField';
import {label,moveDate} from '../calendar/calendarModel';
import {Meter,Pages} from '../cadence/TrackingUI';
import {totals} from '../cadence/trackingModel';
import {list as practices,localDay,type Page} from '../cadence/client';
type Filter={area:'tasks'|'tracking'|'finance';initialMonth?:string};
import { workspaceSummary, type WorkspaceSummary } from '../workspace/summary';
import { financeTotals } from '../finance/totals';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ChartNoAxesCombined, RefreshCw } from 'lucide-react';
import { loginStore } from '../identity/login';
import { loginSettings } from '../identity/config';
import { projectProgress, type ProjectProgress, type TaskOwner } from '../tasks/client';
import { listEntries, type Entry } from '../workspace/client';
import { goalSummary, type GoalSummary } from '../goals/client';

type Month = { key: string; label: string; income: number; expense: number; count: number; categories: {category:string;amountCents:number}[] };
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const money = (cents: number) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(cents / 100);
const monthKey = (date: Date) => iso(date).slice(0, 7);

async function financeMonth(owner: TaskOwner, date: Date): Promise<Month> {
  const key = monthKey(date);
  const result = await financeTotals(owner, key);
  const income = result.filter(row => row.kind === 'income').reduce((sum,row)=>sum+row.amountCents,0);
  const expense = result.filter(row => row.kind === 'expense').reduce((sum,row)=>sum+row.amountCents,0);
  return { key, label: date.toLocaleDateString(dateLocale, { month: 'short', year: 'numeric' }), income, expense, count: result.reduce((sum,row)=>sum+row.count,0), categories:result.filter(r=>r.kind==='expense') };
}

export function AnalyticsView({ onAccount, navigate, area, initialMonth, defaultMonths=6 }: Filter & {defaultMonths?:number; onAccount: () => void; navigate: (name: string) => void }) {
  const session = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  if (!window.__TAURI__ || session.phase !== 'signedIn' || session.expiresAt <= Date.now() || loginSettings.kind !== 'ready')
    return <section className="empty-state"><ChartNoAxesCombined size={32}/><h2>Analizlerini görmek için giriş yap.</h2><p>Bu cihazdaki kayıtların özeti hesabına özel gösterilir.</p><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section>;
  const owner = { projectRef: new URL(loginSettings.config.url).hostname.split('.')[0], userId: session.userId.toLowerCase() };
  return <Board area={area} initialMonth={initialMonth} key={`${owner.projectRef}:${owner.userId}`} owner={owner} navigate={navigate} defaultMonths={defaultMonths}/>;
}

function Board({ owner, navigate,area,initialMonth,defaultMonths }: Filter & {defaultMonths:number; owner: TaskOwner; navigate: (name: string) => void }) {
  const [period,setPeriod]=useState(defaultMonths);
  const [end,setEnd]=useState(()=>initialMonth||monthKey(new Date()));
  const [months, setMonths] = useState<Month[]>([]);
  const [summary,setSummary]=useState<WorkspaceSummary|null>(null);
  const [projects, setProjects] = useState<Entry[]>([]);
  const [progress, setProgress] = useState<ProjectProgress[]>([]);
  const [goals, setGoals] = useState<GoalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const load = useCallback(() => {
    let active = true;
    setLoading(true); setError('');
    const now = new Date();
    const last=new Date(end+'-01T12:00:00');
    const dates = Array.from({ length: period }, (_, index) => new Date(last.getFullYear(), last.getMonth()-period+index+1,1));
    async function loadMonths(){
      const rows:Month[]=[];
      for(let i=0;i<dates.length&&active;i+=3)rows.push(...await Promise.all(dates.slice(i,i+3).map(date=>financeMonth(owner,date))));
      if(!Number.isSafeInteger(rows.reduce((sum,r)=>sum+r.income+r.expense,0)))throw new Error('Toplam çok büyük. Daha kısa bir dönem seç.');
      return rows;
    }
    async function loadArea(){
      if(area==='finance'){
        const result=await loadMonths();
        if(active)setMonths(result);
      }else if(area==='tracking'){
        const result=await goalSummary(owner);
        if(active)setGoals(result);
      }else{
        const [tasks,page,stats]=await Promise.all([workspaceSummary(owner),listEntries(owner,'project','',0,'active'),projectProgress(owner,iso(now))]);
        if(active){setSummary(tasks);setProjects(page.items);setProgress(stats)}
      }
    }
    loadArea().catch(failure => { if (active) setError(failure instanceof Error ? failure.message : 'Analizler yüklenemedi.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [owner.projectRef, owner.userId, refresh,period,end,area]);
  useEffect(load, [load]);

  const current = months.at(-1);
  const previous=months.at(-2);
  const expenses=new Map<string,number>();
  for(const m of months)for(const c of m.categories)expenses.set(c.category,(expenses.get(c.category)??0)+c.amountCents);
  const income=months.reduce((sum,m)=>sum+m.income,0);
  const expense=months.reduce((sum,m)=>sum+m.expense,0);
  const count=months.reduce((sum,m)=>sum+m.count,0);
  const delta=current&&previous?current.expense-previous.expense:0;
  const completed = summary?.completed ?? 0;
  const open = (summary?.total ?? 0) - completed;
  const totalProjectTasks = progress.reduce((sum, item) => sum + item.total, 0);
  const completedProjectTasks = progress.reduce((sum, item) => sum + item.completed, 0);
  const max = Math.max(1, ...months.flatMap(month => [month.income, month.expense]));
  const activeProjects = projects.filter(project => project.state === 'active');
  const activeGoals = goals?.upcoming ?? [];
  return <section className="analytics-board" aria-busy={loading}>
    <div className="workspace-toolbar"><div><h2>{area==='tasks'?'Görev özeti':area==='tracking'?ui("İlerleme","Progress"):'Gelir ve gider raporu'}</h2>{area!=='tracking'&&<p>Bu cihazdaki kayıtlardan hesaplanan görünüm.</p>}</div><button className="secondary-button" disabled={loading} onClick={() => setRefresh(value => value + 1)}><RefreshCw size={15}/> {ui("Yenile","Refresh")}</button></div>
    {area==='finance'&&<div className="period-controls"><label>Finans dönemi<select value={period} onChange={e=>setPeriod(Number(e.target.value))}>
      {[3,6,12].map(n=><option value={n} key={n}>{n} {ui("ay","months")}</option>)}</select></label>
      <label>Bitiş ayı<TemporalField type="month" min="1901-01" max="9999-12" value={end} onChange={e=>{if(e.target.validity.valid&&/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value))setEnd(e.target.value)}}/></label>
      <button className="text-button" onClick={()=>setEnd(monthKey(new Date()))}>Bu aya dön</button>
    </div>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {error?null:loading ? <p className="section-description">{ui("Veriler okunuyor…","Loading data…")}</p> : <>
      {area==='finance'&&<><div className="analytics-metrics"><article className="panel"><span>Dönem geliri</span><strong>{money(income)}</strong></article><article className="panel"><span>Dönem gideri</span><strong>{money(expense)}</strong></article><article className="panel"><span>Dönem neti</span><strong>{money(income-expense)}</strong></article></div>
      <article className="panel period-detail">
        <div className="section-heading"><h2>{months[0]?.label} – {current?.label}</h2><span>{count} işlem</span></div>
        <p>{current?.label} gideri {money(current?.expense??0)}. {previous?.label} ayına göre {delta===0?'değişim yok':money(Math.abs(delta))+(delta>0?' daha fazla':' daha az')}. {end===monthKey(new Date())&&'Bu ay henüz tamamlanmadı.'}</p>
        <details><summary>Aylık döküm ve kategori payları</summary>
         <div className="month-comparison"><table><thead><tr><th>{ui("Ay","Month")}</th><th>{ui("Gelir","Income")}</th><th>{ui("Gider","Expense")}</th><th>Net</th><th>{ui("İşlem","Action")}</th></tr></thead>
          <tbody>{months.map(m=><tr key={m.key}><th><button className="text-button" onClick={()=>navigate('Finance:month:'+m.key)}>{m.label} ↗</button></th><td>{money(m.income)}</td><td>{money(m.expense)}</td><td>{money(m.income-m.expense)}</td><td>{m.count}</td></tr>)}</tbody></table></div>
         <h3>Dönem giderlerinin dağılımı</h3>
         {expense?[...expenses.entries()].sort((a,b)=>b[1]-a[1]).map(([name,amount])=><div key={name} className="analytics-progress"><span>{name}</span><strong>{money(amount)} · %{(amount*100/expense).toLocaleString('tr-TR',{maximumFractionDigits:1})}</strong><i><b style={{width:amount*100/expense+'%'}}/></i></div>):<p>Bu dönemde gider kaydı yok.</p>}
        </details>
      </article>
      <article className="panel"><div className="section-heading"><h2>{period} ay · gelir ve gider</h2><button className="text-button" onClick={() => navigate('Finance')}>Finans →</button></div><div className="analytics-chart" role="img" aria-label="Seçili dönemin gelir ve gider çubuk grafiği" style={{gridTemplateColumns:"repeat("+period+",minmax(0,1fr))"}}>{months.map(month => <div className="analytics-month" key={month.key}><div className="analytics-bars"><span className="income" style={{ height: `${Math.max(0, month.income / max * 100)}%` }} title={`${month.label} gelir: ${money(month.income)}`}/><span className="expense" style={{ height: `${Math.max(0, month.expense / max * 100)}%` }} title={`${month.label} gider: ${money(month.expense)}`}/></div><small title={month.label}>{period===12?month.label.split(' ')[0]:month.label}</small></div>)}</div><div className="analytics-legend"><span>■ Gelir</span><span>■ Gider</span></div></article>
      </>}
      {area==='tasks'&&<>
      <div className="analytics-progress"><span>Tamamlanan görev</span><strong>{completed} / {summary?.total??0}</strong>
        <i><b style={{width:(summary?.total?completed/summary.total*100:0)+'%'}}/></i></div>
      <p className="section-description">{summary?.overdue ?? 0} geciken · {summary?.today ?? 0} bugün · {summary?.unscheduled ?? 0} tarihsiz açık görev. Sayılar tüm yerel kayıtları kapsar; proje listesinde son güncellenen beş aktif proje gösterilir.</p>
      <article className="panel"><div className="section-heading"><h2>Görev ve proje ilerlemesi</h2><button className="text-button" onClick={() => navigate('Projects')}>Projeler →</button></div><p className="section-description">{open} açık görev · {summary?.activeProjects ?? 0} aktif proje · {summary?.pausedProjects ?? 0} {ui("beklemede ·","pending ·")} {summary?.doneProjects ?? 0} tamamlanan proje</p><div className="analytics-progress"><span>Bağlı görevler</span><strong>{completedProjectTasks} / {totalProjectTasks}</strong><i><b style={{ width: `${totalProjectTasks ? completedProjectTasks / totalProjectTasks * 100 : 0}%` }}/></i></div><ul className="analytics-projects">{activeProjects.slice(0,5).map(project => { const item = progress.find(value => value.projectId === project.id); return <li key={project.id}><button className="text-button" onClick={()=>navigate(`Projects:record:${project.id}`)}>{project.title}</button><strong>{item?.completed ?? 0} / {item?.total ?? 0}</strong></li>; })}</ul></article></>}
      {area==='tracking'&&<>
      <PracticeProgress owner={owner} navigate={navigate}/>
      <article className="panel analytics-goals"><div className="section-heading"><h2>{ui("Hedefler","Goals")}</h2><button className="text-button" onClick={() => navigate('Goals')}>Hedefler →</button></div><p className="section-description">{goals?.active ?? 0} aktif · {goals?.paused ?? 0} {ui("beklemede ·","pending ·")} {goals?.done ?? 0} {ui("tamamlandı ·","completed ·")} {goals?.overdue ?? 0} geciken · Aktif hedeflerde ortalama %{goals?.averageProgress ?? 0} ilerleme</p><div className="analytics-goal-list">{activeGoals.slice(0,5).map(goal => <div key={goal.id}><button className="text-button" onClick={()=>navigate(`Goals:record:${goal.id}`)}>{goal.title}</button><strong>%{(goal.source?.percent??goal.progress)}</strong><i><b style={{ width: `${(goal.source?.percent??goal.progress)}%` }}/></i></div>)}{!activeGoals.length && <p className="section-description">Aktif hedef bulunmuyor.</p>}</div></article></>}
    </>}
  </section>;
}

function PracticeProgress({owner,navigate}:{owner:TaskOwner;navigate:(path:string)=>void}){
  const [mode,setMode]=useState('habit');
  const [days,setDays]=useState(7);
  const [offset,setOffset]=useState(0);
  const [page,setPage]=useState<Page|null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let active=true;
    setPage(null);setFailed(false);
    practices(owner,localDay(),'',mode,offset).then(v=>{if(active)setPage(v)})
      .catch(()=>{if(active)setFailed(true)});
    return ()=>{active=false};
  },[owner.projectRef,owner.userId,mode,offset]);
  const items=page?.items??[];
  const stats=totals(items,days);
  const last=items[0]?.history.at(-1)?.day??localDay();
  const daily=Array.from({length:days},(_,i)=>{
    const day=moveDate(last,'day',i-days+1);
    const scheduled=items.flatMap(item=>item.history.filter(h=>h.day===day&&h.day<=item.today&&h.scheduled));
    return {day,count:scheduled.length,done:scheduled.filter(h=>h.done).length}
  });
  return <section className="tr-stats">
    <div className="tr-line tr-tools"><h2>Planlanan günler</h2>
      <div className="work-actions">
        <select aria-label="Plan türü" value={mode} onChange={e=>{setMode(e.target.value);setOffset(0)}}>
          <option value="habit">{ui("Alışkanlıklar","Habits")}</option><option value="routine">{ui("Rutinler","Routines")}</option>
        </select>
        <select aria-label="Takip dönemi" value={days} onChange={e=>setDays(Number(e.target.value))}>
          <option value={7}>{ui("Son 7 gün","Last 7 days")}</option><option value={30}>Son 30 gün</option>
        </select>
      </div>
    </div>
    {failed?<p role="alert">Planlar okunamadı.</p>:!page?<p>{ui("Yükleniyor…","Loading…")}</p>:!page.items.length?<p>Bu türde plan yok.</p>:<>
      <div className="tr-line tr-goal-summary">
        <strong>{stats.count?'%'+stats.percent:'—'}</strong>
        {stats.count?stats.done+' / '+stats.count+' plan tamamlandı':'Bu dönemde planlı gün yok'}
        {page.total>50&&<small>Bu sayfadaki planlar</small>}
      </div>
      <div className="tr-bars" aria-label="Günlük tamamlanma oranı">
        {daily.map(({day,done,count},i)=>{
          const text=label(day,{day:'numeric',month:'long'})+' · '+(count?done+' / '+count:ui("Plan yok","No plans"));
          return <div key={day} title={text} role="img" aria-label={text}>
            <span data-empty={!count}><i style={{height:(count?100*done/count:0)+'%'}}/></span>
            <small>{days===7?label(day,{weekday:'short'}):i%5===0||i===29?Number(day.slice(-2)):''}</small>
          </div>
        })}
      </div>
      {items.map(item=>{
        const result=totals([item],days);
        return <button className="tr-stat-row" key={item.id} onClick={()=>navigate('Habits:record:'+item.id)}>
          <strong>{item.payload.title}</strong><Meter value={result.percent}/>
          <span>{result.count?result.done+' / '+result.count+ui(" gün"," days"):ui("Plan yok","No plans")}</span>
          <span title="En fazla son 366 gün">{item.streak} {ui("gün seri","day streak")}</span>
        </button>
      })}
    </>}
    {page&&<Pages offset={offset} total={page.total} change={setOffset} disabled={false}/>}
  </section>;
}
