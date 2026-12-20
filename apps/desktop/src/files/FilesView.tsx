import {DirectoryView} from './DirectoryView';
import {BatchTools,DropZone} from './BatchTools';
import {fileKey,readLists,remember,keepsHistory} from '../search/library';
import {confirmAction,openMenu,notifyError,notify} from '../ui/Interactions';
import {isPreview} from '../distribution';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {Star,FolderPlus,Plus,Download,Cloud,Search,SlidersHorizontal,List,LayoutGrid,Ellipsis,
  ChevronRight,ChevronLeft,RefreshCw,Paperclip,ArrowUpDown,X,FolderOpen} from 'lucide-react';
import {FileInspector} from './FileInspector';
import {FileGlyph,Thumbnail} from './FilePreview';
import './files.css';
import {loginStore} from '../identity/login';import {loginSettings} from '../identity/config';import type {TaskOwner} from '../tasks/client';
import {call,transfer,size,type FileInfo,type FileRecord,type FilePage,type Folder} from './client';
const categories={all:'Tüm türler',file:'Dosyalar',folder:'Klasörler',document:'Belgeler',sheet:'Tablolar',image:'Görseller',media:'Ses ve video',archive:'Arşivler',other:'Diğer dosyalar'};
const defaults={category:'all',sort:'default',attached:false,large:false};
function readGrid(){
  try{return localStorage.getItem('metis.files.layout')==='grid'}catch{return false}
}
export function FilesView({view,onAccount,onOpenNote,initialId="",initialKind="file"}:{view?:string;initialId?:string;initialKind?:string;onAccount:()=>void;onOpenNote:(id:string)=>void}){
 const s=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
 if(!window.__TAURI__)return <section className="empty-state"><h2>Dosyalar Windows uygulamasında.</h2></section>;
 if(s.phase!=='signedIn'||s.expiresAt<=Date.now()||loginSettings.kind!=='ready')return <section className="empty-state"><h2>Dosyalarını görmek için giriş yap.</h2><button className="primary-button" onClick={onAccount}>Hesabıma git</button></section>;
 const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:s.userId.toLowerCase()};
 if(view==='people'||view==='links')return <DirectoryView key={owner.projectRef+owner.userId+view+initialId} people={view==='people'} initialId={initialId} owner={owner}/>;
 return <FileBoard view={view} key={owner.projectRef+owner.userId} owner={owner} initialId={initialId} initialKind={initialKind} onOpenNote={onOpenNote}/>;
}
export function FileBoard({view,owner,noteId='',onOpenNote,initialId='',initialKind='file'}:{view?:string;initialId?:string;initialKind?:string;owner:TaskOwner;noteId?:string;onOpenNote?:(id:string)=>void}){
 const [folder,setFolder]=useState('all'),[query,setQuery]=useState(''),[trashed,setTrashed]=useState(view==="trash"),[offset,setOffset]=useState(0),[refresh,setRefresh]=useState(0),[data,setData]=useState<FilePage|null>(null);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[message,setMessage]=useState(''),[error,setError]=useState(''),[editing,setEditing]=useState<FileRecord|null>(null),[draft,setDraft]=useState<FileInfo|Folder|null>(null);
 const [options,setOptions]=useState(defaults),[filters,setFilters]=useState(false);
 const [choosing,choose]=useState(false),[checked,check]=useState<string[]>([]);
 useEffect(()=>check([]),[folder,query,offset,options,trashed]);
 const [showCloud,setShowCloud]=useState(false);
 const [grid,setGrid]=useState(()=>!noteId&&readGrid());
 const [cloud,setCloud]=useState('Bulut bağlantısı henüz kontrol edilmedi.'),[progress,setProgress]=useState<{title:string;n:number;total:number}|null>(null);
 const listKey=fileKey(owner);
 const [lists,setLists]=useState(()=>readLists(listKey));
 const orderedIds=view==='recent'||view==='favorites'?lists[view]:undefined;
 function mark(id:string,favorite=false,undo=false){
   if(!favorite&&!keepsHistory(owner))return;
   if(!favorite)remember(owner,'file',id);
   const current=readLists(listKey);
   const key=favorite?'favorites':'recent';
   const items=current[key], others=items.filter(v=>v!==id);
   if(favorite&&!items.includes(id)&&items.length>=10000){setError('Favori sınırına ulaştın.');return}
   current[key]=favorite&&items.includes(id)?others:[id,...others].slice(0,favorite?10000:100);
   try{localStorage.setItem(listKey,JSON.stringify(current));setLists(current)}
   catch{setError('Dosya tercihleri bu cihaza kaydedilemedi.');return}
   if(!favorite)return;
   const added=current.favorites.includes(id);
   if(undo){notify('Favori değişikliği geri alındı.');return}
   notify(added?'Favorilere eklendi.':'Favorilerden çıkarıldı.',()=>{
     if(!mounted.current||readLists(listKey).favorites.includes(id)!==added){notifyError('Favoriler değişti. Listeyi kontrol et.');return}
     mark(id,true,true);
   });
 }
 const lock=useRef(false),abort=useRef<AbortController|null>(null),mounted=useRef(true);const dirty=!!draft&&!!editing&&(JSON.stringify(draft)!==JSON.stringify(editing.payload)||!editing.digest);
 useEffect(()=>{mounted.current=true;const wake=()=>setRefresh(n=>n+1);window.addEventListener('metis-workspace-updated',wake);return()=>{mounted.current=false;abort.current?.abort();window.removeEventListener('metis-workspace-updated',wake)}},[]);
 useEffect(()=>{let live=true;setLoading(true);const timer=setTimeout(()=>call<FilePage>('files_list',owner,{folder:noteId?'all':folder,note:noteId,query,trashed,offset,orderedIds:orderedIds??null,options}).then(v=>{if(live){if(!v.items.length&&offset)setOffset(Math.max(0,offset-50));else setData(v)}}).catch(e=>{if(live){setData(null);setError(e.message)}}).finally(()=>{if(live)setLoading(false)}),150);return()=>{live=false;clearTimeout(timer)}},[owner.projectRef,owner.userId,folder,noteId,query,trashed,offset,refresh,orderedIds,options]);
 useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 useEffect(()=>{
  if(!initialId)return;
  let live=true;
  call<FileRecord>('files_get',owner,{kind:initialKind,id:initialId}).then(r=>{
   if(!live)return;
   if(r.kind==='folder'&&r.payload.lifecycle==='active')setFolder(r.id);
   else {if(r.kind==='file'&&r.payload.lifecycle==='active')mark(r.id);setEditing(r);setDraft(structuredClone(r.payload));}
  }).catch(()=>{if(live)setError('Aradığın dosya veya klasör artık kullanılamıyor.')});
  return()=>{live=false};
 },[initialId,initialKind,owner.projectRef,owner.userId]);
 async function abandon(){return !dirty||await confirmAction('Kaydedilmemiş dosya/klasör düzenlemesinden vazgeçilsin mi?','Kaydetmeden devam et')}
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');setMessage('');try{await fn()}catch(e){if(mounted.current)setError(e instanceof Error?e.message:'İşlem tamamlanamadı.')}finally{lock.current=false;if(mounted.current){setBusy(false);setProgress(null);setRefresh(n=>n+1)}}}
 function change(){window.dispatchEvent(new Event('metis-workspace-updated'));}
 async function edit(r:FileRecord){if(!await abandon())return;await run(async()=>{const current=await call<FileRecord>('files_get',owner,{kind:r.kind,id:r.id});if(mounted.current){if(current.kind==='file'&&current.payload.lifecycle==='active')mark(current.id);setEditing({...current,category:r.category});setDraft(structuredClone(current.payload))}})}
 async function createFolder(){if(busy||!await abandon())return;setError('');setMessage('');const payload:Folder={title:'',parentId:folder==='all'||!folder?null:folder,lifecycle:'active'};setEditing({kind:'folder',id:crypto.randomUUID().replaceAll('-',''),payload,digest:'',parts:[],uploaded:[]});setDraft(payload)}
 async function close(){
   if(!busy&&await abandon()){setEditing(null);setDraft(null);setError('');setMessage('')}
 }
 async function save(next:FileInfo|Folder){
   if(!editing)return;
   await run(async()=>{
     await call('files_save',owner,{kind:editing.kind,id:editing.id,digest:editing.digest,payload:{...next,title:next.title.trim()}});
     if(mounted.current){
       setEditing(null);setDraft(null);
       setMessage(next.lifecycle!==editing.payload.lifecycle?(next.lifecycle==='trashed'?'Çöp kutusuna taşındı.':'Geri yüklendi.'):
         editing.digest?'Değişiklikler kaydedildi.':'Klasör oluşturuldu.');
     }
     change();
   })
 }
 async function reloadParts(r:FileRecord){
   if(!editing)return;
   const current=await call<FileRecord>('files_get',owner,{kind:r.kind,id:r.id});
   if(mounted.current){
     if(current.digest!==r.digest)throw new Error('Dosya bilgileri değişti. Dosyayı tekrar aç.');
     setEditing({...r,parts:current.parts,uploaded:current.uploaded});
   }
 }
 function upload(r:FileRecord,direction:'up'|'down'){
   void run(async()=>{
     const controller=new AbortController();abort.current=controller;
     setProgress({title:r.payload.title,n:0,total:(r.payload as FileInfo).chunks.length});
     try{
       const result=await transfer(owner,r.id,direction,controller.signal,(n,total)=>{
         if(mounted.current)setProgress({title:r.payload.title,n,total});
       });
       if(mounted.current)setMessage(result);
       change();
     }finally{
       abort.current=null;
       if(mounted.current)await reloadParts(r);
     }
   })
 }
 function exportCopy(r:FileRecord){
   void run(async()=>{
     if(await call<boolean>('files_export',owner,{id:r.id})){
       mark(r.id);setMessage('Dosya seçtiğin konuma kaydedildi.');
     }
   })
 }
 function importFile(){
   void run(async()=>{
     const r=await call<FileRecord|null>('files_import',owner,{folder:folder==='all'||!folder?null:folder,note:noteId||null});
     if(r){mark(r.id);setMessage('Dosya bu cihaza kopyalandı.');change()}
   })
 }
 function checkCloud(){
   void run(async()=>{
     const controller=new AbortController();abort.current=controller;
     try{
       const r=await loginStore.fileRequest(owner,'status',controller.signal) as {configured:boolean;demo:boolean};
       setCloud(r.configured?r.demo?'Yerel demo deposu etkin.':'Bulut deposu ayarlandı. Bağlantı aktarım sırasında doğrulanır.':'Bulut deposu ayarlanmamış. Yerel dosyalarını kullanabilirsin.');
     }finally{abort.current=null}
   })
 }
 const folders=new Map(data?.folders.map(f=>[f.id,f.payload]));
 function trail(id:string|null){
   const result:{id:string;title:string}[]=[];
   const visited=new Set<string>();
   while(id&&id!=='all'&&!visited.has(id)){
     visited.add(id);
     const f=folders.get(id);
     result.unshift({id,title:f?.title??'Klasör henüz alınmadı'});
     id=f?.parentId??null;
   }
   return result;
 }
 const path=(id:string|null)=>trail(id).map(f=>f.title).join(' / ')||'Ana dizin';
 function locations(selected:string|null,move=false){
   return <><option value="">Ana dizin</option>
     {selected&&selected!=='all'&&!folders.has(selected)&&<option value={selected}>Klasör henüz alınmadı</option>}
     {data?.folders.filter(f=>!move||((f.payload.lifecycle==='active'||f.id===selected)&&
       (editing?.kind!=='folder'||!trail(f.id).some(part=>part.id===editing.id))))
       .map(f=><option key={f.id} value={f.id}>{path(f.id)}{f.payload.lifecycle==='trashed'?' · Çöp kutusu':''}</option>)}
   </>;
 }
 function navigate(id:string){
   remember(owner,'folder',id);
   setFolder(id);setOffset(0);setQuery('');setError('');setMessage('');
   setOptions({...defaults,sort:options.sort});
 }
 function filter(patch:Partial<typeof defaults>){setOptions({...options,...patch});setOffset(0)}
 function reset(){setQuery('');filter(defaults);setFolder('all')}
 const canAdd=!orderedIds&&!trashed&&(folder==='all'||!folder||folders.get(folder)?.lifecycle==='active');
 const active=[options.category!=='all',options.attached,options.large].filter(Boolean).length;
 const feedback=<>
   {error&&<p role="alert" className="workspace-error">{error}</p>}
   {message&&<p role="status" className="workspace-notice">{message}</p>}
   {progress&&<div className="file-progress" role="status">
     <progress aria-label={progress.title} max={progress.total||1} value={progress.n}/>
     <span>{progress.n}/{progress.total} parça</span>
     <button className="text-button" onClick={()=>abort.current?.abort()}>Durdur</button>
   </div>}
 </>;
 return <section className={'files-board'+(noteId?' note-attachments':'')} data-workspace-dirty={dirty} aria-label={noteId?'Not ekleri':'Dosya kütüphanesi'}>
   <div className="library-tools">
     {!noteId&&<div className="library-layout" role="group" aria-label="Dosya görünümü">
       {[false,true].map(isGrid=><button key={String(isGrid)} aria-label={isGrid?'Galeri':'Liste'} title={isGrid?'Galeri':'Liste'} aria-pressed={grid===isGrid}
         onClick={()=>{setGrid(isGrid);try{localStorage.setItem('metis.files.layout',isGrid?'grid':'list')}catch{/* session only */}}}>
         {isGrid?<LayoutGrid size={16}/>:<List size={17}/>}<span>{isGrid?'Galeri':'Liste'}</span>
       </button>)}
     </div>}
     <label className="search-field"><Search size={16}/><input type="search" aria-label="Dosyalarda ara" maxLength={100} value={query}
       placeholder={noteId?'Eklerde ara':folder==='all'?'Ad veya metin ara':'Bu klasörde ara'} onChange={e=>{setQuery(e.target.value);setOffset(0)}}/></label>
     <button className="secondary-button" aria-expanded={filters} onClick={()=>setFilters(!filters)}>
       <SlidersHorizontal size={15}/>Filtre{active>0&&' · '+active}</button>
     {canAdd&&<>
       {!noteId&&<button className="secondary-button" disabled={busy} onClick={createFolder} aria-label="Klasör oluştur" title="Klasör oluştur"><FolderPlus size={16}/>Yeni klasör</button>}
       <button className="primary-button" disabled={busy} onClick={importFile} title="Cihazından bir kopya ekle · En fazla 20 MB">
         <Plus size={17}/>{noteId?'Dosya ekle':'Dosya içe aktar'}</button>
     </>}
   </div>
   {filters&&<div className="library-filters">
     {!noteId&&<label>Konum<select value={folder} onChange={e=>{setFolder(e.target.value);setOffset(0)}}>
       <option value="all">Tüm konumlar</option>{locations(folder)}</select></label>}
     <label>Tür<select value={options.category} onChange={e=>filter({category:e.target.value})}>
       {Object.entries(categories).filter(([key])=>!(noteId||orderedIds)||!['file','folder'].includes(key))
         .map(([key,name])=><option key={key} value={key}>{name}</option>)}
     </select></label>
     {!noteId&&<label className="library-toggle"><input type="checkbox" checked={options.attached}
       onChange={e=>filter({attached:e.target.checked})}/>Not ekleri</label>}
     <label className="library-toggle"><input type="checkbox" checked={options.large}
       onChange={e=>filter({large:e.target.checked})}/>1 MB ve üzeri</label>
     <button className="text-button" onClick={reset}>Temizle</button>
   </div>}
   <div className="library-nav">
     {noteId?<label className="library-toggle"><input type="checkbox" checked={trashed} onChange={e=>{setTrashed(e.target.checked);setOffset(0)}}/>Çöp kutusu</label>:
       <div className="library-trail" aria-label="Klasör yolu">
         <button onClick={()=>navigate('all')} disabled={folder==='all'}>{trashed?'Çöp kutusu':orderedIds?'Tüm konumlar':'Tümü'}</button>
         {folder!=='all'&&[{id:'',title:'Ana dizin'},...trail(folder)].map(f=><span key={f.id}>
           <ChevronRight size={13}/><button disabled={folder===f.id} title={f.title} onClick={()=>navigate(f.id)}>{f.title}</button></span>)}
       </div>}
     <span className="library-count" aria-live="polite">{loading&&!data?'Aranıyor…':data&&<>{data.total} öğe{!!data.totalBytes&&' · '+size(data.totalBytes)}</>}</span>
     <label className="library-sort"><ArrowUpDown size={14}/><select aria-label="Dosyaları sırala" value={options.sort} onChange={e=>filter({sort:e.target.value})}>
       {orderedIds&&<option value="default">{view==='recent'?'Son kullanım':'Son yıldızlanan'}</option>}
       <option value={orderedIds?'name':'default'}>Ad A–Z</option><option value="reverse">Ad Z–A</option>
       <option value="largest">Büyükten küçüğe</option><option value="smallest">Küçükten büyüğe</option>
     </select></label>
     {!isPreview&&!noteId&&<button className="icon-button" aria-label="Bulut aktarımı" title="Bulut aktarımı" aria-expanded={showCloud} onClick={()=>setShowCloud(!showCloud)}><Cloud size={17}/></button>}
     <button className="icon-button" title="Yenile" aria-label="Dosyaları yenile" disabled={loading||busy} onClick={()=>{setMessage('');setError('');setRefresh(n=>n+1)}}><RefreshCw size={15}/></button>
   </div>
   {showCloud&&<div className="library-cloud">
     <span>Dosya içeriğini yüklemek için dosyayı seçip Bulut aktarımı bölümünü aç. {cloud}</span>
     <button className="text-button" disabled={busy} onClick={checkCloud}>Bağlantıyı kontrol et</button>
   </div>}
   {active>0&&!filters&&<div className="library-selection">
     {[options.category!=='all'&&categories[options.category as keyof typeof categories],options.attached&&'Not ekleri',options.large&&'1 MB ve üzeri'].filter(Boolean).join(' · ')}
     <button className="icon-button" aria-label="Filtreleri kaldır" onClick={()=>filter({...defaults,sort:options.sort})}><X size={14}/></button>
   </div>}
   {canAdd&&!noteId&&<DropZone owner={owner} folder={folder} disabled={busy||!!editing} run={run} change={change} message={setMessage}/>}
   {!noteId&&data&&<BatchTools {...{owner,checked,check,choosing,choose,trashed,run,change}} busy={busy||loading} data={data} locations={locations(null,true)} message={setMessage}/>}
   {!editing&&feedback}
   <div className={'files-list'+(grid?' library-grid':'')} aria-busy={loading}>
     {!grid&&!!data?.items.length&&<div className="library-columns" aria-hidden><span>Ad</span><span>Konum</span><span>Boyut</span></div>}
     {data?.items.map(r=>{
       const p=r.payload, file='chunks' in p?p:null,local=file&&r.parts.length===file.chunks.length;
       const parent='parentId' in p?p.parentId:p.folderId;
       const starred=lists.favorites.includes(r.id);
       const menu=(e:React.MouseEvent|React.KeyboardEvent)=>{
         if(busy||loading)return;
         openMenu(e,p.title,[
           ...(r.kind==='folder'&&!trashed?[{label:'Klasörü aç',run:()=>navigate(r.id)}]:[]),
           {label:'Ayrıntılar ve işlemler',icon:Ellipsis,run:()=>edit(r)},
           ...(file&&!trashed&&!noteId?[{label:starred?'Favorilerden çıkar':'Favorilere ekle',icon:Star,run:()=>mark(r.id,true)}]:[]),
           ...(file&&(!isPreview||local)?[{label:local?'Dışa aktar':'Cihaza indir',icon:local?Download:Cloud,run:()=>local?exportCopy(r):upload(r,'down')}]:[])
         ]);
       };
       return <article className="file-row" key={r.kind+r.id} onContextMenu={menu} onKeyDown={menu}>
         <button className="library-name" aria-pressed={choosing&&file?checked.includes(r.id):undefined} title={p.title} disabled={busy||loading}
           onClick={()=>choosing&&file?check(checked.includes(r.id)?checked.filter(v=>v!==r.id):[...checked,r.id]):r.kind==='folder'&&!trashed?navigate(r.id):void edit(r)}>
           {choosing&&file&&<span aria-hidden>{checked.includes(r.id)?'☑':'☐'}</span>}
           {grid&&file&&local&&r.category==='image'?<Thumbnail owner={owner} record={r}/>:<FileGlyph record={r}/>}<span>{p.title}</span>
           {file?.noteId&&<Paperclip size={13} aria-label="Not eki"/>}
         </button>
         <div className="library-location" title={path(parent)}>{path(parent)}</div>
         <small>{file?size(file.bytes):'—'}</small>
         <div className="file-row-actions">
           {file&&!trashed&&!noteId&&<button className="icon-button" aria-pressed={starred}
             aria-label={p.title+' · Favori'} title={starred?'Favorilerden çıkar':'Favorilere ekle'}
             disabled={loading||busy} onClick={()=>mark(r.id,true)}><Star size={16} fill={starred?'currentColor':'none'}/></button>}
           {file&&(!isPreview||local)&&<button className="icon-button" aria-label={p.title+(local?' · Dışa aktar':' · Cihaza indir')}
             title={local?'Dışa aktar':'Bu cihazda yok · İndir'} disabled={busy||loading} onClick={()=>local?exportCopy(r):upload(r,'down')}>
             {local?<Download size={16}/>:<Cloud size={17}/>}</button>}
           <button className="icon-button" aria-label={p.title+' · İşlemler'} title="Ayrıntılar ve işlemler"
             disabled={busy||loading} onClick={()=>void edit(r)}><Ellipsis size={18}/></button>
         </div>
       </article>;
     })}
     {data&&!data.items.length&&<div className="library-empty">
       <FolderOpen size={30}/>
       <strong>{query||active?'Eşleşen kayıt yok':trashed?'Çöp kutusu boş':view==='favorites'?'Henüz favori yok':view==='recent'?'Henüz dosya açmadın':noteId?'Bu notun eki yok':folder==='all'?'Henüz dosya eklemedin':'Klasör boş'}</strong>
       {query||active?<button className="text-button" onClick={reset}>Aramayı ve filtreleri temizle</button>:
         view==='favorites'?<span>Burada görmek istediğin dosyanın yıldızına tıkla.</span>:
         canAdd&&<span>İçe aktardığın dosyanın aslı değişmez. Dosya başına en fazla 20 MB.</span>}
     </div>}
   </div>
   {(offset>0||data?.hasMore)&&<div className="library-pages">
     <button className="text-button" disabled={loading||!offset} onClick={()=>setOffset(n=>Math.max(0,n-50))}><ChevronLeft size={14}/>Önceki</button>
     <span>{offset+1}–{offset+(data?.items.length??0)} / {data?.total}</span>
     <button className="text-button" disabled={loading||!data?.hasMore} onClick={()=>setOffset(n=>n+50)}>Sonraki<ChevronRight size={14}/></button>
   </div>}
   {editing&&draft&&<FileInspector openVersion={id=>void edit({...editing,id,kind:'file'})} key={editing.id} record={editing} owner={owner} draft={draft} update={setDraft} dirty={dirty} busy={busy}
     close={close} save={next=>void save(next)} locations={locations('parentId' in draft?draft.parentId:draft.folderId,true)}
     feedback={feedback} openNote={onOpenNote} exportCopy={()=>exportCopy(editing)} transfer={direction=>upload(editing,direction)}
     resetUpload={()=>void run(async()=>{
       await call('files_ack',owner,{id:editing.id,part:null});await reloadParts(editing);
       setMessage('Yükleme ilerlemesi sıfırlandı. Yerel içerik korundu.');
     })}/>}
 </section>
}
