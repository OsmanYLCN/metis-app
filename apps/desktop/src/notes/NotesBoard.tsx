import {dateLocale,ui} from '../ui/language';
import {marker,presets} from './grid';
import {PageTree} from './PageTools';
import {emptyPage,indexPages} from './pages';
import {notifyError} from '../ui/Interactions';
import {remember} from '../search/library';
import {useEffect,useRef,useState} from 'react';
import {Table2,BookOpen,ChevronDown,FileText,Folder,NotebookPen,Pin,Plus,RefreshCw,Search,SlidersHorizontal,Upload,Users,X} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {blank,call,templates,type Note,type NoteRecord,type NotePage} from './client';
import {NoteDocument} from './NoteDocument';
import './notes.css';

const templateIcons=[FileText,Users,NotebookPen,BookOpen,BookOpen];
const shortDate=new Intl.DateTimeFormat(dateLocale,{day:'numeric',month:'short',year:'numeric'});
function newRecord(payload:Note):NoteRecord {
  return {id:crypto.randomUUID().replaceAll('-',''),digest:'',payload};
}

export function NotesBoard({view,owner,startNew=false,initialId=''}:{view?:string;owner:TaskOwner;startNew?:boolean;initialId?:string}){
  const defaultLife=view==='archive'?'archived':view==='trash'?'trashed':'active';
  const [query,setQuery]=useState(''),[collection,setCollection]=useState(''),[tag,setTag]=useState('');
  const [life,setLife]=useState(defaultLife),[pinned,setPinned]=useState(view==='pinned'),[sort,setSort]=useState('updated');
  const [offset,setOffset]=useState(0),[data,setData]=useState<NotePage|null>(null);
  const [refresh,setRefresh]=useState(0),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[record,setRecord]=useState<NoteRecord|null>(()=>startNew?newRecord(blank()):null);
  const pages=indexPages(data?.pages??[]);
  const custom=pages.filter(p=>p.collection==='Şablonlar');
  async function useTemplate(id:string){
    setBusy(true);
    try{
      const {payload}=await call<NoteRecord>('notes_get',owner,{id});
      setRecord(newRecord({...payload,pinned,library:{...payload.library,collection:collection==='Şablonlar'?'':collection}}));
    }catch(e){notifyError((e as Error).message)}finally{setBusy(false)}
  }
  const menu=useRef<HTMLDetailsElement>(null);
  const listScroll=useRef(0);
  const [filters,setFilters]=useState(false);
  const filtered=!!(query||collection||tag||life!==defaultLife||pinned!==(view==='pinned'));
  const lockedLife=view==='archive'||view==='trash';
  const reload=()=>setRefresh(n=>n+1);

  useEffect(()=>{
    window.addEventListener('metis-workspace-updated',reload);
    return()=>window.removeEventListener('metis-workspace-updated',reload);
  },[]);
  useEffect(()=>{
    let live=true;
    setLoading(true);
    const timer=setTimeout(()=>{
      call<NotePage>('notes_list',owner,{query,collection,tag,lifecycle:life,pinned,sort,offset})
        .then(page=>{
          if(!live)return;
          if(offset&&!page.items.length)setOffset(0);
          setData(page);
        }).catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setLoading(false)});
    },160);
    return()=>{live=false;clearTimeout(timer)};
  },[owner.projectRef,owner.userId,query,collection,tag,life,pinned,sort,offset,refresh]);

  async function loadNote(id?:string){
    setError('');setBusy(true);
    try{
      if(id){setRecord(await call<NoteRecord>('notes_get',owner,{id}));remember(owner,'note',id)}
      else {
        const imported=await call<Note|null>('notes_import',owner);
        if(imported)setRecord(newRecord(imported));
      }
    }catch(e){setError((e as Error).message);notifyError((e as Error).message)}
    finally{setBusy(false)}
  }
  useEffect(()=>{if(initialId)void loadNote(initialId)},[initialId]);
  useEffect(()=>{
    if(record){listScroll.current=window.scrollY;window.scrollTo(0,0)}
    else if(listScroll.current)window.scrollTo(0,listScroll.current);
  },[!!record]);
  function createGrid(t:ReturnType<typeof presets>[number]){
    setRecord(newRecord({...blank(),...t,library:{...blank().library,collection:collection||'Tablolar'}}));
  }
  function create(index:number){
    const payload=blank();
    const template=templates[index],body=template.body;
    const title=index===2?ui("Günlük · ","Daily · ")+new Date().toLocaleDateString(dateLocale,{day:'numeric',month:'long',year:'numeric'}):template.title;
    setError('');
    setRecord(newRecord({...payload,title,body,pinned,library:{...payload.library,collection,tags:tag?[tag]:[]}}));
  }
  function reset(){
    setQuery('');setTag('');setCollection('');setLife(defaultLife);
    setPinned(view==='pinned');setSort('updated');setOffset(0);
  }
  function filter(set:(v:string)=>void,value:string){set(value);setOffset(0)}
  if(record)return <section className="notes-board">
    <NoteDocument pages={pages} reload={reload} open={id=>void loadNote(id)}
      child={(parent,collection,folder)=>setRecord(newRecord({...blank(),page:{...emptyPage,parent,folder},library:{...blank().library,collection}}))}
      key={record.id} owner={owner} initial={record} collections={data?.collections??[]}
      close={()=>{setRecord(null);reload()}} copy={payload=>setRecord(newRecord(payload))}/>
  </section>;

  const empty=!loading&&!error&&!data?.items.length;
  const welcoming=empty&&!filtered&&view!=='pinned'&&!lockedLife;
  return <section className="notes-board">
    <section className="notes-library" aria-label={ui("Not kütüphanesi","Note library")}>
      <div className="library-actions">
        <label className="note-search"><Search size={16}/><input type="search" aria-label={ui("Notlarda ara","Search notes")} placeholder={ui("Notlarda ara","Search notes")} value={query} maxLength={100} onChange={e=>filter(setQuery,e.target.value)}/></label>
        <button className="icon-button" aria-label={ui("Filtrele ve sırala","Filter and sort")} title={ui("Filtrele ve sırala","Filter and sort")} aria-expanded={filters}
          data-on={filtered||sort!=='updated'||filters} onClick={()=>setFilters(!filters)}><SlidersHorizontal size={17}/></button>
        <button className="icon-button" aria-label={ui("Notları yenile","Refresh notes")} title={ui("Yenile","Refresh")} disabled={loading} onClick={()=>{setError('');reload()}}><RefreshCw size={16}/></button>
        <button className="icon-button" title={ui("Boş tablo oluştur","Create empty table")} aria-label={ui("Boş tablo oluştur","Create empty table")} disabled={busy} onClick={()=>createGrid(presets()[0])}><Table2 size={17}/></button>
        <div className="note-create">
          <button className="primary-button" disabled={busy} onClick={()=>create(0)}><Plus size={16}/> {ui("Yeni not","New note")}</button>
          <details ref={menu} className="note-menu" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}
            onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}>
            <summary aria-label={ui("Şablonlar ve içe aktarma","Templates and import")} title={ui("Şablonlar ve içe aktarma","Templates and import")}><ChevronDown size={15}/></summary>
            <div className="note-dropdown">
              <small>{ui("Şablonlar","Templates")}</small>
              {templates.slice(1).map((t,i)=>{const Icon=templateIcons[i+1];return <button key={t.name} disabled={busy} onClick={()=>create(i+1)}><Icon size={16}/>{t.name}</button>})}
              {custom.length>0&&<small>{ui("Şablonlarım","My templates")}</small>}
              {custom.map(p=><button key={p.id} disabled={busy} onClick={()=>void useTemplate(p.id)}>{p.title}</button>)}
              <hr/><small>{ui("Özel tablolar","Custom tables")}</small>
              {presets().map(t=><button key={t.title} disabled={busy} onClick={()=>createGrid(t)}>{t.title}</button>)}
              <hr/><button disabled={busy} onClick={()=>{if(menu.current)menu.current.open=false;void loadNote()}}><Upload size={16}/>{ui("Markdown içe aktar","Import Markdown")}</button>
            </div>
          </details>
        </div>
      </div>
      {!!pages.length&&!lockedLife&&<PageTree pages={pages} open={id=>void loadNote(id)}/>}
      {filters&&<div className="note-filter-options">
        <label>{ui("Koleksiyon","Collection")}<select value={collection} onChange={e=>filter(setCollection,e.target.value)}><option value="">{ui("Tümü","All")}</option>{data?.collections.map(v=><option key={v}>{v}</option>)}</select></label>
        <label>{ui("Etiket","Tag")}<select value={tag} onChange={e=>filter(setTag,e.target.value)}><option value="">{ui("Tümü","All")}</option>{data?.tags.map(v=><option key={v}>{v}</option>)}</select></label>
        {!lockedLife&&<label>{ui("Görünüm","Appearance")}<select value={life} onChange={e=>filter(setLife,e.target.value)}><option value="active">{ui("Aktif notlar","Active notes")}</option><option value="archived">{ui("Arşiv","Archive")}</option><option value="trashed">{ui("Çöp kutusu","Trash")}</option><option value="all">{ui("Hepsi","All")}</option></select></label>}
        <label>{ui("Sıralama","Sort by")}<select value={sort} onChange={e=>filter(setSort,e.target.value)}><option value="updated">{ui("Son güncellenen","Last updated")}</option><option value="title">{ui("Başlık","Title")}</option><option value="created">{ui("Oluşturulma","Created")}</option></select></label>
        {view!=='pinned'&&<label className="pin-filter"><input type="checkbox" checked={pinned} onChange={e=>{setPinned(e.target.checked);setOffset(0)}}/> {ui("Yalnızca sabitler","Pinned only")}</label>}
      </div>}
      {view==='collections'&&<div className="collection-strip">
        {data?.collections.map(v=><button key={v} aria-pressed={collection===v} onClick={()=>filter(setCollection,v===collection?'':v)}><Folder size={14}/>{v}</button>)}
        {!loading&&!data?.collections.length&&<small>{ui("Bir notun özelliklerinden koleksiyon oluşturabilirsin.","Create a collection from note properties.")}</small>}
      </div>}
      <div className="note-count-line">
        <small>{loading?ui("Yükleniyor…","Loading…"):(data?.total??0)+' not'}</small>
        {(filtered||sort!=='updated')&&<button className="text-button" onClick={reset}><X size={13}/>{ui("Temizle","Clear")}</button>}
      </div>
      {error&&<p role="alert" className="workspace-error">{error}</p>}
      <div className="notes-list">{data?.items.map(r=><button key={r.id} className="note-tile" disabled={busy} onClick={()=>void loadNote(r.id)}>
        {pages.find(p=>p.id===r.id)?.icon||(r.pinned?<Pin size={17} aria-label={ui("Sabit","Pinned")}/>:<FileText size={17}/>)}
        <span className="note-cell"><strong>{r.title}</strong>{r.excerpt&&<span>{r.excerpt.startsWith(marker.trim())?ui("Özel tablo","Custom table"):r.excerpt.replace(/^#+\s*/,'')}</span>}</span>
        <span className="note-cell-meta">{r.library.collection&&<span>{r.library.collection}</span>}{r.library.tags.slice(0,2).map(t=><span key={t}>#{t}</span>)}</span>
        <small>{shortDate.format(new Date(r.updatedAt))}</small>
      </button>)}</div>
      {empty&&<div className="note-empty">
        <NotebookPen size={37} strokeWidth={1.3}/>
        <h2>{welcoming?ui("İlk notunu yaz","Write your first note"):filtered?ui("Eşleşen not yok","No matching notes"):ui("Bu görünümde not yok.","No notes in this view.")}</h2>
        {welcoming&&<div>{templates.map((t,i)=>{const Icon=templateIcons[i];return <button key={t.name} disabled={busy} onClick={()=>create(i)}><Icon size={16}/>{t.name}</button>})}</div>}
        {filtered&&<button className="text-button" onClick={reset}>{ui("Tümünü göster","Show all")}</button>}
      </div>}
      {(offset>0||data?.hasMore)&&<div className="work-actions"><button className="text-button" disabled={loading||!offset} onClick={()=>setOffset(n=>Math.max(0,n-50))}>{ui("Önceki","Previous")}</button><button className="text-button" disabled={loading||!data?.hasMore} onClick={()=>setOffset(n=>n+50)}>{ui("Sonraki","Next")}</button></div>}
    </section>
  </section>
}
