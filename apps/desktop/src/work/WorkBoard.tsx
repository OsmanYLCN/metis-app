import {dragMove} from '../tasks/TaskVisuals';
import {lanes,mutate} from '../tasks/planner';
import {getTask,completeTask} from '../tasks/client';
import {confirmAction} from '../ui/Interactions';
import {RefreshCw,Search,SlidersHorizontal} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import type {TaskOwner} from '../tasks/client';
import {baseFilter,catalog,names,openRecord,type WorkKind,type WorkItem} from './client';
import {WorkEditor} from './WorkEditor';
export const stages:Record<string,string>={todo:'Yapılacak',doing:'Devam ediyor',blocked:'Bekliyor',done:'Tamamlandı'};
export function WorkBoard({owner,kind,projectId='',onOpen}:{owner:TaskOwner;kind:WorkKind;projectId?:string;onOpen?:(id:string)=>void}){
 const [showFilters,setShowFilters]=useState(false);
 const [filter,setFilter]=useState({...baseFilter(kind),projectId}),[items,setItems]=useState<WorkItem[]>([]),[more,setMore]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[mode,setMode]=useState<'board'|'list'>('board'),[selected,setSelected]=useState<WorkItem|null>(null),[version,setVersion]=useState(0);const request=useRef(0);
 useEffect(()=>{const h=()=>setVersion(v=>v+1);window.addEventListener('metis-work-changed',h);return()=>window.removeEventListener('metis-work-changed',h)},[]);
 async function load(append=false){const seq=++request.current;setBusy(true);setError('');try{const p=await catalog(owner,{...filter,offset:append?items.length:0});if(seq!==request.current)return;setItems(old=>append?[...old,...p.items]:p.items);setMore(p.hasMore);}catch(e){if(seq===request.current)setError((e as Error).message)}finally{if(seq===request.current)setBusy(false)}}
 useEffect(()=>{const t=setTimeout(()=>void load(),180);return()=>{clearTimeout(t);++request.current}},[filter,version]);
 async function select(item:WorkItem){if(selected&&document.querySelector('.work-editor[data-workspace-dirty="true"]')&&!await confirmAction('Kaydedilmemiş ayrıntı değişikliklerinden vazgeçilsin mi?','Kaydetmeden devam et'))return;setSelected(item)}

 const [byGroup,setByGroup]=useState(false);
 const [moving,setMoving]=useState(false);
 const column=(i:WorkItem)=>byGroup?i.work.taskPlan?.group||'':i.completed?lanes.done:i.work.taskPlan?.status||stages[i.stage];
 const columns=[...new Set([...(byGroup?['']:Object.values(lanes)),...items.map(column)])];
 async function drop(item:WorkItem,label:string){
   if(moving||busy||column(item)===label||item.work.lifecycle!=='active')return;
   if(document.querySelector('.work-editor[data-workspace-dirty="true"]')){
     setError('Taşımadan önce açık görevdeki değişiklikleri kaydet.');return;
   }
   setMoving(true);setError('');
   try{
     const t=await getTask(owner,item.id);
     if(t.completed!==item.completed||t.title!==item.title||(t.planning?.status||'')!==(item.work.taskPlan?.status||'')||
         (t.planning?.group||'')!==(item.work.taskPlan?.group||'')||t.planning&&t.planning.stage!==item.work.stage)
       throw new Error('Görev değişti. Panoyu yenile.');
     if(byGroup)await mutate(owner,t,{field:'group',value:label});
     else if(label===lanes.done)await completeTask(owner,t.id,true,t.updatedAt);
     else {
       const open=t.completed?await completeTask(owner,t.id,false,t.updatedAt):t;
       try{await mutate(owner,open,{field:'status',value:label})}
       catch(e){if(t.completed)throw new Error('Görev yeniden açıldı ancak durumu değiştirilemedi.');throw e}
     }
     if(selected?.id===item.id)setSelected(null);
     setVersion(v=>v+1);
   }catch(e){setError(e instanceof Error?e.message:'Görev taşınamadı.')}
   finally{setMoving(false)}
 }
 const card=(item:WorkItem)=><button disabled={moving} onPointerDown={kind==='task'&&mode==='board'&&item.work.lifecycle==='active'?e=>dragMove(e,key=>void drop(item,key.slice(1))):undefined} aria-label={`${item.title} ayrıntıları`} key={item.id} className={`work-card ${selected?.id===item.id?'selected':''}`} onClick={()=>select(item)}><strong>{item.title}</strong><span>{item.work.parentId?'Alt görev · ':''}{kind==='task'?(item.completed?lanes.done:item.work.taskPlan?.status||stages[item.stage]):item.completed?'Tamamlandı':'Proje'}</span>{item.dueDate&&<small>{item.dueDate}{item.priority>1?' · Yüksek öncelik':''}</small>}<span className="work-chips">{item.work.labels.map(t=><i key={t}>{t}</i>)}</span>{!!item.work.dependencies.length&&<small>{item.work.dependencies.length} ön koşul</small>}{kind==='project'&&!!item.work.milestones.length&&<small>{item.work.milestones.filter(m=>m.completed).length}/{item.work.milestones.length} kilometre taşı</small>}</button>;
 const activeCount=[filter.lifecycle!=='active',filter.stage!=='all',filter.label.trim(),filter.projectId].filter(Boolean).length;
 const fields=<><label>Alan<select value={filter.lifecycle} onChange={e=>setFilter({...filter,lifecycle:e.target.value})}><option value="active">Çalışma alanı</option><option value="archived">Arşiv</option><option value="trashed">Çöp kutusu</option><option value="all">Her yerde</option></select></label>{kind==='task'&&<label>Durum<select value={filter.stage} onChange={e=>setFilter({...filter,stage:e.target.value})}><option value="all">Tümü</option>{Object.entries(stages).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}<label>Etiket<input value={filter.label} onChange={e=>setFilter({...filter,label:e.target.value})} placeholder="Etiket adı" maxLength={40}/></label></>;
 return <section className={kind==='task'?'work-board task-board':'work-board'}>
 {kind==='task'?<>
   <div className="task-tools">
     <div className="task-layouts"><button aria-pressed={mode==='board'} onClick={()=>setMode('board')}>Pano</button>
       <button aria-pressed={mode==='list'} onClick={()=>setMode('list')}>Liste</button></div>
     {mode==="board"&&<select className="c1-board-select" aria-label="Panoyu grupla" value={byGroup?"group":"status"} onChange={e=>setByGroup(e.target.value==="group")}><option value="status">Duruma göre</option><option value="group">Gruba göre</option></select>}
     <label className="search-field"><Search size={16}/><input aria-label="Panoda ara" placeholder="Panoda ara" type="search"
        value={filter.query} onChange={e=>setFilter({...filter,query:e.target.value})} maxLength={100}/></label>
     <button className="task-filter-toggle" aria-controls="board-filters" aria-expanded={showFilters}
        onClick={()=>setShowFilters(v=>!v)}><SlidersHorizontal size={16}/>Filtre{activeCount>0&&<small>{activeCount}</small>}</button>
     <button className="icon-button" aria-label="Panoyu yenile" disabled={busy} onClick={()=>void load()}><RefreshCw size={16}/></button>
   </div>
   {showFilters&&<div className="work-filters" id="board-filters">{fields}
     <button className="text-button" onClick={()=>setFilter(baseFilter('task'))}>Filtreleri temizle</button>
   </div>}
 </>:<><div className="section-heading"><div><h2>Proje portföyü</h2><p>Bir kartı açarak ayrıntıları, ilişkileri ve geçmişi yönet.</p></div><div className="work-actions"><button className="secondary-button" aria-pressed={mode==='board'} onClick={()=>setMode('board')}>Pano</button><button className="secondary-button" aria-pressed={mode==='list'} onClick={()=>setMode('list')}>Liste</button></div></div>
 <div className="work-filters"><label>Ara<input type="search" value={filter.query} onChange={e=>setFilter({...filter,query:e.target.value})} maxLength={100}/></label>{fields}<button className="text-button" disabled={busy} onClick={()=>void load()}>Yenile</button></div>
</>}
 {error&&<p role="alert" className="workspace-error">{error}</p>}<p role="status" className="section-description">{busy?'Yükleniyor…':`${items.length} kayıt${more?' · Devamı var':''}`}</p>
 {mode==='board'&&kind==='task'?<div className="work-kanban" aria-busy={moving}>{columns.map(label=>{
   const matches=items.filter(i=>column(i)===label);
   return <section data-c1-drop={'@'+label} key={label}><h3>{label||'Grupsuz'} <small>{matches.length}</small></h3>{matches.map(card)}</section>
 })}</div>:<div className={`work-cards ${mode==='list'?'as-list':''}`}>{items.map(card)}</div>}
 {!busy&&!items.length&&<p className="work-empty">Bu görünümde kayıt yok. Yeni kayıt ekleyebilir veya filtreleri değiştirebilirsin.</p>}{more&&<button className="secondary-button" disabled={busy} onClick={()=>void load(true)}>Daha fazla göster</button>}
 {selected&&<div className="work-selection"><div className="section-heading"><h3>{selected.title}</h3><button className="text-button" onClick={()=>onOpen?onOpen(selected.id):openRecord({kind,id:selected.id})}>{names[kind]} kaydını aç</button></div><WorkEditor key={selected.id} owner={owner} kind={kind} id={selected.id}/></div>}
 </section>;
}
