import {useMemo,useState,useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {ChevronRight,Folder,Plus} from 'lucide-react';
import {NotePreview} from '../workspace/NotePreview';
import type {TaskOwner} from '../tasks/client';
import {ancestors,covers,emptyPage,headings,icons,noteLink,type Item,type Page} from './pages';
import type {Note} from './client';
import './pages.css';

type Nav={pages:Item[];open:(id:string)=>void};
const caption=(p:Item)=>[p.icon,p.title].filter(Boolean).join(' ');
export function PageTree({pages,open}:Nav){
 const [folder,choose]=useState('');
 const [closed,setClosed]=useState<string[]>([]);
 const groups=useMemo(()=>{
  const byId=new Map(pages.map(p=>[p.id,p]));
  const groups=new Map<string,Item[]>();
  for(const p of pages){
   const parent=byId.has(p.parent)?p.parent:'';
   if(!groups.has(parent))groups.set(parent,[]);
   groups.get(parent)!.push(p);
  }
  return groups;
 },[pages]);
 const folders=[...new Set(pages.map(p=>p.folder).filter(Boolean))];
 const seen=new Set<string>();
 const tree:{p:Item;level:number}[]=[];
 function walk(p:Item,level:number,hidden:boolean){
  if(seen.has(p.id))return;
  seen.add(p.id);
  if(!hidden)tree.push({p,level});
  for(const child of groups.get(p.id)??[])walk(child,level+1,hidden||closed.includes(p.id));
 }
 for(const p of groups.get('')??[])walk(p,0,false);
 for(const p of pages)if(!seen.has(p.id))walk(p,0,false);
 return <details className="page-tree"><summary>Sayfalar ve klasörler · {pages.length}</summary>
 <div className="page-tools"><button type="button" aria-pressed={!folder} onClick={()=>choose('')}>Tümü</button>
 {folders.map(f=><button type="button" key={f} aria-pressed={folder===f} onClick={()=>choose(f)}><Folder size={14}/>{f}</button>)}</div>
 <div className="page-branches">{(folder?pages.filter(p=>p.folder===folder).map(p=>({p,level:0})):tree).map(({p,level})=>
  <div key={p.id} style={{paddingLeft:Math.min(level,12)*18}}>
   {!folder&&groups.has(p.id)?<button type="button" aria-label={p.title+' alt sayfaları'} aria-expanded={!closed.includes(p.id)} onClick={()=>setClosed(closed.includes(p.id)?closed.filter(v=>v!==p.id):[...closed,p.id])}><ChevronRight size={14}/></button>:<i/>}
   <button type="button" onClick={()=>open(p.id)}>{caption(p)}</button><small>{p.folder}</small>
  </div>)}</div></details>
}

type Props=Nav&{table:boolean;id:string;draft:Note;saved:boolean;patch:(p:Page)=>void;append:(link:string)=>void;child:()=>void;template:()=>void;go:(n:number)=>void};
export function PageTools({table,id,draft,pages,saved,patch,open,child,template,append,go}:Props){
 const page=draft.page??emptyPage;
 const [target,setTarget]=useState('');
 const parents=ancestors(pages,page.parent);
 const children=pages.filter(p=>p.parent===id);
 const backlinks=pages.filter(p=>p.links.includes(id)&&p.id!==id);
 const outline=headings(draft.body);
 const possible=useMemo(()=>{
  const denied=new Set([id]);
  const children=new Map<string,string[]>();
  for(const p of pages){if(!children.has(p.parent))children.set(p.parent,[]);children.get(p.parent)!.push(p.id)}
  for(const key of denied)for(const child of children.get(key)??[])denied.add(child);
  return pages.filter(p=>!denied.has(p.id));
 },[pages,id]);
 const links=(values:Item[])=>values.map(p=><button key={p.id} type="button" onClick={()=>open(p.id)}>{caption(p)}</button>);
 return <>
 {parents.length>0&&<nav className="page-tools page-path" aria-label="Üst sayfalar">{links(parents)}</nav>}
 {page.cover>0&&<div className="page-cover" data-cover={page.cover}/>}
 <div className="page-tools page-actions">
 <details><summary>{page.icon||'＋'} Sayfa düzeni</summary>
 <div className="page-fields">
 <div>{icons.map(v=><button key={v} type="button" aria-pressed={v===page.icon} onClick={()=>patch({...page,icon:v})}>{v||'Simgesiz'}</button>)}</div>
 <label>Kapak<select aria-label="Kapak" value={page.cover} onChange={e=>patch({...page,cover:+e.target.value})}>{covers.map((v,i)=><option key={v} value={i}>{v}</option>)}</select></label>
 <label>Üst sayfa<select aria-label="Üst sayfa" value={page.parent} onChange={e=>patch({...page,parent:e.target.value})}><option value="">Ana düzey</option>
 {page.parent&&!possible.some(p=>p.id===page.parent)&&<option value={page.parent}>Üst sayfa kullanılamıyor</option>}
 {possible.map(p=><option key={p.id} value={p.id}>{caption(p)}</option>)}</select></label>
 <label>Klasör<input list="page-folders" placeholder="Seç veya oluştur" value={page.folder} maxLength={80} onChange={e=>patch({...page,folder:e.target.value})}/></label>
 <datalist id="page-folders">{[...new Set(pages.map(p=>p.folder).filter(Boolean))].map(v=><option key={v}>{v}</option>)}</datalist>
 <button type="button" disabled={!draft.title.trim()} onClick={template}>Şablon olarak sakla</button>
 </div></details>
 <details><summary>Bağlantılar · {backlinks.length} geri bağlantı</summary>
 <div className="page-fields">{!table&&<><label>Nota bağla<select aria-label="Nota bağla" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Sayfa seç</option>
 {pages.filter(p=>p.id!==id).map(p=><option key={p.id} value={p.id}>{caption(p)}</option>)}</select></label>
 <button type="button" disabled={!target} onClick={()=>{const p=pages.find(r=>r.id===target);if(p){append(noteLink(p.id,p.title));setTarget('')}}}>Bağlantıyı ekle</button></>}{table&&<small>Diğer notları bağlamak için Not bağlantısı alanı ekle.</small>}
 {!!backlinks.length&&<div>Bu sayfaya bağlananlar {links(backlinks)}</div>}</div></details>
 {!!outline.length&&<details><summary>İçindekiler</summary><nav>{outline.map(h=><button type="button" key={h.index} style={{paddingLeft:h.depth*12}} onClick={()=>go(h.index)}>{h.title}</button>)}</nav></details>}
 {saved&&<button type="button" onClick={child}><Plus size={14}/>Alt sayfa</button>}
 </div>
 {!!children.length&&<nav className="page-tools" aria-label="Alt sayfalar">Alt sayfalar {links(children)}</nav>}
 </>
}

export function PrintNote({owner,note,close}:{owner:TaskOwner;note:Note;close:()=>void}){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=root.current!;
  el.querySelectorAll('details').forEach(d=>d.open=true);
  const title=document.title;
  document.title=note.title;
  window.addEventListener('afterprint',close);
  return()=>{document.title=title;window.removeEventListener('afterprint',close)};
 },[]);
 return createPortal(<div ref={root} className="print-note">
 <header><button className="primary-button" type="button" onClick={()=>window.print()}>Yazdır / PDF kaydet</button>
 <span>Yazıcı olarak Microsoft Print to PDF seç.</span><button type="button" className="text-button" onClick={close}>Kapat</button></header>
 <article>{!!note.page?.cover&&<div className="page-cover" data-cover={note.page.cover}/>}
 <h1>{note.page?.icon} {note.title}</h1><NotePreview owner={owner} body={note.body} compact/></article>
 </div>,document.body);
}
