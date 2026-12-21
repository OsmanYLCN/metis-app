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
    return <section className="empty-state"><ChartNoAxesCombined size={32}/><h2>{ui("Analizlerini görmek için giriş yap.","Sign in to see analytics.")}</h2><p>{ui("Bu cihazdaki kayıtların özeti hesabına özel gösterilir.","This summary covers your account on this device.")}</p><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section>;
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
      if(!Number.isSafeInteger(rows.reduce((sum,r)=>sum+r.income+r.expense,0)))throw new Error(ui("Toplam çok büyük. Daha kısa bir dönem seç.","Total too large. Choose a shorter period."));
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
    loadArea().catch(failure => { if (active) setError(failure instanceof Error ? failure.message : ui("Analizler yüklenemedi.","Could not load analytics.")); })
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
    <div className="workspace-toolbar"><div><h2>{area==='tasks'?ui("Görev özeti","Task summary"):area==='tracking'?ui("İlerleme","Progress"):ui("Gelir ve gider raporu","Income and expenses")}</h2>{area!=='tracking'&&<p>{ui("Bu cihazdaki kayıtlardan hesaplanan görünüm.","Based on records on this device.")}</p>}</div><button className="secondary-button" disabled={loading} onClick={() => setRefresh(value => value + 1)}><RefreshCw size={15}/> {ui("Yenile","Refresh")}</button></div>
    {area==='finance'&&<div className="period-controls"><label>{ui("Finans dönemi","Reporting period")}<select value={period} onChange={e=>setPeriod(Number(e.target.value))}>
      {[3,6,12].map(n=><option value={n} key={n}>{n} {ui("ay","months")}</option>)}</select></label>
      <label>{ui("Bitiş ayı","End month")}<TemporalField type="month" min="1901-01" max="9999-12" value={end} onChange={e=>{if(e.target.validity.valid&&/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value))setEnd(e.target.value)}}/></label>
      <button className="text-button" onClick={()=>setEnd(monthKey(new Date()))}>{ui("Bu aya dön","This month")}</button>
    </div>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {error?null:loading ? <p className="section-description">{ui("Veriler okunuyor…","Loading data…")}</p> : <>
      {area==='finance'&&<><div className="analytics-metrics"><article className="panel"><span>{ui("Dönem geliri","Period income")}</span><strong>{money(income)}</strong></article><article className="panel"><span>{ui("Dönem gideri","Period expenses")}</span><strong>{money(expense)}</strong></article><article className="panel"><span>{ui("Dönem neti","Net for period")}</span><strong>{money(income-expense)}</strong></article></div>
      <article className="panel period-detail">
        <div className="section-heading"><h2>{months[0]?.label} – {current?.label}</h2><span>{count} {ui("işlem","transactions")}</span></div>
        <p>{current?.label} {ui("gideri","expenses")} {money(current?.expense??0)}. {previous?.label} {ui("ayına göre","compared with")} {delta===0?ui("değişim yok","no change"):money(Math.abs(delta))+(delta>0?' daha fazla':' daha az')}. {end===monthKey(new Date())&&ui("Bu ay henüz tamamlanmadı.","This month is still in progress.")}</p>
        <details><summary>{ui("Aylık döküm ve kategori payları","Monthly breakdown and category shares")}</summary>
         <div className="month-comparison"><table><thead><tr><th>{ui("Ay","Month")}</th><th>{ui("Gelir","Income")}</th><th>{ui("Gider","Expense")}</th><th>Net</th><th>{ui("İşlem","Action")}</th></tr></thead>
          <tbody>{months.map(m=><tr key={m.key}><th><button className="text-button" onClick={()=>navigate('Finance:month:'+m.key)}>{m.label} ↗</button></th><td>{money(m.income)}</td><td>{money(m.expense)}</td><td>{money(m.income-m.expense)}</td><td>{m.count}</td></tr>)}</tbody></table></div>
         <h3>{ui("Dönem giderlerinin dağılımı","Expenses by category")}</h3>
         {expense?[...expenses.entries()].sort((a,b)=>b[1]-a[1]).map(([name,amount])=><div key={name} className="analytics-progress"><span>{name}</span><strong>{money(amount)} · %{(amount*100/expense).toLocaleString('tr-TR',{maximumFractionDigits:1})}</strong><i><b style={{width:amount*100/expense+'%'}}/></i></div>):<p>{ui("Bu dönemde gider kaydı yok.","No expenses this period.")}</p>}
        </details>
      </article>
      <article className="panel"><div className="section-heading"><h2>{period} {ui("ay · gelir ve gider","months · income and expenses")}</h2><button className="text-button" onClick={() => navigate('Finance')}>{ui("Finans →","Finance →")}</button></div><div className="analytics-chart" role="img" aria-label={ui("Seçili dönemin gelir ve gider çubuk grafiği","Income and expenses for the selected period, bar chart")} style={{gridTemplateColumns:"repeat("+period+",minmax(0,1fr))"}}>{months.map(month => <div className="analytics-month" key={month.key}><div className="analytics-bars"><span className="income" style={{ height: `${Math.max(0, month.income / max * 100)}%` }} title={`${month.label} gelir: ${money(month.income)}`}/><span className="expense" style={{ height: `${Math.max(0, month.expense / max * 100)}%` }} title={`${month.label} gider: ${money(month.expense)}`}/></div><small title={month.label}>{period===12?month.label.split(' ')[0]:month.label}</small></div>)}</div><div className="analytics-legend"><span>{ui("■ Gelir","■ Income")}</span><span>{ui("■ Gider","■ Expenses")}</span></div></article>
      </>}
      {area==='tasks'&&<>
      <div className="analytics-progress"><span>{ui("Tamamlanan görev","Tasks completed")}</span><strong>{completed} / {summary?.total??0}</strong>
        <i><b style={{width:(summary?.total?completed/summary.total*100:0)+'%'}}/></i></div>
      <p className="section-description">{summary?.overdue ?? 0} {ui("geciken ·","overdue ·")} {summary?.today ?? 0} {ui("bugün ·","today ·")} {summary?.unscheduled ?? 0} {ui("tarihsiz açık görev. Sayılar tüm yerel kayıtları kapsar; proje listesinde son güncellenen beş aktif proje gösterilir.","open without dates. Totals include all local records. The five most recently updated active projects are shown.")}</p>
      <article className="panel"><div className="section-heading"><h2>{ui("Görev ve proje ilerlemesi","Task and project progress")}</h2><button className="text-button" onClick={() => navigate('Projects')}>{ui("Projeler →","Projects →")}</button></div><p className="section-description">{open} {ui("açık görev ·","open tasks ·")} {summary?.activeProjects ?? 0} {ui("aktif proje ·","active projects ·")} {summary?.pausedProjects ?? 0} {ui("beklemede ·","pending ·")} {summary?.doneProjects ?? 0} {ui("tamamlanan proje","completed projects")}</p><div className="analytics-progress"><span>{ui("Bağlı görevler","Linked tasks")}</span><strong>{completedProjectTasks} / {totalProjectTasks}</strong><i><b style={{ width: `${totalProjectTasks ? completedProjectTasks / totalProjectTasks * 100 : 0}%` }}/></i></div><ul className="analytics-projects">{activeProjects.slice(0,5).map(project => { const item = progress.find(value => value.projectId === project.id); return <li key={project.id}><button className="text-button" onClick={()=>navigate(`Projects:record:${project.id}`)}>{project.title}</button><strong>{item?.completed ?? 0} / {item?.total ?? 0}</strong></li>; })}</ul></article></>}
      {area==='tracking'&&<>
      <PracticeProgress owner={owner} navigate={navigate}/>
      <article className="panel analytics-goals"><div className="section-heading"><h2>{ui("Hedefler","Goals")}</h2><button className="text-button" onClick={() => navigate('Goals')}>{ui("Hedefler →","Goals →")}</button></div><p className="section-description">{goals?.active ?? 0} {ui("aktif ·","active ·")} {goals?.paused ?? 0} {ui("beklemede ·","pending ·")} {goals?.done ?? 0} {ui("tamamlandı ·","completed ·")} {goals?.overdue ?? 0} {ui("geciken · Aktif hedeflerde ortalama %","overdue · Average progress on active goals %")}{goals?.averageProgress ?? 0} {ui("ilerleme","complete")}</p><div className="analytics-goal-list">{activeGoals.slice(0,5).map(goal => <div key={goal.id}><button className="text-button" onClick={()=>navigate(`Goals:record:${goal.id}`)}>{goal.title}</button><strong>%{(goal.source?.percent??goal.progress)}</strong><i><b style={{ width: `${(goal.source?.percent??goal.progress)}%` }}/></i></div>)}{!activeGoals.length && <p className="section-description">{ui("Aktif hedef bulunmuyor.","No active goals.")}</p>}</div></article></>}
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
    <div className="tr-line tr-tools"><h2>{ui("Planlanan günler","Scheduled days")}</h2>
      <div className="work-actions">
        <select aria-label={ui("Plan türü","Plan type")} value={mode} onChange={e=>{setMode(e.target.value);setOffset(0)}}>
          <option value="habit">{ui("Alışkanlıklar","Habits")}</option><option value="routine">{ui("Rutinler","Routines")}</option>
        </select>
        <select aria-label={ui("Takip dönemi","Tracking period")} value={days} onChange={e=>setDays(Number(e.target.value))}>
          <option value={7}>{ui("Son 7 gün","Last 7 days")}</option><option value={30}>{ui("Son 30 gün","Last 30 days")}</option>
        </select>
      </div>
    </div>
    {failed?<p role="alert">{ui("Planlar okunamadı.","Could not load plans.")}</p>:!page?<p>{ui("Yükleniyor…","Loading…")}</p>:!page.items.length?<p>{ui("Bu türde plan yok.","No plans of this type.")}</p>:<>
      <div className="tr-line tr-goal-summary">
        <strong>{stats.count?'%'+stats.percent:'—'}</strong>
        {stats.count?stats.done+' / '+stats.count+ui(" plan tamamlandı"," plans completed"):ui("Bu dönemde planlı gün yok","No scheduled days this period")}
        {page.total>50&&<small>{ui("Bu sayfadaki planlar","Plans on this page")}</small>}
      </div>
      <div className="tr-bars" aria-label={ui("Günlük tamamlanma oranı","Daily completion rate")}>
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
          <span title={ui("En fazla son 366 gün","Up to the last 366 days")}>{item.streak} {ui("gün seri","day streak")}</span>
        </button>
      })}
    </>}
    {page&&<Pages offset={offset} total={page.total} change={setOffset} disabled={false}/>}
  </section>;
}
