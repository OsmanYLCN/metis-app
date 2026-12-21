import {language,ui} from '../ui/language';
import {dragMove} from '../tasks/TaskVisuals';
import {lanes,mutate} from '../tasks/planner';
import {getTask,completeTask} from '../tasks/client';
import {confirmAction} from '../ui/Interactions';
import {RefreshCw,Search,SlidersHorizontal} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import type {TaskOwner} from '../tasks/client';
import {baseFilter,catalog,names,openRecord,type WorkKind,type WorkItem} from './client';
import {WorkEditor} from './WorkEditor';
export const stages:Record<string,string>={todo:ui("Yapılacak","To do"),doing:ui("Devam ediyor","In progress"),blocked:ui("Bekliyor","Waiting"),done:ui("Tamamlandı","Completed")};
export function WorkBoard({owner,kind,projectId='',onOpen}:{owner:TaskOwner;kind:WorkKind;projectId?:string;onOpen?:(id:string)=>void}){
 const [showFilters,setShowFilters]=useState(false);
 const [filter,setFilter]=useState({...baseFilter(kind),projectId}),[items,setItems]=useState<WorkItem[]>([]),[more,setMore]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[mode,setMode]=useState<'board'|'list'>('board'),[selected,setSelected]=useState<WorkItem|null>(null),[version,setVersion]=useState(0);const request=useRef(0);
 useEffect(()=>{const h=()=>setVersion(v=>v+1);window.addEventListener('metis-work-changed',h);return()=>window.removeEventListener('metis-work-changed',h)},[]);
 async function load(append=false){const seq=++request.current;setBusy(true);setError('');try{const p=await catalog(owner,{...filter,offset:append?items.length:0});if(seq!==request.current)return;setItems(old=>append?[...old,...p.items]:p.items);setMore(p.hasMore);}catch(e){if(seq===request.current)setError((e as Error).message)}finally{if(seq===request.current)setBusy(false)}}
 useEffect(()=>{const t=setTimeout(()=>void load(),180);return()=>{clearTimeout(t);++request.current}},[filter,version]);
 async function select(item:WorkItem){if(selected&&document.querySelector('.work-editor[data-workspace-dirty="true"]')&&!await confirmAction(ui("Kaydedilmemiş ayrıntı değişikliklerinden vazgeçilsin mi?","Discard unsaved details?"),ui("Kaydetmeden devam et","Continue without saving")))return;setSelected(item)}

 const [byGroup,setByGroup]=useState(false);
 const [moving,setMoving]=useState(false);
 const column=(i:WorkItem)=>byGroup?i.work.taskPlan?.group||'':i.completed?lanes.done:i.work.taskPlan?.status||stages[i.stage];
 const columns=[...new Set([...(byGroup?['']:Object.values(lanes)),...items.map(column)])];
 async function drop(item:WorkItem,label:string){
   if(moving||busy||column(item)===label||item.work.lifecycle!=='active')return;
   if(document.querySelector('.work-editor[data-workspace-dirty="true"]')){
     setError(ui("Taşımadan önce açık görevdeki değişiklikleri kaydet.","Save the open task before moving it."));return;
   }
   setMoving(true);setError('');
   try{
     const t=await getTask(owner,item.id);
     if(t.completed!==item.completed||t.title!==item.title||(t.planning?.status||'')!==(item.work.taskPlan?.status||'')||
         (t.planning?.group||'')!==(item.work.taskPlan?.group||'')||t.planning&&t.planning.stage!==item.work.stage)
       throw new Error(ui("Görev değişti. Panoyu yenile.","Task changed. Refresh board."));
     if(byGroup)await mutate(owner,t,{field:'group',value:label});
     else if(label===lanes.done)await completeTask(owner,t.id,true,t.updatedAt);
     else {
       const open=t.completed?await completeTask(owner,t.id,false,t.updatedAt):t;
       try{await mutate(owner,open,{field:'status',value:label})}
       catch(e){if(t.completed)throw new Error(ui("Görev yeniden açıldı ancak durumu değiştirilemedi.","Task reopened but status change failed."));throw e}
     }
     if(selected?.id===item.id)setSelected(null);
     setVersion(v=>v+1);
   }catch(e){setError(e instanceof Error?e.message:ui("Görev taşınamadı.","Could not move task."))}
   finally{setMoving(false)}
 }
 const card=(item:WorkItem)=><button disabled={moving} onPointerDown={kind==='task'&&mode==='board'&&item.work.lifecycle==='active'?e=>dragMove(e,key=>void drop(item,key.slice(1))):undefined} aria-label={(language==="en"?`${item.title} details`:`${item.title} ayrıntıları`)} key={item.id} className={`work-card ${selected?.id===item.id?'selected':''}`} onClick={()=>select(item)}><strong>{item.title}</strong><span>{item.work.parentId?'Alt görev · ':''}{kind==='task'?(item.completed?lanes.done:item.work.taskPlan?.status||stages[item.stage]):item.completed?ui("Tamamlandı","Completed"):ui("Proje","Project")}</span>{item.dueDate&&<small>{item.dueDate}{item.priority>1?ui(" · Yüksek öncelik"," · High priority"):''}</small>}<span className="work-chips">{item.work.labels.map(t=><i key={t}>{t}</i>)}</span>{!!item.work.dependencies.length&&<small>{item.work.dependencies.length} {ui("ön koşul","prerequisites")}</small>}{kind==='project'&&!!item.work.milestones.length&&<small>{item.work.milestones.filter(m=>m.completed).length}/{item.work.milestones.length} {ui("kilometre taşı","milestone")}</small>}</button>;
 const activeCount=[filter.lifecycle!=='active',filter.stage!=='all',filter.label.trim(),filter.projectId].filter(Boolean).length;
 const fields=<><label>{ui("Alan","Area")}<select value={filter.lifecycle} onChange={e=>setFilter({...filter,lifecycle:e.target.value})}><option value="active">{ui("Çalışma alanı","Workspace")}</option><option value="archived">{ui("Arşiv","Archive")}</option><option value="trashed">{ui("Çöp kutusu","Trash")}</option><option value="all">{ui("Her yerde","Everywhere")}</option></select></label>{kind==='task'&&<label>{ui("Durum","Status")}<select value={filter.stage} onChange={e=>setFilter({...filter,stage:e.target.value})}><option value="all">{ui("Tümü","All")}</option>{Object.entries(stages).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}<label>{ui("Etiket","Tag")}<input value={filter.label} onChange={e=>setFilter({...filter,label:e.target.value})} placeholder={ui("Etiket adı","Tag name")} maxLength={40}/></label></>;
 return <section className={kind==='task'?'work-board task-board':'work-board'}>
 {kind==='task'?<>
   <div className="task-tools">
     <div className="task-layouts"><button aria-pressed={mode==='board'} onClick={()=>setMode('board')}>{ui("Pano","Board")}</button>
       <button aria-pressed={mode==='list'} onClick={()=>setMode('list')}>{ui("Liste","List")}</button></div>
     {mode==="board"&&<select className="c1-board-select" aria-label={ui("Panoyu grupla","Group board")} value={byGroup?"group":"status"} onChange={e=>setByGroup(e.target.value==="group")}><option value="status">{ui("Duruma göre","By status")}</option><option value="group">{ui("Gruba göre","By group")}</option></select>}
     <label className="search-field"><Search size={16}/><input aria-label={ui("Panoda ara","Search board")} placeholder={ui("Panoda ara","Search board")} type="search"
        value={filter.query} onChange={e=>setFilter({...filter,query:e.target.value})} maxLength={100}/></label>
     <button className="task-filter-toggle" aria-controls="board-filters" aria-expanded={showFilters}
        onClick={()=>setShowFilters(v=>!v)}><SlidersHorizontal size={16}/>{ui("Filtre","Filter")}{activeCount>0&&<small>{activeCount}</small>}</button>
     <button className="icon-button" aria-label={ui("Panoyu yenile","Refresh board")} disabled={busy} onClick={()=>void load()}><RefreshCw size={16}/></button>
   </div>
   {showFilters&&<div className="work-filters" id="board-filters">{fields}
     <button className="text-button" onClick={()=>setFilter(baseFilter('task'))}>{ui("Filtreleri temizle","Clear filters")}</button>
   </div>}
 </>:<><div className="section-heading"><div><h2>{ui("Proje portföyü","Project portfolio")}</h2><p>{ui("Bir kartı açarak ayrıntıları, ilişkileri ve geçmişi yönet.","Open an item to manage details, links and history.")}</p></div><div className="work-actions"><button className="secondary-button" aria-pressed={mode==='board'} onClick={()=>setMode('board')}>{ui("Pano","Board")}</button><button className="secondary-button" aria-pressed={mode==='list'} onClick={()=>setMode('list')}>{ui("Liste","List")}</button></div></div>
 <div className="work-filters"><label>{ui("Ara","Search")}<input type="search" value={filter.query} onChange={e=>setFilter({...filter,query:e.target.value})} maxLength={100}/></label>{fields}<button className="text-button" disabled={busy} onClick={()=>void load()}>{ui("Yenile","Refresh")}</button></div>
</>}
 {error&&<p role="alert" className="workspace-error">{error}</p>}<p role="status" className="section-description">{busy?ui("Yükleniyor…","Loading…"):(language==="en"?`${items.length} records${more?ui(" · Devamı var"," · More available"):''}`:`${items.length} kayıt${more?ui(" · Devamı var"," · More available"):''}`)}</p>
 {mode==='board'&&kind==='task'?<div className="work-kanban" aria-busy={moving}>{columns.map(label=>{
   const matches=items.filter(i=>column(i)===label);
   return <section data-c1-drop={'@'+label} key={label}><h3>{label||'Grupsuz'} <small>{matches.length}</small></h3>{matches.map(card)}</section>
 })}</div>:<div className={`work-cards ${mode==='list'?'as-list':''}`}>{items.map(card)}</div>}
 {!busy&&!items.length&&<p className="work-empty">{ui("Bu görünümde kayıt yok. Yeni kayıt ekleyebilir veya filtreleri değiştirebilirsin.","No items in this view. Add one or change the filters.")}</p>}{more&&<button className="secondary-button" disabled={busy} onClick={()=>void load(true)}>{ui("Daha fazla göster","Show more")}</button>}
 {selected&&<div className="work-selection"><div className="section-heading"><h3>{selected.title}</h3><button className="text-button" onClick={()=>onOpen?onOpen(selected.id):openRecord({kind,id:selected.id})}>{names[kind]} {ui("kaydını aç","open record")}</button></div><WorkEditor key={selected.id} owner={owner} kind={kind} id={selected.id}/></div>}
 </section>;
}
