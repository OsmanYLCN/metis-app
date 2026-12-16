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
const shortDate=new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'short',year:'numeric'});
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
    const title=index===2?'Günlük · '+new Date().toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric'}):template.title;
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
    <section className="notes-library" aria-label="Not kütüphanesi">
      <div className="library-actions">
        <label className="note-search"><Search size={16}/><input type="search" aria-label="Notlarda ara" placeholder="Notlarda ara" value={query} maxLength={100} onChange={e=>filter(setQuery,e.target.value)}/></label>
        <button className="icon-button" aria-label="Filtrele ve sırala" title="Filtrele ve sırala" aria-expanded={filters}
          data-on={filtered||sort!=='updated'||filters} onClick={()=>setFilters(!filters)}><SlidersHorizontal size={17}/></button>
        <button className="icon-button" aria-label="Notları yenile" title="Yenile" disabled={loading} onClick={()=>{setError('');reload()}}><RefreshCw size={16}/></button>
        <button className="icon-button" title="Boş tablo oluştur" aria-label="Boş tablo oluştur" disabled={busy} onClick={()=>createGrid(presets()[0])}><Table2 size={17}/></button>
        <div className="note-create">
          <button className="primary-button" disabled={busy} onClick={()=>create(0)}><Plus size={16}/> Yeni not</button>
          <details ref={menu} className="note-menu" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}
            onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}>
            <summary aria-label="Şablonlar ve içe aktarma" title="Şablonlar ve içe aktarma"><ChevronDown size={15}/></summary>
            <div className="note-dropdown">
              <small>Şablonlar</small>
              {templates.slice(1).map((t,i)=>{const Icon=templateIcons[i+1];return <button key={t.name} disabled={busy} onClick={()=>create(i+1)}><Icon size={16}/>{t.name}</button>})}
              {custom.length>0&&<small>Şablonlarım</small>}
              {custom.map(p=><button key={p.id} disabled={busy} onClick={()=>void useTemplate(p.id)}>{p.title}</button>)}
              <hr/><small>Özel tablolar</small>
              {presets().map(t=><button key={t.title} disabled={busy} onClick={()=>createGrid(t)}>{t.title}</button>)}
              <hr/><button disabled={busy} onClick={()=>{if(menu.current)menu.current.open=false;void loadNote()}}><Upload size={16}/>Markdown içe aktar</button>
            </div>
          </details>
        </div>
      </div>
      {!!pages.length&&!lockedLife&&<PageTree pages={pages} open={id=>void loadNote(id)}/>}
      {filters&&<div className="note-filter-options">
        <label>Koleksiyon<select value={collection} onChange={e=>filter(setCollection,e.target.value)}><option value="">Tümü</option>{data?.collections.map(v=><option key={v}>{v}</option>)}</select></label>
        <label>Etiket<select value={tag} onChange={e=>filter(setTag,e.target.value)}><option value="">Tümü</option>{data?.tags.map(v=><option key={v}>{v}</option>)}</select></label>
        {!lockedLife&&<label>Görünüm<select value={life} onChange={e=>filter(setLife,e.target.value)}><option value="active">Aktif notlar</option><option value="archived">Arşiv</option><option value="trashed">Çöp kutusu</option><option value="all">Hepsi</option></select></label>}
        <label>Sıralama<select value={sort} onChange={e=>filter(setSort,e.target.value)}><option value="updated">Son güncellenen</option><option value="title">Başlık</option><option value="created">Oluşturulma</option></select></label>
        {view!=='pinned'&&<label className="pin-filter"><input type="checkbox" checked={pinned} onChange={e=>{setPinned(e.target.checked);setOffset(0)}}/> Yalnızca sabitler</label>}
      </div>}
      {view==='collections'&&<div className="collection-strip">
        {data?.collections.map(v=><button key={v} aria-pressed={collection===v} onClick={()=>filter(setCollection,v===collection?'':v)}><Folder size={14}/>{v}</button>)}
        {!loading&&!data?.collections.length&&<small>Bir notun özelliklerinden koleksiyon oluşturabilirsin.</small>}
      </div>}
      <div className="note-count-line">
        <small>{loading?'Yükleniyor…':(data?.total??0)+' not'}</small>
        {(filtered||sort!=='updated')&&<button className="text-button" onClick={reset}><X size={13}/>Temizle</button>}
      </div>
      {error&&<p role="alert" className="workspace-error">{error}</p>}
      <div className="notes-list">{data?.items.map(r=><button key={r.id} className="note-tile" disabled={busy} onClick={()=>void loadNote(r.id)}>
        {pages.find(p=>p.id===r.id)?.icon||(r.pinned?<Pin size={17} aria-label="Sabit"/>:<FileText size={17}/>)}
        <span className="note-cell"><strong>{r.title}</strong>{r.excerpt&&<span>{r.excerpt.startsWith(marker.trim())?'Özel tablo':r.excerpt.replace(/^#+\s*/,'')}</span>}</span>
        <span className="note-cell-meta">{r.library.collection&&<span>{r.library.collection}</span>}{r.library.tags.slice(0,2).map(t=><span key={t}>#{t}</span>)}</span>
        <small>{shortDate.format(new Date(r.updatedAt))}</small>
      </button>)}</div>
      {empty&&<div className="note-empty">
        <NotebookPen size={37} strokeWidth={1.3}/>
        <h2>{welcoming?'İlk notunu yaz':filtered?'Eşleşen not yok':'Bu görünümde not yok.'}</h2>
        {welcoming&&<div>{templates.map((t,i)=>{const Icon=templateIcons[i];return <button key={t.name} disabled={busy} onClick={()=>create(i)}><Icon size={16}/>{t.name}</button>})}</div>}
        {filtered&&<button className="text-button" onClick={reset}>Tümünü göster</button>}
      </div>}
      {(offset>0||data?.hasMore)&&<div className="work-actions"><button className="text-button" disabled={loading||!offset} onClick={()=>setOffset(n=>Math.max(0,n-50))}>Önceki</button><button className="text-button" disabled={loading||!data?.hasMore} onClick={()=>setOffset(n=>n+50)}>Sonraki</button></div>}
    </section>
  </section>
}
