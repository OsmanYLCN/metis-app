import {ui} from '../ui/language';
import {GoalSteps} from '../cadence/GoalSteps';
import {remember} from '../search/library';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction} from '../ui/Interactions';
import {Meter,Pages,TrackingDialog} from '../cadence/TrackingUI';
import {localDay} from '../cadence/client';
import {label} from '../calendar/calendarModel';
import {GoalCadence} from '../cadence/GoalCadence';
import { GoalSource } from '../planning/GoalSource';
import { useEffect,useRef,useState,useSyncExternalStore,type FormEvent } from 'react';
import { ChevronRight,Plus,Target,Trash2 } from 'lucide-react';
import { loginStore } from '../identity/login';
import { loginSettings } from '../identity/config';
import type { TaskOwner } from '../tasks/client';
import { goalSummary,type GoalSummary,getGoal,createGoal,deleteGoal,goalPage,saveGoal,type Goal,type GoalDraft } from './client';
const blank=():GoalDraft=>({title:'',description:'',state:'active',targetDate:null,progress:0});
const from=(goal:Goal):GoalDraft=>({title:goal.title,description:goal.description,state:goal.state,targetDate:goal.targetDate,progress:goal.progress});
const msg=(error:unknown)=>error instanceof Error?error.message:ui("İşlem tamamlanamadı.","Could not complete the action.");
export function GoalsView({onAccount,initialId=''}:{onAccount:()=>void;initialId?:string}){const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);if(!window.__TAURI__||session.phase!=='signedIn'||session.expiresAt<=Date.now()||loginSettings.kind!=='ready')return <section className="empty-state"><Target size={32}/><h2>{ui("Hedeflerin için giriş yap.","Sign in to view goals.")}</h2><p>{ui("Hedeflerin bu cihazdaki kişisel alanında tutulur.","Goals are stored in your personal space on this device.")}</p><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section>;const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:session.userId.toLowerCase()};return <GoalBoard key={`${owner.projectRef}:${owner.userId}`} owner={owner} initialId={initialId}/>}
export function GoalBoard({owner,initialId}:{owner:TaskOwner;initialId:string}){const[sourceDirty,setSourceDirty]=useState(false);const[items,setItems]=useState<Goal[]>([]);const[editing,setEditing]=useState<Goal|'new'|null>(null);const[draft,setDraft]=useState<GoalDraft>(blank);const[busy,setBusy]=useState(false);const[error,setError]=useState('');const[notice,setNotice]=useState('');const[confirm,setConfirm]=useState(false);const[query,setQuery]=useState('');const[filter,setFilter]=useState<'all'|'active'|'paused'|'done'>('all');const[sort,setSort]=useState('date');const newId=useRef('');
  const[summary,setSummary]=useState<GoalSummary|null>(null);const[summaryError,setSummaryError]=useState('');
  const[offset,setOffset]=useState(0);const[total,setTotal]=useState(0);const[hasMore,setHasMore]=useState(false);const[loading,setLoading]=useState(true);const[refresh,setRefresh]=useState(0);
  useEffect(()=>{let active=true;setLoading(true);setError('');const timer=setTimeout(()=>{void goalPage(owner,query,filter,sort,offset).then(page=>{if(active){setItems(page.items);setTotal(page.total);setHasMore(page.hasMore)}}).catch(failure=>{if(active)setError(msg(failure))}).finally(()=>{if(active)setLoading(false)});},250);return()=>{active=false;clearTimeout(timer)}},[owner.projectRef,owner.userId,query,filter,sort,offset,refresh]);
  useEffect(()=>{let active=true;setSummaryError('');goalSummary(owner).then(value=>{if(active)setSummary(value)}).catch(()=>{if(active){setSummary(null);setSummaryError(ui("Hedef özeti yüklenemedi.","Could not load goal summary."))}});return()=>{active=false}},[owner.projectRef,owner.userId,refresh]);
  const[targetLoading,setTargetLoading]=useState(!!initialId);const[targetError,setTargetError]=useState('');
  useEffect(()=>{if(!initialId)return;if(initialId==="new"){newId.current=crypto.randomUUID().replaceAll("-","");setEditing("new");setTargetLoading(false);return}let active=true;getGoal(owner,initialId).then(goal=>{if(active){setEditing(goal);setDraft(from(goal));}}).catch(failure=>{if(active)setTargetError(msg(failure));}).finally(()=>{if(active)setTargetLoading(false)});return()=>{active=false}},[owner.projectRef,owner.userId,initialId]);
  const baseDirty=!!editing&&JSON.stringify(draft)!==JSON.stringify(editing==='new'?blank():from(editing));
  const [stepDirty,setStepDirty]=useState(false);
  const dirty=baseDirty||sourceDirty||stepDirty;
  async function open(goal:Goal|'new'){if(busy||targetLoading)return;if(dirty&&!await confirmAction(ui("Kaydedilmemiş hedef değişiklikleri silinsin mi?","Discard unsaved goal changes?"),ui("Kaydetmeden devam et","Continue without saving")))return;if(goal!=='new')remember(owner,'goal',goal.id);setSourceDirty(false);setEditing(goal);setDraft(goal==='new'?blank():from(goal));setConfirm(false);setError('');setNotice('');if(goal==='new')newId.current=crypto.randomUUID().replaceAll('-','')}
  function duplicate(){if(busy||!editing||editing==='new')return;if(dirty){setError(ui("Önce değişikliklerini kaydet.","Save changes first."));return;}const copy={...from(editing),title:(editing.title+' — Kopya').slice(0,200),state:'active' as const,progress:0,targetDate:null};newId.current=crypto.randomUUID().replaceAll('-','');setEditing('new');setDraft(copy);setConfirm(false);setNotice(ui("Hedef kopyası hazır. Tarih ve ilerleme sıfırlandı; Kaydet ile oluştur.","Goal copy ready. Dates and progress reset. Save to create."));}
  async function save(event:FormEvent){event.preventDefault();if(!editing||busy||sourceDirty||stepDirty||confirm)return;const title=draft.title.trim();if(!title){setError(ui("Hedefine bir ad ver.","Name your goal."));return}setBusy(true);setError('');try{const saved=editing==='new'?await createGoal(owner,newId.current,{...draft,title}):await saveGoal(owner,editing,{...draft,title});setItems(old=>[saved,...old.filter(item=>item.id!==saved.id)]);setEditing(null);setDraft(from(saved));setNotice(ui("Hedef kaydedildi.","Goal saved."));setOffset(0);setRefresh(n=>n+1)}catch(failure){setError(msg(failure))}finally{setBusy(false)}}
  async function remove(){if(!editing||editing==='new'||!confirm||busy)return;setBusy(true);try{await deleteGoal(owner,editing);setItems(old=>old.filter(item=>item.id!==editing.id));setEditing(null);setNotice(ui("Hedef silindi.","Goal deleted."));setOffset(0);setRefresh(n=>n+1)}catch(failure){setError(msg(failure))}finally{setBusy(false)}}
  const today=localDay();
  const automatic=editing&&editing!=='new'&&editing.source&&editing.source.mode!=='manual';
  const close=async ()=>{
    if(busy||(dirty&&!await confirmAction(ui("Kaydedilmemiş hedef değişiklikleri silinsin mi?","Discard unsaved goal changes?"),ui("Kaydetmeden devam et","Continue without saving"))))return;
    setEditing(null);setConfirm(false);setSourceDirty(false);setError('');setNotice('')
  };
  const statuses={all:ui("Tümü","All"),active:ui("Aktif","Active"),paused:ui("Beklemede","Pending"),done:ui("Tamamlanan","Completed")};
  return <section className="goals-board" data-workspace-dirty={dirty}>
    <div className="tr-line tr-tools">
      <div className="tr-line tr-options">
        {Object.entries(statuses).map(([key,text])=><button key={key} aria-pressed={filter===key}
          onClick={()=>{setFilter(key as typeof filter);setOffset(0)}}>{text} {summary?.[key==='all'?'total':key as Goal['state']]}</button>)}
      </div>
      <button className="primary-button" disabled={targetLoading||busy} onClick={()=>open('new')}><Plus size={16}/> {ui("Yeni hedef","New goal")}</button>
    </div>
    {summaryError&&<p role="alert" className="workspace-error">{summaryError}</p>}
    {summary&&summary.active>0&&<div className="tr-line tr-goal-summary">
      <Target size={19}/> {ui("Aktif hedeflerin ortalaması","Average across active goals")} <Meter value={summary.averageProgress}/><strong>%{summary.averageProgress}</strong>
      {!!summary.overdue&&<span className="tr-late">{summary.overdue} {ui("geciken","overdue")}</span>}
    </div>}
    <div className="tr-line tr-tools">
      <input className="tr-search" aria-label={ui("Hedef ara","Search goals")} type="search" value={query} onChange={event=>{setQuery(event.target.value);setOffset(0)}} maxLength={100} placeholder={ui("Hedef ara","Search goals")}/>
      <select aria-label={ui("Sırala","Sort")} value={sort} onChange={event=>{setSort(event.target.value);setOffset(0)}}>
        <option value="date">{ui("Hedef tarihi","Target date")}</option><option value="progress">{ui("İlerleme","Progress")}</option><option value="title">{ui("Hedef adı","Goal name")}</option>
      </select>
    </div>
    {!editing&&notice&&<p role="status" className="workspace-notice">{notice}</p>}
    {!editing&&(error||targetError)&&<p className="workspace-error" role="alert">{error||targetError}</p>}
    {targetLoading&&<p>{ui("Hedef açılıyor…","Opening goal…")}</p>}
    <div aria-busy={loading}>
      {items.map(goal=><button key={goal.id} className="tr-goal" onClick={()=>open(goal)}>
        <span><strong>{goal.title}</strong>
          <small className={goal.state==='active'&&goal.targetDate&&goal.targetDate<today?'tr-late':''}>
            {goal.targetDate?(goal.targetDate===today?ui("Bugün","Today"):label(goal.targetDate,{day:'numeric',month:'long',year:'numeric'})):ui("Tarihsiz","No date")}
            {goal.source&&goal.source.mode!=='manual'&&' · '+goal.source.completed+'/'+goal.source.total+ui(" görev"," tasks")}
          </small></span>
        <span>{goal.state==='done'?ui("Tamamlandı","Completed"):statuses[goal.state]}</span>
        <Meter value={goal.source?.percent??goal.progress}/><strong>%{goal.source?.percent??goal.progress}</strong><ChevronRight size={16}/>
      </button>)}
      {!loading&&!items.length&&!error&&<div className="tr-empty"><Target size={28}/>
        {query||filter!=='all'?<><h3>{ui("Eşleşen hedef yok","No matching goals")}</h3><button className="text-button" onClick={()=>{setQuery('');setFilter('all');setOffset(0)}}>{ui("Filtreleri temizle","Clear filters")}</button></>:
        <><h3>{ui("İlk hedefini belirle","Set your first goal")}</h3><p>{ui("İlerlemeni kendin güncelle veya bir projeye bağla.","Update progress manually or link a project.")}</p></>}
      </div>}
    </div>
    <Pages offset={offset} size={100} total={total} change={setOffset} disabled={loading||(!hasMore&&!offset)}/>
    {editing&&<TrackingDialog title={editing==='new'?ui("Yeni hedef","New goal"):ui("Hedefi düzenle","Edit goal")} close={close} disabled={busy}>
      {notice&&<p role="status">{notice}</p>}{error&&<p className="workspace-error" role="alert">{error}</p>}
      <form onSubmit={save} onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();e.currentTarget.requestSubmit()}}}>
        <fieldset disabled={busy||sourceDirty||stepDirty||confirm} className="tr-fields">
          <label>{ui("Hedef adı","Goal name")}<input data-title required value={draft.title} maxLength={200} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
          <div className="tr-two">
            <label>{ui("Hedef tarihi","Target date")}<TemporalField type="date" value={draft.targetDate??''} onChange={event=>setDraft({...draft,targetDate:event.target.value||null})}/></label>
            <label>{ui("Durum","Status")}<select value={draft.state} onChange={event=>setDraft({...draft,state:event.target.value as GoalDraft['state']})}>
              <option value="active">{ui("Aktif","Active")}</option><option value="paused">{ui("Beklemede","Pending")}</option><option value="done">{ui("Tamamlandı","Completed")}</option>
            </select></label>
          </div>
          {automatic?<div>{ui("Görevlerden hesaplanan ilerleme · %","Progress from tasks · %")}{editing.source?.percent}</div>:<>
            <label>{ui("İlerleme · %","Progress · %")}{draft.progress}<input type="range" min="0" max="100" step="1" value={draft.progress}
              onChange={event=>setDraft({...draft,progress:Number(event.target.value)})}/></label>
            <div className="tr-line tr-options">
              {[-10,10].map(n=><button type="button" key={n} onClick={()=>setDraft({...draft,progress:Math.max(0,Math.min(100,draft.progress+n)),state:n<0&&draft.state==='done'?'active':draft.state})}>{n<0?'−%10':'+%10'}</button>)}
              <button type="button" onClick={()=>setDraft({...draft,progress:100,state:'done'})}>{ui("Tamamlandı olarak ayarla","Mark completed")}</button>
            </div>
          </>}
          <details open={!!draft.description}><summary>{ui("Açıklama","Description")}</summary><textarea aria-label={ui("Açıklama","Description")} value={draft.description} maxLength={10000} onChange={event=>setDraft({...draft,description:event.target.value})}/></details>
        </fieldset>
        {confirm&&editing!=='new'?<div className="tr-line"><strong>{editing.title} {ui("silinsin mi?","delete?")}</strong>
          <button type="button" className="text-button" disabled={busy} onClick={()=>setConfirm(false)}>{ui("İptal","Cancel")}</button>
          <button type="button" className="primary-button" disabled={busy} onClick={()=>void remove()}>{ui("Evet, sil","Yes, delete")}</button></div>:
          <footer className="tr-line">
            {editing!=='new'&&<>
              <button type="button" className="text-button workspace-delete" disabled={busy||sourceDirty} onClick={()=>setConfirm(true)}><Trash2 size={15}/> {ui("Sil","Delete")}</button>
              <button type="button" className="text-button" disabled={busy||dirty} onClick={duplicate}>{ui("Hedefi kopyala","Duplicate goal")}</button>
            </>}
            <button className="primary-button" disabled={busy||sourceDirty||!draft.title.trim()}>{busy?'Kaydediliyor…':ui("Kaydet","Save")}</button>
          </footer>}
      </form>
      {editing!=='new'&&<GoalSteps key={editing.id} owner={owner} id={editing.id} onDirty={setStepDirty} disabled={busy||sourceDirty||confirm}
        apply={automatic?undefined:progress=>setDraft({...draft,progress,state:progress===100?'done':draft.state==='done'?'active':draft.state})}/>}
      {editing!=='new'&&<details><summary>{ui("İlerleme kaynağı","Progress source")}</summary><GoalSource key={editing.id} owner={owner} goal={editing} disabled={busy||baseDirty||stepDirty||confirm} onDirty={setSourceDirty} onSaved={()=>{setRefresh(n=>n+1);void getGoal(owner,editing.id).then(value=>setEditing(current=>current&&current!=='new'&&current.id===value.id?value:current)).catch(e=>setError(msg(e)))}}/></details>}{editing!=='new'&&<details><summary>{ui("Bağlı alışkanlık ve rutinler","Linked habits and routines")}</summary><GoalCadence key={editing.id+refresh} owner={owner} id={editing.id}/></details>}
    </TrackingDialog>}
  </section>
}
