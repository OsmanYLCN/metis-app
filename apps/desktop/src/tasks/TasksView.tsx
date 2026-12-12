import {WorkBoard} from '../work/WorkBoard';
import {WorkEditor} from '../work/WorkEditor';
import {lifecycle} from '../work/client';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { CheckCheck, Copy, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { loginStore } from '../identity/login';
import { loginSettings } from '../identity/config';
import { getTask, cloudStatuses, completeTask, createTask, listTasks, renameTask, setTaskPlanning, type CloudStatus, type Task, type TaskOwner, type TaskPriority } from './client';
import { syncEvent } from '../storage/sync';
import { listEntries, type Entry } from '../workspace/client';

export function TasksView({ onAccount, intent = '', onList }: { onAccount: () => void; intent?: string; onList:()=>void }) {
  const [view,setView]=useState<'list'|'plan'>('list');
  const session = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  if (!globalThis.window?.__TAURI__) return <section className="empty-state">
    <CheckCheck size={32} /><h2>Görevlerin Windows uygulamasında.</h2>
    <p>Bu tarayıcı önizlemesinde görev kaydedilmez.</p>
    <button className="primary-button" onClick={onAccount}>Genel bakışa dön</button>
  </section>;
  if (session.phase !== 'signedIn' || session.expiresAt <= Date.now() || loginSettings.kind !== 'ready')
    return <section className="empty-state"><CheckCheck size={32} /><h2>Görevlerin için giriş yap.</h2>
      <p>Bu cihazdaki görevler her hesap için ayrı tutulur.<br />Oturum açıldıktan sonra kendi listeni görebilirsin.</p>
      <button className="primary-button" onClick={onAccount}>Hesabıma git</button></section>;
  const projectRef = new URL(loginSettings.config.url).hostname.split('.')[0];
  const userId = session.userId.toLowerCase();
  // Unmount on logout/account changes: stale async replies and drafts cannot cross accounts.
  const owner={projectRef,userId};
  const switchView=(v:'list'|'plan')=>{if(!document.querySelector('[data-workspace-dirty="true"]')||window.confirm('Kaydedilmemiş değişikliklerden vazgeçilsin mi?'))setView(v)};
  return <><div className="work-tabs"><button className="secondary-button" aria-pressed={view==='list'} onClick={()=>switchView('list')}>Görev listesi</button><button className="secondary-button" aria-pressed={view==='plan'} onClick={()=>switchView('plan')}>Planlama · Arşiv · Çöp kutusu</button></div>{view==='plan'?<WorkBoard key={`${projectRef}:${userId}:plan`} owner={owner} kind="task" projectId={intent.startsWith('project:')?intent.slice(8):''}/>:<TaskList key={`${projectRef}:${userId}`} owner={owner} intent={intent} onList={onList}/>}</>;
}

function TaskList({ owner, intent, onList }: { owner: TaskOwner; intent: string; onList:()=>void }) {
  const targetId=/^record:[a-f0-9]{32}$/.test(intent)?intent.slice(7):'';
  const initialDate=/^new-date:\d{4}-\d{2}-\d{2}$/.test(intent)?intent.slice(9):'';
  const [targetMode,setTargetMode]=useState(!!targetId);
  const [items, setItems] = useState<Task[]>([]);
  const [detailId,setDetailId]=useState(targetId);
  const [cloud, setCloud] = useState<Record<string, CloudStatus>>({});
  const [hasMore, setHasMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(true);
  useEffect(()=>{if(loaded&&(intent==='new'||!!initialDate))document.getElementById('task-title')?.focus()},[loaded,intent]);
  const [title, setTitle] = useState('');
  const initialProject = intent.startsWith('project:') ? intent.slice(8) : '';
  const [projectId, setProjectId] = useState(initialProject);
  const [dueDate, setDueDate] = useState(initialDate);
  const [priority, setPriority] = useState<TaskPriority>(0);
  const [projects, setProjects] = useState<Entry[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'open' | 'done' | 'all'>('open');
  const [projectFilter, setProjectFilter] = useState(initialProject || 'all');
  const [dateFilter, setDateFilter] = useState<'all' | 'overdue' | 'today' | 'week' | 'none'>(intent === 'overdue' || intent === 'today' || intent === 'week' ? intent : 'all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'high' | 'critical'>('all');
  const [sort, setSort] = useState<'due' | 'priority' | 'newest'>('due');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [action, setAction] = useState<{ kind: 'edit' | 'delete'; task: Task; draft: string; projectId: string; dueDate: string; priority: TaskPriority } | null>(null);
  const [actionError, setActionError] = useState('');
  const actionTrigger = useRef<HTMLButtonElement | null>(null);
  const request = useRef(0);
  const inFlight = useRef(false);
  const draftId = useRef<string | null>(null);
  const dirtyAction=!!action&&action.kind==='edit'&&(action.draft!==action.task.title||action.projectId!==(action.task.projectId??'')||action.dueDate!==(action.task.dueDate??'')||action.priority!==action.task.priority);
  const dirtyNew=!!title||projectId!==initialProject||dueDate!==initialDate||priority!==0;
  function cancelAction(){if(!dirtyAction||window.confirm('Kaydedilmemiş görev değişiklikleri silinsin mi?'))closeAction()}
  function copyTask(task:Task){
    if(busy||action)return;
    if(dirtyNew&&!window.confirm('Yeni görev taslağı değiştirilsin mi?'))return;
    setTitle((task.title+' — Kopya').slice(0,200));setProjectId(task.projectId??'');setDueDate(task.dueDate??'');setPriority(task.priority);draftId.current=null;setTargetMode(false);
    setNotice('Kopya taslağı hazır. Görev ekle ile kaydet.');requestAnimationFrame(()=>document.getElementById('task-title')?.focus());
  }
  function dateAfter(days:number){const d=new Date();d.setDate(d.getDate()+days);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
  function closeAction() {
    setAction(null); setActionError('');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (actionTrigger.current?.isConnected) actionTrigger.current.focus();
      else document.getElementById('task-title')?.focus();
    }));
  }
  function beginAction(kind: 'edit' | 'delete', task: Task, trigger: HTMLButtonElement) {
    if (inFlight.current || action) return;
    actionTrigger.current = trigger;
    setAction({ kind, task, draft: task.title, projectId: task.projectId ?? '', dueDate: task.dueDate ?? '', priority: task.priority }); setActionError(''); setNotice(''); setError('');
  }
  async function applyAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || inFlight.current) return;
    const trimmed = action.draft.trim();
    if (action.kind === 'edit' && (!trimmed || [...trimmed].length > 200 || /[\u0000-\u001f\u007f-\u009f]/.test(trimmed))) {
      setActionError('1–200 karakterlik bir görev başlığı yaz.'); return;
    }
    const attempt = ++request.current;
    inFlight.current = true; setBusy(true); setActionError(''); setNotice('');
    try {
      if (action.kind === 'edit') {
        const renamed = trimmed === action.task.title ? action.task : await renameTask(owner, action.task, trimmed);
        const saved = await setTaskPlanning(owner, renamed.id, action.projectId || null, action.dueDate || null, action.priority);
        if (attempt !== request.current) return;
        setItems(previous => previous.map(item => item.id === saved.id ? saved : item));
        setNotice('Görev planı kaydedildi.');
      } else {
        await lifecycle(owner,'task',action.task.id,'trashed');
        if (attempt !== request.current) return;
        setItems(previous => previous.filter(item => item.id !== action.task.id));
        setNotice('Görev çöp kutusuna taşındı. Planlama ekranından geri getirebilirsin.');
      }
      closeAction();
    } catch (failure) { if (attempt === request.current) setActionError(message(failure)); }
    finally { if (attempt === request.current) { inFlight.current = false; setBusy(false); } }
  }

  async function load(offset = 0, clearMessages = true) {
    const attempt = ++request.current;
    inFlight.current = true; setBusy(true);
    if (clearMessages) { setError(''); setNotice(''); }
    try {
      const [result, projectPage] = await Promise.all([targetMode ? getTask(owner,targetId).then(task=>({items:[task],hasMore:false})) : listTasks(owner, offset, projectFilter==='all'?null:projectFilter, {query,status:statusFilter,date:dateFilter,priority:priorityFilter,sort,today:todayKey,week:weekKey}), listEntries(owner, 'project')]);
      const statuses = await cloudStatuses(owner, result.items.map(task => task.id));
      if (attempt !== request.current) return;
      setItems(previous => offset ? [...previous, ...result.items.filter(task => !previous.some(old => old.id === task.id))] : result.items);
      setCloud(previous => offset ? { ...previous, ...Object.fromEntries(statuses.map(status => [status.taskId, status])) }
        : Object.fromEntries(statuses.map(status => [status.taskId, status])));
      setHasMore(result.hasMore); setLoaded(true); setProjects(projectPage.items);
      if(targetMode) setNotice('Seçili görev açıldı. Düzenleme düğmesiyle başlık, proje, tarih ve önceliği değiştirebilirsin.');
    } catch (failure) { if (attempt === request.current) setError(message(failure)); }
    finally { if (attempt === request.current) { setBusy(false); inFlight.current = false; } }
  }
  useEffect(() => { void load(); return () => { ++request.current;  }; }, [owner.projectRef, owner.userId, projectFilter, query, statusFilter, dateFilter, priorityFilter, sort, targetMode]);
  useEffect(()=>{
    let alive=true;
    function refreshStatuses(){
      if(inFlight.current||!items.length)return;
      const ids=items.map(item=>item.id);
      void Promise.all(Array.from({length:Math.ceil(ids.length/100)},(_,i)=>cloudStatuses(owner,ids.slice(i*100,(i+1)*100))))
        .then(pages=>{if(alive&&!inFlight.current)setCloud(Object.fromEntries(pages.flat().map(s=>[s.taskId,s])))})
        .catch(()=>{ /* The next pass will refresh delivery state. */ });
    }
    window.addEventListener(syncEvent,refreshStatuses);
    return ()=>{alive=false;window.removeEventListener(syncEvent,refreshStatuses)};
  },[items,owner.projectRef,owner.userId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const trimmed = title.trim();
    if (!trimmed || [...trimmed].length > 200 || /[\u0000-\u001f\u007f-\u009f]/.test(trimmed)) {
      setError('1–200 karakterlik bir görev başlığı yaz.'); return;
    }
    draftId.current ??= crypto.randomUUID().replaceAll('-', '');
    const attempt = ++request.current;
    inFlight.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const created = await createTask(owner, draftId.current, trimmed);
      const task = await setTaskPlanning(owner, created.id, projectId || null, dueDate || null, priority);
      if (attempt !== request.current) return;
      setItems(previous => [task, ...previous.filter(old => old.id !== task.id)]);
      setCloud(previous => ({ ...previous, [task.id]: { taskId: task.id, phase: 'pendingCreate', revision: null } }));
      setTitle(''); setProjectId(initialProject); setDueDate(initialDate); setPriority(0); draftId.current = null; setNotice('Görev ve planı bu cihaza kaydedildi.');

    } catch (failure) { if (attempt === request.current) setError(message(failure)); }
    finally { if (attempt === request.current) { inFlight.current = false; setBusy(false); } }
  }
  async function toggle(task: Task) {
    if (inFlight.current) return;
    const attempt = ++request.current;
    inFlight.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const saved = await completeTask(owner, task.id, !task.completed);
      if (attempt !== request.current) return;
      setItems(previous => previous.map(item => item.id === saved.id ? saved : item));
      setNotice(saved.completed ? 'Görev tamamlandı.' : 'Görev yeniden açıldı.');
    } catch (failure) { if (attempt === request.current) setError(message(failure)); }
    finally { if (attempt === request.current) { inFlight.current = false; setBusy(false); } }
  }
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const nextWeek = new Date(today); nextWeek.setDate(today.getDate()+7);
  const weekKey = `${nextWeek.getFullYear()}-${String(nextWeek.getMonth()+1).padStart(2,'0')}-${String(nextWeek.getDate()).padStart(2,'0')}`;
  const visible = items.filter(task => targetMode || task.id === action?.task.id || (
    (statusFilter === 'all' || task.completed === (statusFilter === 'done'))
    && (projectFilter === 'all' || (projectFilter === 'none' ? !task.projectId : task.projectId === projectFilter))
    && (priorityFilter === 'all' || task.priority >= (priorityFilter === 'critical' ? 3 : 2))
    && (dateFilter === 'all' || (dateFilter === 'none' ? !task.dueDate : dateFilter === 'overdue' ? !!task.dueDate && task.dueDate < todayKey && !task.completed : dateFilter === 'today' ? task.dueDate === todayKey : !!task.dueDate && task.dueDate >= todayKey && task.dueDate <= weekKey))
    && task.title.toLocaleLowerCase('tr-TR').includes(query.trim().toLocaleLowerCase('tr-TR'))
  )).sort((a, b) => sort === 'priority' ? b.priority - a.priority || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
    : sort === 'newest' ? b.createdAt.localeCompare(a.createdAt)
    : (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.priority - a.priority);
  return <section className="panel tasks-panel" aria-label="Yerel görevler" aria-busy={busy} data-workspace-dirty={dirtyAction||dirtyNew}>
    <div className="section-heading"><h2>{targetMode?'Görev ayrıntıları':'Görev listesi'}</h2>
      <button className="text-button" disabled={busy || !!action} onClick={() => void load()}><RefreshCw size={15} /> Listeyi yenile</button></div>
    {targetMode&&<button className="secondary-button" disabled={busy} onClick={onList}>Tüm görevlere dön</button>}
    {!targetMode&&<form className="task-form"  onSubmit={save}>
      <label htmlFor="task-title">Yeni görev</label>
      <div className="task-compose"><input id="task-title" autoFocus={(intent==='new'||!!initialDate)} value={title} maxLength={200} disabled={busy || !loaded || !!action}
        placeholder="Ne yapmak istiyorsun?" autoComplete="off"
        onChange={event => { setTitle(event.target.value); draftId.current = null; }} />
        <button className="primary-button" disabled={busy || !loaded || !title.trim() || !!action} type="submit"><Plus size={17} /> Görev ekle</button></div>
      <details className="list-options" open={!!initialDate||!!initialProject||undefined}><summary>Proje, tarih ve öncelik{dueDate||projectId||priority?' · Seçildi':''}</summary>
      <div className="task-planning-fields">
        <label>Proje<select value={projectId} disabled={busy || !!action} onChange={event => setProjectId(event.target.value)}><option value="">Projesiz</option>{projectId&&!projects.some(p=>p.id===projectId&&p.state!=='done')&&<option value={projectId}>Bağlı proje</option>}{projects.filter(item => item.state !== 'done').map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
        <label>Son tarih<input type="date" value={dueDate} disabled={busy || !!action} onChange={event => setDueDate(event.target.value)} /></label>
        <label>Öncelik<select value={priority} disabled={busy || !!action} onChange={event => setPriority(Number(event.target.value) as TaskPriority)}><option value={0}>Normal</option><option value={1}>Düşük</option><option value={2}>Yüksek</option><option value={3}>Kritik</option></select></label>
      </div>
    <div className="workspace-quick-links">{[[0,'Bugün'],[1,'Yarın'],[7,'Bir hafta sonra']].map(([days,label])=><button key={label} type="button" className="text-button" disabled={busy||!!action} onClick={()=>setDueDate(dateAfter(Number(days)))}>{label}</button>)}<button type="button" className="text-button" disabled={busy||!!action} onClick={()=>setDueDate('')}>Tarihi kaldır</button></div></details></form>}
    {error && <p className="task-message" role="alert">{error}</p>}
    {!targetMode&&<><div className="workspace-quick-links" aria-label="Hızlı görev görünümleri"><button className="secondary-button" disabled={busy||!!action} onClick={()=>{setStatusFilter('open');setDateFilter('today')}}>Bugün</button><button className="secondary-button" disabled={busy||!!action} onClick={()=>{setStatusFilter('open');setDateFilter('overdue')}}>Geciken</button><button className="secondary-button" disabled={busy||!!action} onClick={()=>{setStatusFilter('open');setDateFilter('week')}}>Bu hafta</button><button className="text-button" disabled={busy||!!action} onClick={()=>{setQuery('');setStatusFilter('all');setDateFilter('all');setProjectFilter('all');setPriorityFilter('all');setSort('due')}}>Filtreleri temizle</button></div>
    <div className="task-filters" aria-label="Görev filtreleri"><label>Görev ara<input disabled={busy||!!action} type="search" maxLength={200} value={query} onChange={event=>setQuery(event.target.value)} placeholder="Başlıkta ara" /></label><label>Durum<select disabled={busy||!!action} value={statusFilter} onChange={event=>setStatusFilter(event.target.value as typeof statusFilter)}><option value="open">Açık</option><option value="done">Tamamlanan</option><option value="all">Tümü</option></select></label><label>Tarih<select disabled={busy||!!action} value={dateFilter} onChange={event=>setDateFilter(event.target.value as typeof dateFilter)}><option value="all">Tüm tarihler</option><option value="overdue">Geciken</option><option value="today">Bugün</option><option value="week">7 gün içinde</option><option value="none">Tarihsiz</option></select></label><label>Proje<select disabled={busy || !!action} value={projectFilter} onChange={event=>setProjectFilter(event.target.value)}><option value="all">Tüm projeler</option><option value="none">Projesiz</option>{projects.map(project=><option value={project.id} key={project.id}>{project.title}</option>)}</select></label><label>Öncelik<select disabled={busy||!!action} value={priorityFilter} onChange={event=>setPriorityFilter(event.target.value as typeof priorityFilter)}><option value="all">Tüm öncelikler</option><option value="high">Yüksek ve kritik</option><option value="critical">Yalnızca kritik</option></select></label><label>Sırala<select disabled={busy||!!action} value={sort} onChange={event=>setSort(event.target.value as typeof sort)}><option value="due">Son tarih</option><option value="priority">Öncelik</option><option value="newest">En yeni</option></select></label></div>
    </>}<p className="task-feedback" role="status">{busy ? 'İşleniyor…' : notice || (loaded ? `${visible.length} görev gösteriliyor${hasMore ? ' · Diğer kayıtlar için “Daha fazla göster”' : ''}` : 'Görevler yüklenemedi. Listeyi yenileyebilirsin.')}</p>
    {loaded && items.length === 0 && !hasMore && <div className="tasks-empty"><CheckCheck size={28} /><h3>Bu listede görev yok.</h3><p>Yeni bir görev ekleyebilir veya filtreleri değiştirebilirsin.</p></div>}
    {loaded && items.length > 0 && visible.length === 0 && <p className="section-description">Bu filtrelerde görev bulunamadı.{hasMore ? ' Daha fazla görev yükleyebilirsin.' : ''}</p>}
    <ul className="task-list">{visible.map(task => <li key={task.id} className={task.completed ? 'is-complete' : ''}>
      <label><input type="checkbox" checked={task.completed} disabled={busy || !!action || ['pendingRename', 'pendingDelete', 'conflict'].includes(cloud[task.id]?.phase ?? '')} onChange={() => void toggle(task)}
        aria-label={`${task.title}: ${task.completed ? 'yeniden aç' : 'tamamla'}`} /><span className="task-title-block"><span>{task.title}</span><span className="task-meta">{[task.projectId && projects.find(project => project.id === task.projectId)?.title, task.dueDate && new Date(`${task.dueDate}T12:00:00`).toLocaleDateString('tr-TR'), task.priority > 1 && (task.priority === 3 ? 'Kritik' : 'Yüksek')].filter(Boolean).join(' · ') || 'Plansız'}</span></span></label>
      <span className="small-tag">{task.completed ? 'Tamamlandı' : 'Açık'}</span>
      {cloud[task.id]?.phase==='conflict'&&<span className="small-tag">Çakışma</span>}
      <div className="task-row-actions"><button className="text-button" disabled={busy||!!action} onClick={()=>{if(!document.querySelector('.work-editor[data-workspace-dirty="true"]')||window.confirm('Kaydedilmemiş ayrıntılardan vazgeçilsin mi?'))setDetailId(task.id)}}>Ayrıntılar</button><button className="icon-button" disabled={busy||!!action} aria-label={`${task.title}: kopyala`} title="Yeni taslak olarak kopyala" onClick={()=>copyTask(task)}><Copy size={16}/></button>
        <button className="icon-button" disabled={busy || !!action || ['pendingRename', 'pendingComplete', 'pendingDelete', 'conflict'].includes(cloud[task.id]?.phase ?? '')} aria-label={`${task.title}: düzenle`} title="Başlığı düzenle" onClick={event => beginAction('edit', task, event.currentTarget)}><Pencil size={16} /></button>
        <button className="icon-button" disabled={busy || !!action || ['pendingRename', 'pendingComplete', 'pendingDelete', 'conflict'].includes(cloud[task.id]?.phase ?? '')} aria-label={`${task.title}: sil`} title="Görevi sil" onClick={event => beginAction('delete', task, event.currentTarget)}><Trash2 size={16} /></button>
      </div>
      {action?.task.id === task.id && <form className="task-editor" onSubmit={applyAction}
        aria-label={action.kind === 'edit' ? 'Görev başlığını düzenle' : 'Görevi silme onayı'}
        onKeyDown={event => { if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();if(!busy)event.currentTarget.requestSubmit();} if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!busy) cancelAction(); } }}>
        {action.kind === 'edit' ? <><label htmlFor="task-edit-title">Görev başlığı</label>
          <input id="task-edit-title" autoFocus value={action.draft} maxLength={200} disabled={busy}
            onChange={event => setAction({ ...action, draft: event.target.value })} />
          <div className="task-planning-fields"><label>Proje<select value={action.projectId} onChange={event => setAction({ ...action, projectId: event.target.value })}><option value="">Projesiz</option>{action.projectId&&!projects.some(p=>p.id===action.projectId)&&<option value={action.projectId}>Bağlı proje</option>}{projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label><label>Son tarih<input type="date" value={action.dueDate} onChange={event => setAction({ ...action, dueDate: event.target.value })} /></label><label>Öncelik<select value={action.priority} onChange={event => setAction({ ...action, priority: Number(event.target.value) as TaskPriority })}><option value={0}>Normal</option><option value={1}>Düşük</option><option value={2}>Yüksek</option><option value={3}>Kritik</option></select></label></div></>
          : <><h3>Bu görev silinsin mi?</h3><p className="task-delete-title">{action.task.title}</p><p>Kayıt çöp kutusuna taşınacak. Planlama ekranından geri getirebilirsin.</p></>}
        {actionError && <p className="task-message" role="alert">{actionError}</p>}
        <div className="task-editor-actions">
          <button className="secondary-button" type="button" autoFocus={action.kind === 'delete'} disabled={busy} onClick={cancelAction}>İptal</button>
          <button className="primary-button" type="submit" disabled={busy || (action.kind === 'edit' && !action.draft.trim())}>{action.kind === 'edit' ? 'Değişikliği kaydet' : 'Çöp kutusuna taşı'}</button>
        </div>
      </form>}
    </li>)}</ul>
    {hasMore && <button className="text-button" disabled={busy || !!action} onClick={() => void load(items.length)}>Daha fazla göster</button>}
    {detailId&&<WorkEditor key={detailId} owner={owner} kind="task" id={detailId} onSaved={()=>void load()}/>}
  </section>;
}
function message(failure: unknown) { return failure instanceof Error ? failure.message : 'İşlem tamamlanamadı. Tekrar dene.'; }
