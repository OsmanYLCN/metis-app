import {language,ui} from '../ui/language';
import {TaskVisuals} from './TaskVisuals';
import {TaskActions} from './TaskActions';
import {lanes,mutate,readSet,stageName,writeSet,type Mutation,type SavedView,type Template} from './planner';
import './planner.css';
import {remember} from '../search/library';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction,openMenu,notifyError,notify} from '../ui/Interactions';
import {TaskTools, clearFilters, readLayout, type Filters} from './TaskTools';
import {TaskResults} from './TaskResults';
import './tasks.css';
import {WorkBoard} from '../work/WorkBoard';
import {WorkEditor} from '../work/WorkEditor';
import {lifecycle} from '../work/client';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { CheckCheck, Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import { loginStore } from '../identity/login';
import { loginSettings } from '../identity/config';
import { getTask, cloudStatuses, completeTask, createTask, listTasks, renameTask, setTaskPlanning, type CloudStatus, type Task, type TaskOwner, type TaskPriority } from './client';
import { syncEvent } from '../storage/sync';
import { listEntries, type Entry } from '../workspace/client';

export function TasksView({ onAccount, intent = '', onList }: { onAccount: () => void; intent?: string; onList:()=>void }) {

  const session = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  if (!globalThis.window?.__TAURI__) return <section className="empty-state">
    <CheckCheck size={32} /><h2>{ui("Görevlerin Windows uygulamasında.","Tasks are available in the Windows app.")}</h2>
    <p>{ui("Bu tarayıcı önizlemesinde görev kaydedilmez.","This browser preview cannot save tasks.")}</p>
    <button className="primary-button" onClick={onAccount}>{ui("Genel bakışa dön","Return to overview")}</button>
  </section>;
  if (session.phase !== 'signedIn' || session.expiresAt <= Date.now() || loginSettings.kind !== 'ready')
    return <section className="empty-state"><CheckCheck size={32} /><h2>{ui("Görevlerin için giriş yap.","Sign in to view tasks.")}</h2>
      <p>{ui("Bu cihazdaki görevler her hesap için ayrı tutulur.","Tasks on this device are separate for each account.")}<br />{ui("Oturum açıldıktan sonra kendi listeni görebilirsin.","Sign in to see your list.")}</p>
      <button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section>;
  const projectRef = new URL(loginSettings.config.url).hostname.split('.')[0];
  const userId = session.userId.toLowerCase();
  // Unmount on logout/account changes: stale async replies and drafts cannot cross accounts.
  const owner={projectRef,userId};
  return intent==='board' || intent.startsWith('board:')
    ? <WorkBoard key={projectRef+':'+userId} owner={owner} kind="task" projectId={intent.slice(6)}/>
    : <TaskList key={projectRef+':'+userId} owner={owner} intent={intent} onList={onList}/>;
}

function TaskList({ owner, intent, onList }: { owner: TaskOwner; intent: string; onList:()=>void }) {
  const targetId=/^record:[a-f0-9]{32}$/.test(intent)?intent.slice(7):'';
  const initialDate=/^new-date:\d{4}-\d{2}-\d{2}$/.test(intent)?intent.slice(9):'';
  const [targetMode,setTargetMode]=useState(!!targetId);
  const [items, setItems] = useState<Task[]>([]);
  const [detailId,setDetailId]=useState(targetId);
  useEffect(()=>{if(detailId)remember(owner,'task',detailId)},[owner.projectRef,owner.userId,detailId]);
  const [cloud, setCloud] = useState<Record<string, CloudStatus>>({});
  const [hasMore, setHasMore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(true);
  const [writing,setWriting]=useState(false);
  const [composing,setComposing]=useState(intent==='new'||!!initialDate);
  const [layout,setLayout]=useState(readLayout);
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(detailId&&!targetMode) dialog.current?.showModal();
  },[detailId,targetMode]);
  async function closeDetail(){
    if(dialog.current?.querySelector('.work-fields:disabled,[aria-busy=true]'))return;
    if(dialog.current?.querySelector('[data-workspace-dirty="true"]')&&!await confirmAction(ui("Kaydedilmemiş ayrıntılardan vazgeçilsin mi?","Discard unsaved details?"),ui("Kaydetmeden devam et","Continue without saving")))return;
    dialog.current?.close();setTemplates(readSet(owner,'templates'));setDetailId('');
  }
  const [title, setTitle] = useState('');
  const initialProject = intent.startsWith('project:') ? intent.slice(8) : '';
  const [projectId, setProjectId] = useState(initialProject);
  const [dueDate, setDueDate] = useState(initialDate);
  const [priority, setPriority] = useState<TaskPriority>(0);
  const [projects, setProjects] = useState<Entry[]>([]);
  const catalog = useRef<Promise<Entry[]> | null>(null);
  async function projectOptions(){
    const entries:Entry[]=[];
    while(true){
      const page=await listEntries(owner,'project','',entries.length);
      entries.push(...page.items);
      if(!page.hasMore||!page.items.length)return entries;
    }
  }
  const [query, setQuery] = useState('');
  const [filters,setFilters]=useState<Filters>({
    ...clearFilters,status:'open',project:initialProject||'all',
    date:intent==='overdue'||intent==='today'||intent==='week'?intent:'all'
  });

  const [group,setGroup]=useState(''),[stage,setStage]=useState('');
  const [selected,setSelected]=useState<string[]|null>(null);
  const [templates,setTemplates]=useState(()=>readSet(owner,'templates'));
  const [template,setTemplate]=useState<Template|null>(null);
  const visual=['calendar','timeline','matrix'].includes(layout)&&!targetMode;
  const exhaustive=visual||!!group||!!stage;
  const shown=targetMode?items:items.filter(t=>(!group||t.planning?.group===group)&&(!stage||stageName(t)===stage));
  const groups=[...new Set([group,...items.map(t=>t.planning?.group||'')].filter(Boolean))];
  const stages=[...new Set([lanes.todo,lanes.doing,lanes.blocked,stage,...items.filter(t=>!t.completed).map(stageName)].filter(Boolean))];
  useEffect(()=>setSelected(null),[query,filters,stage,group,layout]);
  function applyView(view:SavedView){
    setLayout(view.layout);setQuery(view.query);setFilters(view.filters);setGroup(view.group);setStage(view.stage);
  }
  function pick(t:Task){
    if(!selected||targetMode)return null;
    return <input type="checkbox" className="c1-pick" disabled={busy||!!action} aria-label={t.title+ui(" seç"," select")} checked={selected.includes(t.id)}
      onChange={e=>setSelected(e.target.checked?[...selected,t.id]:selected.filter(k=>k!==t.id))}/>;
  }
  async function run(rows:Task[],op:Mutation){
    if(inFlight.current||!rows.length||action)return;
    if(rows.length>1||op.field==='lifecycle'){
      const label=op.field==='lifecycle'?(op.value==='trashed'?ui("Çöpe taşı","Move to trash"):ui("Arşivle","Archive")):ui("Uygula","Apply");
      if(!await confirmAction(rows.length+ui(" görev için “"," tasks. Run “")+label+ui("” işlemi yapılsın mı?","” now?"),label))return;
    }
    if(inFlight.current||action)return;
    const attempt=++request.current;
    inFlight.current=true;setBusy(true);setWriting(true);setError('');setNotice('');
    const failed:string[]=[];
    let reason='';
    try{
      for(const t of rows){
        if(attempt!==request.current)return;
        try{
          if(['conflict','pendingRename','pendingDelete','pendingComplete'].includes(cloud[t.id]?.phase??''))throw new Error(ui("Eşitleme bekleniyor.","Waiting to sync."));
          await mutate(owner,t,op);
        }catch(e){failed.push(t.id);reason=message(e)}
      }
      setSelected(failed.length?failed:null);
      if(failed.length)setError(failed.length+ui(" görev değiştirilemedi. "," tasks could not be changed. ")+reason);
      if(rows.length>failed.length)setNotice((rows.length-failed.length)+ui(" görev güncellendi."," tasks updated."));
      await reloadResults();
    }finally{setWriting(false);if(attempt===request.current){inFlight.current=false;setBusy(false)}}
  }
  const sort=layout==='agenda'?'due':filters.sort;
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [action, setAction] = useState<{ kind: 'edit' | 'delete'; task: Task; draft: string; projectId: string; dueDate: string; priority: TaskPriority } | null>(null);
  const [actionError, setActionError] = useState('');
  const actionTrigger = useRef<HTMLButtonElement | null>(null);
  const request = useRef(0);
  const inFlight = useRef(false);
  const draftId = useRef<string | null>(null);
  const dirtyAction=!!action&&action.kind==='edit'&&(action.draft!==action.task.title||action.projectId!==(action.task.projectId??'')||action.dueDate!==(action.task.dueDate??'')||action.priority!==action.task.priority);
  const dirtyNew=!!template||!!title||projectId!==initialProject||dueDate!==initialDate||priority!==0;
  async function cancelAction(){if(!dirtyAction||await confirmAction(ui("Kaydedilmemiş görev değişiklikleri silinsin mi?","Discard unsaved task changes?"),ui("Kaydetmeden devam et","Continue without saving")))closeAction()}
  function clearDraft(){
    setTemplate(null);setTitle('');setProjectId(initialProject);setDueDate(initialDate);setPriority(0);
    draftId.current=null;setComposing(false);
  }
  async function startTask(day?:string){
    if(day!==undefined){
      if(dirtyNew&&!await confirmAction(ui("Yeni görev taslağı değiştirilsin mi?","Replace the current task draft?"),ui("Taslağı değiştir","Replace draft")))return;
      clearDraft();setDueDate(day);
    }
    setComposing(true);
    requestAnimationFrame(()=>document.getElementById('task-title')?.focus());
  }
  async function copyTask(task:Task){
    if(busy||action)return;
    if(targetMode&&document.querySelector('#task-detail [data-workspace-dirty="true"]')&&
      !await confirmAction(ui("Kaydedilmemiş ayrıntılardan vazgeçilsin mi?","Discard unsaved details?"),ui("Kaydetmeden devam et","Continue without saving")))return;
    if(dirtyNew&&!await confirmAction(ui("Yeni görev taslağı değiştirilsin mi?","Replace the current task draft?"),ui("Taslağı değiştir","Replace draft")))return;
    setTemplate(null);setTitle((task.title+' — Kopya').slice(0,200));setProjectId(task.projectId??'');setDueDate(task.dueDate??'');setPriority(task.priority);draftId.current=null;setDetailId('');setTargetMode(false);setComposing(true);
    setNotice(ui("Kopya taslağı hazır.","Copy ready as draft."));requestAnimationFrame(()=>document.getElementById('task-title')?.focus());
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
      setActionError(ui("1–200 karakterlik bir görev başlığı yaz.","Enter a task title between 1 and 200 characters.")); return;
    }
    const attempt = ++request.current;
    inFlight.current = true; setBusy(true); setWriting(true); setActionError(''); setNotice('');
    try {
      if (action.kind === 'edit') {
        if(action.dueDate&&action.task.planning?.startDate&&action.dueDate<action.task.planning.startDate){setActionError(ui("Bitiş başlangıçtan önce olamaz.","End cannot be before start."));return}
        const renamed = trimmed === action.task.title ? action.task : await renameTask(owner, action.task, trimmed);
        await setTaskPlanning(owner, renamed.id, action.projectId || null, action.dueDate || null, action.priority);
        if (attempt !== request.current) return;
        setNotice(ui("Görev planı kaydedildi.","Task plan saved."));
      } else {
        await lifecycle(owner,'task',action.task.id,'trashed');
        if (attempt !== request.current) return;
        setItems(previous => previous.filter(item => item.id !== action.task.id));
        setNotice(ui("Görev çöp kutusuna taşındı.","Task moved to trash."));
      }
      closeAction();
      if(targetMode && action.kind==='delete') {setDetailId('');setTargetMode(false)}
      else await reloadResults();
    } catch (failure) { if (attempt === request.current) setActionError(message(failure)); }
    finally { setWriting(false); if (attempt === request.current) { inFlight.current = false; setBusy(false); } }
  }

  // Re-query the loaded window after edits. Filtering, order and pagination all come from SQLite.
  function reloadResults() {return load(0,false,Math.max(1,Math.ceil(items.length/100)))}
  async function load(offset = 0, clearMessages = true, pages = 1) {
    const attempt = ++request.current;
    inFlight.current = true; setBusy(true);
    if (clearMessages) { setError(''); setNotice(''); }
    try {
      const range = filters.date==='range';
      const params = {query,status:filters.status,date:filters.date,priority:filters.priority,sort,
        today:range?filters.from:dateAfter(0),week:range?filters.to:dateAfter(7)};
      const pageAt = (start:number) => listTasks(owner,start,filters.project==='all'?null:filters.project,params);
      catalog.current ??= projectOptions();
      const [result, projectOptionsList] = await Promise.all([
        targetMode ? getTask(owner,targetId).then(task=>({items:[task],hasMore:false})) : pageAt(offset),
        catalog.current
      ]);
      const statuses:CloudStatus[]=[];
      let page=result;
      for(let index=0;index<pages||exhaustive;index++){
        if(attempt!==request.current)return;
        if(index>0){
          page=await pageAt(offset+result.items.length);
          result.items.push(...page.items);
        }
        statuses.push(...await cloudStatuses(owner,page.items.map(task=>task.id)));
        if(!page.hasMore||!page.items.length)break;
      }
      if (attempt !== request.current) return;
      setItems(previous => offset ? [...previous, ...result.items.filter(task => !previous.some(old => old.id === task.id))] : result.items);
      setCloud(previous => offset ? { ...previous, ...Object.fromEntries(statuses.map(status => [status.taskId, status])) }
        : Object.fromEntries(statuses.map(status => [status.taskId, status])));
      setHasMore(page.hasMore); setLoaded(true); setProjects(projectOptionsList);
    } catch (failure) {
      if (attempt === request.current) {
        setError(message(failure));
        catalog.current=null;
        if(!offset&&clearMessages){setItems([]);setHasMore(false);setLoaded(false)}
      }
    } finally { if (attempt === request.current) { setBusy(false); inFlight.current = false; } }
  }
  useEffect(() => {
    void load();
    return () => { ++request.current; };
  }, [owner.projectRef, owner.userId, filters, query, sort, targetMode,exhaustive]);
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
      setError(ui("1–200 karakterlik bir görev başlığı yaz.","Enter a task title between 1 and 200 characters.")); return;
    }
    draftId.current ??= crypto.randomUUID().replaceAll('-', '');
    const attempt = ++request.current;
    inFlight.current = true; setBusy(true); setWriting(true); setError(''); setNotice('');
    try {
      await createTask(owner,draftId.current,trimmed,{dueDate:dueDate||null,priority,projectId:projectId||null,template:template?.work});
      if (attempt !== request.current) return;
      clearDraft(); setNotice(ui("Görev eklendi.","Task added."));
      await reloadResults();
    } catch (failure) { if (attempt === request.current) setError(message(failure)); }
    finally { setWriting(false); if (attempt === request.current) { inFlight.current = false; setBusy(false); } }
  }
  const latestToggle=useRef(toggle);
  latestToggle.current=toggle;
  async function toggle(task: Task,undo=false) {
    if (inFlight.current||action){if(undo)notifyError(ui("Mevcut işlemi bitirdikten sonra görev durumunu değiştirebilirsin.","Finish the current action before changing status."));return}
    const attempt = ++request.current;
    inFlight.current = true; setBusy(true); setWriting(true); setError(''); setNotice('');
    try {
      const saved = await completeTask(owner, task.id, !task.completed, undo?task.updatedAt:undefined);
      if (attempt !== request.current) return;
      if(undo)notify(ui("Görev önceki durumuna döndü.","Task reverted."));
      else notify(saved.completed?ui("Görev tamamlandı.","Task completed."):ui("Görev yeniden açıldı.","Task reopened."),()=>latestToggle.current(saved,true));
      await reloadResults();
    } catch (failure) {
      if (attempt === request.current) {
        if(undo)notifyError(ui("Görev geri alınamadı. ","Could not undo task. ")+message(failure));
        else setError(message(failure));
      }
    } finally { setWriting(false); if (attempt === request.current) { inFlight.current = false; setBusy(false); } }
  }
  const locked=writing||!!action;
  const detail=detailId&&<WorkEditor key={detailId} owner={owner} kind="task" id={detailId} onSaved={()=>void reloadResults()}/>;
  function context(event:React.MouseEvent|React.KeyboardEvent,task:Task){
    const trigger=event.currentTarget.querySelector<HTMLButtonElement>('.task-open');
    if(!trigger||busy||action)return;
    const phase=cloud[task.id]?.phase??'';
    const blocked=['pendingRename','pendingDelete','conflict'].includes(phase);
    const disabled=blocked||phase==='pendingComplete';
    openMenu(event,task.title,[
      {label:ui("Ayrıntıları aç","Open details"),run:()=>targetMode?document.getElementById('task-detail')?.scrollIntoView():setDetailId(task.id)},
      {label:task.completed?ui("Yeniden aç","Reopen"):ui("Tamamla","Complete"),icon:CheckCheck,disabled:blocked,run:()=>toggle(task)},
      {label:ui("Düzenle","Edit"),icon:Pencil,disabled,run:()=>beginAction('edit',task,trigger)},
      {label:ui("Kopyala","Copy"),icon:Copy,run:()=>copyTask(task)},
      {label:ui("Çöp kutusuna taşı","Move to trash"),icon:Trash2,disabled,run:()=>beginAction('delete',task,trigger)}
    ]);
  }
  function actions(task:Task) {
    return <div className="task-row-actions">
        <button className="icon-button" disabled={busy||!!action} aria-label={`${task.title}: kopyala`} title={ui("Yeni taslak olarak kopyala","Copy to new draft")} onClick={()=>copyTask(task)}><Copy size={16}/></button>
        <button className="icon-button" disabled={busy || !!action || ['pendingRename', 'pendingComplete', 'pendingDelete', 'conflict'].includes(cloud[task.id]?.phase ?? '')} aria-label={(language==="en"?`${task.title}: edit`:`${task.title}: düzenle`)} title={ui("Başlığı düzenle","Edit title")} onClick={event => beginAction('edit', task, event.currentTarget)}><Pencil size={16} /></button>
        <button className="icon-button" disabled={busy || !!action || ['pendingRename', 'pendingComplete', 'pendingDelete', 'conflict'].includes(cloud[task.id]?.phase ?? '')} aria-label={`${task.title}: sil`} title={ui("Görevi sil","Delete task")} onClick={event => beginAction('delete', task, event.currentTarget)}><Trash2 size={16} /></button>
      </div>;
  }
  function editor(task:Task) {
    return action?.task.id === task.id && <form className="task-editor" onSubmit={applyAction}
        aria-label={action.kind === 'edit' ? ui("Görev başlığını düzenle","Edit task title") : ui("Görevi silme onayı","Confirm task deletion")}
        onKeyDown={event => { if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();if(!busy)event.currentTarget.requestSubmit();} if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!busy) cancelAction(); } }}>
        {action.kind === 'edit' ? <><label htmlFor="task-edit-title">{ui("Görev başlığı","Task title")}</label>
          <input id="task-edit-title" autoFocus value={action.draft} maxLength={200} disabled={busy}
            onChange={event => setAction({ ...action, draft: event.target.value })} />
          <div className="task-planning-fields"><label>{ui("Proje","Project")}<select value={action.projectId} onChange={event => setAction({ ...action, projectId: event.target.value })}><option value="">{ui("Projesiz","No project")}</option>{action.projectId&&!projects.some(p=>p.id===action.projectId)&&<option value={action.projectId}>{ui("Bağlı proje","Linked project")}</option>}{projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label><label>{ui("Son tarih","Due date")}<TemporalField type="date" min={action.task.planning?.startDate||undefined} value={action.dueDate} onChange={event => setAction({ ...action, dueDate: event.target.value })} /></label><label>{ui("Öncelik","Priority")}<select value={action.priority} onChange={event => setAction({ ...action, priority: Number(event.target.value) as TaskPriority })}><option value={0}>Normal</option><option value={1}>{ui("Düşük","Low")}</option><option value={2}>{ui("Yüksek","High")}</option><option value={3}>{ui("Kritik","Critical")}</option></select></label></div></>
          : <><h3>{ui("Bu görev silinsin mi?","Delete this task?")}</h3><p className="task-delete-title">{action.task.title}</p><p>{ui("Kayıt çöp kutusuna taşınacak. Pano → Filtre → Çöp kutusu bölümünden geri getirebilirsin.","Moved to trash. Restore under Board → Filter → Trash.")}</p></>}
        {actionError && <p className="task-message" role="alert">{actionError}</p>}
        <div className="task-editor-actions">
          <button className="secondary-button" type="button" autoFocus={action.kind === 'delete'} disabled={busy} onClick={cancelAction}>{ui("İptal","Cancel")}</button>
          <button className="primary-button" type="submit" disabled={busy || (action.kind === 'edit' && !action.draft.trim())}>{action.kind === 'edit' ? ui("Değişikliği kaydet","Save change") : ui("Çöp kutusuna taşı","Move to trash")}</button>
        </div>
      </form>;
  }
  return <section className="panel tasks-panel" aria-label={ui("Görevlerim","My tasks")} aria-busy={busy} data-workspace-dirty={dirtyAction||dirtyNew}>
    {targetMode?<button className="text-button" disabled={busy||!!action} onClick={onList}>{ui("← Tüm görevlere dön","← Back to all tasks")}</button>:
      <TaskTools layout={layout} setLayout={setLayout} query={query} setQuery={setQuery} projects={projects}
        filters={filters} setFilters={setFilters} count={shown.length} more={hasMore} busy={busy}
        composing={composing} locked={locked} onNew={()=>startTask()} refresh={()=>{catalog.current=null;void load()}}/>}

    {!targetMode&&<TaskActions owner={owner} view={{name:'',query,filters,layout,stage,group}} apply={applyView}
      groups={groups} stages={stages} projects={projects} rows={shown} select={setSelected} selected={selected} run={run} disabled={locked||busy}/>}
    {!targetMode&&composing&&<form className="task-form"  onSubmit={save}>
      <div className="task-new-heading"><label htmlFor="task-title">{ui("Yeni görev","New task")}</label>
        <button type="button" className="icon-button" aria-label={ui("Taslağı kapat","Close draft")} disabled={busy}
          onClick={async ()=>{if(!dirtyNew||await confirmAction(ui("Yeni görev taslağı silinsin mi?","Discard the new task draft?"),ui("Taslağı sil","Delete draft")))clearDraft()}}><X size={16}/></button></div>

      {templates.length>0&&<div className="c1-line c1-template">
        <select disabled={locked} aria-label={ui("Görev şablonu","Task template")} value={template?.name||''} onChange={e=>{
          const next=templates.find(t=>t.name===e.target.value)??null;
          if(!title||title===template?.name)setTitle(next?.name||'');
          setTemplate(next);setPriority((next?.priority??0) as TaskPriority);draftId.current=null;
        }}><option value="">{ui("Boş görev","Blank task")}</option>{templates.map(t=><option key={t.name}>{t.name}</option>)}</select>
        {template&&<button type="button" disabled={locked} className="text-button" onClick={async()=>{
          if(!await confirmAction(ui("Bu şablon cihazdan kaldırılsın mı?","Remove this template from the device?"),ui("Kaldır","Remove")))return;
          try{setTemplates(writeSet(owner,'templates',template.name));setTemplate(null)}catch{notifyError(ui("Şablon kaldırılamadı.","Could not remove template."))}
        }}>{ui("Şablonu kaldır","Remove template")}</button>}
      </div>}
      <div className="task-compose"><input id="task-title" autoFocus value={title} maxLength={200} disabled={writing || !!action}
        placeholder={ui("Ne yapmak istiyorsun?","What would you like to do?")} autoComplete="off"
        onChange={event => { setTitle(event.target.value); draftId.current = null; }} />
        <button className="primary-button" disabled={busy || !loaded || !title.trim() || !!action} type="submit"><Plus size={17} /> {ui("Görev ekle","Add task")}</button></div>
      <details className="list-options" open={!!dueDate||!!projectId||!!priority||undefined}><summary>{ui("Proje, tarih ve öncelik","Project, date and priority")}{dueDate||projectId||priority?ui(" · Seçildi"," · Selected"):''}</summary>
      <div className="task-planning-fields">
        <label>{ui("Proje","Project")}<select value={projectId} disabled={busy || !!action} onChange={event => setProjectId(event.target.value)}><option value="">{ui("Projesiz","No project")}</option>{projectId&&!projects.some(p=>p.id===projectId&&p.state!=='done')&&<option value={projectId}>{ui("Bağlı proje","Linked project")}</option>}{projects.filter(item => item.state !== 'done').map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
        <label>{ui("Son tarih","Due date")}<TemporalField type="date" value={dueDate} disabled={busy || !!action} onChange={event => setDueDate(event.target.value)} /></label>
        <label>{ui("Öncelik","Priority")}<select value={priority} disabled={busy || !!action} onChange={event => setPriority(Number(event.target.value) as TaskPriority)}><option value={0}>Normal</option><option value={1}>{ui("Düşük","Low")}</option><option value={2}>{ui("Yüksek","High")}</option><option value={3}>{ui("Kritik","Critical")}</option></select></label>
      </div>
    <div className="workspace-quick-links">{[[0,ui("Bugün","Today")],[1,ui("Yarın","Tomorrow")],[7,ui("Bir hafta sonra","In one week")]].map(([days,label])=><button key={label} type="button" className="text-button" disabled={busy||!!action} onClick={()=>setDueDate(dateAfter(Number(days)))}>{label}</button>)}<button type="button" className="text-button" disabled={busy||!!action} onClick={()=>setDueDate('')}>{ui("Tarihi kaldır","Remove date")}</button></div></details></form>}
    {error && <p className="task-message" role="alert">{error}
      {targetMode&&<button className="text-button" disabled={busy} onClick={()=>void load()}>{ui("Tekrar dene","Try again")}</button>}</p>}
    {notice&&<p className="task-feedback" role="status">{notice}</p>}
    {loaded&&!shown.length&&!visual&&!busy&&!error&&!composing&&<div className="tasks-empty">
      <CheckCheck size={26}/><h3>{query.trim()?ui("Eşleşen görev yok","No matching tasks"):ui("Bu görünümde görev yok","No tasks in this view")}</h3>
      <button className="text-button" onClick={()=>startTask()}><Plus size={16}/>{ui("Yeni görev ekle","Add a new task")}</button>
    </div>}
    {visual&&loaded?<TaskVisuals key={layout} layout={layout} tasks={shown} today={dateAfter(0)} locked={busy||!!action} pick={pick}
      open={t=>setDetailId(t.id)} add={d=>startTask(d)} move={(t,d)=>{if(d!==t.dueDate)void run([t],{field:'dueDate',value:d})}}/>:
      !!shown.length&&<TaskResults pick={pick} context={context} layout={targetMode?'list':layout} tasks={shown} projects={projects} cloud={cloud}
      today={dateAfter(0)} tomorrow={dateAfter(1)} locked={busy||!!action} sort={sort}
      onSort={sort=>setFilters({...filters,sort})} onToggle={task=>void toggle(task)} onNew={startTask}
      onOpen={task=>targetMode?document.getElementById('task-detail')?.scrollIntoView():setDetailId(task.id)}
      actions={actions} editor={editor}/>}
    {hasMore && <button className="text-button" disabled={busy || !!action} onClick={() => void load(items.length)}>{ui("Daha fazla göster","Show more")}</button>}
    {targetMode?<div id="task-detail">{detail}</div>:detailId&&
      <dialog ref={dialog} className="task-dialog" aria-label={ui("Görev ayrıntıları","Task details")} onCancel={e=>{e.preventDefault();closeDetail()}}>
        <div className="task-new-heading"><h2>{items.find(t=>t.id===detailId)?.title||ui("Görev ayrıntıları","Task details")}</h2>
          <button className="icon-button" aria-label={ui("Ayrıntıları kapat","Close details")} onClick={closeDetail}><X size={19}/></button></div>
        {detail}
      </dialog>}
  </section>;
}
function message(failure: unknown) { return failure instanceof Error ? failure.message : ui("İşlem tamamlanamadı. Tekrar dene.","Could not complete the action. Try again."); }
