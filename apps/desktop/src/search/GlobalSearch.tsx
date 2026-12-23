import {ui} from '../ui/language';
import {useEffect,useRef,useState} from 'react';
import {SlidersHorizontal,Search,X,CornerDownLeft,Plus,ArrowUpRight} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {captureTypes,type CaptureKind} from '../dashboard/preferences';

import {types,routes,routeOf,preferences} from './library';
import {SearchTools} from './SearchTools';
const kinds:Record<string,string>={all:ui("Tümü","All"),commands:ui("Komutlar","Commands"),...types};
type Result={id:string;title:string;text:string;kind:string;route:string;date:string};
type Command={title:string;hint:string;run:()=>void;icon:'add'|'route'|'record'};
type Props={expanded:boolean;expand:()=>void;owner:TaskOwner|null;onClose:()=>void;navigate:(route:string)=>void;quick:(k:CaptureKind)=>void;modules:{name:string;label:string}[]};
const fold=(v:string)=>v.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i').trim();
export function GlobalSearch({expanded,expand,owner,onClose,navigate,quick,modules}:Props){
 const [dates,setDates]=useState({from:'',to:''});
 const [focused,setFocused]=useState(false);
 const field=useRef<HTMLInputElement>(null);
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null);
 const [query,setQuery]=useState(''),[kind,setKind]=useState('all'),[offset,setOffset]=useState(0);
 const [items,setItems]=useState<Result[]>([]),[total,setTotal]=useState(0),[more,setMore]=useState(false);
 const [loading,setLoading]=useState(false),[error,setError]=useState(false),[refresh,setRefresh]=useState(0),[index,setIndex]=useState(0);
 useEffect(()=>{
   if(!expanded){setDates({from:'',to:''});setKind('all');setOffset(0);setIndex(0);return}
   setFocused(false);
   const previous=document.activeElement as HTMLElement|null;
   dialog.current?.showModal();input.current?.focus();
   return()=>{if(previous?.isConnected)previous.focus()};
 },[expanded]);
 const commandOnly=expanded&&(query.trimStart().startsWith('>')||kind==='commands');
 const range=expanded&&!commandOnly&&!!(dates.from||dates.to);
 const browse=range||expanded&&kind!=='all'&&!commandOnly;
 const searching=expanded||focused;
 const needle=fold(commandOnly?query.trimStart().replace(/^>/,''):query);
 useEffect(()=>{
   let active=true;
   setError(false);setItems([]);setTotal(0);setMore(false);setIndex(0);
   if(!searching||!owner||(!needle&&!browse)||commandOnly||(range&&!!dates.to&&dates.from>dates.to)){setLoading(false);return}
   setLoading(true);
   const timer=setTimeout(()=>void window.__TAURI__!.core.invoke('workspace_search',{owner,query:query.trim(),kind,offset,filters:{...(range?dates:{}),labels:needle?preferences(owner).tags:undefined}}).then(raw=>{
     if(!active)return;
     const page=raw as {items:Result[];total:number;hasMore:boolean};
     if(!page||!Array.isArray(page.items)||page.items.length>50||!Number.isSafeInteger(page.total)||page.total<0||typeof page.hasMore!=='boolean'||page.items.some(i=>!i||!Object.hasOwn(routes,i.kind)||i.route!==routes[i.kind]||!/^[a-f0-9]{32}$/.test(i.id)||typeof i.title!=='string'||typeof i.text!=='string'||typeof i.date!=='string'))throw new Error();
     setItems(page.items);setTotal(page.total);setMore(page.hasMore);
   }).catch(()=>{if(active)setError(true)}).finally(()=>{if(active)setLoading(false)}),180);
   return()=>{active=false;clearTimeout(timer)};
 },[owner?.projectRef,owner?.userId,query,kind,offset,refresh,searching,dates,expanded,commandOnly]);
 const commands:Command[]=[
   ...(Object.keys(captureTypes) as CaptureKind[]).map(k=>({title:k==='inbox'?ui("Gelen kutusunu aç","Open inbox"):captureTypes[k]+' ekle',hint:ui("Hızlı ekle","Quick add"),run:()=>quick(k),icon:'add' as const})),
   ...[...modules,
     {name:'Settings:account',label:ui("Hesap ve bağlantı","Account and connection")},
     {name:'Settings:help',label:ui("Yardım ve geri bildirim","Help & feedback")},
     {name:'Settings:updates',label:ui("Güncellemeler","Updates")},
     {name:'Settings:appearance',label:ui("Görünüm, tema ve içerik boyutu","Appearance, theme and content size")},
     {name:'Settings:menu',label:ui("Sol menüyü düzenle","Customize sidebar")},
     {name:'Settings:overview',label:ui("Genel bakış bölümleri","Overview sections")},
     {name:'Settings:notifications',label:ui("Bildirim ayarları ve sessiz saatler","Notifications and quiet hours")},
     {name:'Settings:assistant',label:ui("Asistan ayarları ve model","Assistant settings and model")},
     {name:'Settings:data',label:ui("Veri ve yedekler, dışa aktarma","Data, backups and export")},
     {name:'Tasks:overdue',label:ui("Geciken görevler","Overdue tasks")},{name:'Tasks:week',label:ui("Yaklaşan görevler","Upcoming tasks")}].map(m=>({title:m.label,hint:ui("Sayfaya git","Go to page"),run:()=>navigate(m.name),icon:'route' as const})),
 ];
 const matches=!range&&(kind==='all'||commandOnly)&&offset===0?commands.filter(c=>{
   const text=fold(c.title+' '+c.hint);
   return needle.split(/\s+/).every(word=>text.includes(word));
 }):[];
 const records:Command[]=items.map(i=>({
   title:i.title,hint:[kinds[i.kind],i.date.slice(0,10),i.text].filter(Boolean).join(' · '),icon:'record' as const,
   run:()=>navigate(routeOf(i)),
 }));
 function chooseKind(k:string){setKind(k);setOffset(0);setIndex(0);setItems([]);input.current?.focus()}
 const results=[...matches,...records];
 const pages=matches.filter(c=>c.icon==='route');
 const suggestions=[...records.slice(0,5),...pages.slice(0,3)];
 const shown=focused&&!expanded&&!!needle;
 function openResult(item:Command){
   setFocused(false);setQuery('');field.current?.blur();item.run();
 }
 function changeQuery(value:string){
   setQuery(value);setOffset(0);setIndex(0);setItems([]);
 }
 return <div className="header-search" onBlur={event=>{
   if(!event.currentTarget.contains(event.relatedTarget)){setFocused(false);setIndex(0)}
 }}>
   <div className="search-field">
     <Search size={16} aria-hidden="true"/>
     <input ref={field} type="search" role="combobox" aria-label={ui("Metis’te ara","Search Metis")} autoComplete="off"
       aria-autocomplete="list" aria-expanded={shown} aria-controls={shown?'instant-results':undefined}
       aria-activedescendant={shown&&suggestions[index]?'instant-'+index:undefined}
       placeholder={ui("Metis’te ara","Search Metis")} maxLength={100} value={query}
       onFocus={()=>setFocused(true)} onClick={()=>setFocused(true)}
       onChange={e=>{changeQuery(e.target.value);setFocused(true)}}
       onKeyDown={e=>{
         if(e.nativeEvent.isComposing)return;
         if(e.key==='Escape'){e.preventDefault();changeQuery('');setFocused(false);field.current?.blur();return}
         if(!shown)return;
         if(e.key==='Enter'&&suggestions[index]){e.preventDefault();openResult(suggestions[index]);return}
         if((e.key==='ArrowDown'||e.key==='ArrowUp')&&suggestions.length){
           e.preventDefault();
           const next=(index+(e.key==='ArrowDown'?1:-1)+suggestions.length)%suggestions.length;
           setIndex(next);document.getElementById('instant-'+next)?.scrollIntoView({block:'nearest'});
         }
       }}/>
     <button className="advanced-trigger" title={ui("Ayrıntılı arama (Ctrl + K)","Advanced search (Ctrl + K)")} aria-label={ui("Ayrıntılı arama","Advanced search")}
       aria-haspopup="dialog" onClick={expand}><SlidersHorizontal size={16}/></button>
   </div>
   {shown&&<div className="instant-search" onMouseDown={e=>e.preventDefault()}>
     <div id="instant-results" role="listbox" aria-label={ui("Arama sonuçları","Search results")}>
       {suggestions.map((item,i)=><button type="button" role="option" aria-selected={i===index} key={i}
         tabIndex={-1} id={'instant-'+i} onMouseMove={()=>setIndex(i)} onClick={()=>openResult(item)}>
         {item.icon==='route'?<ArrowUpRight size={16}/>:<Search size={15}/>}
         <span><strong>{item.title}</strong><small>{item.hint}</small></span>
       </button>)}
     </div>
     {loading?<p role="status">{ui("Aranıyor…","Searching…")}</p>:error?<p role="alert">{ui("Kayıtlar aranamadı.","Could not search records.")}</p>:
       !suggestions.length?<p role="status">{ui("Sonuç bulunamadı.","No results.")}</p>:null}
     {total>5&&<button className="text-button" onClick={expand}>{ui("Tüm kayıtları göster (","Show all results (")}{total})</button>}
   </div>}
   {expanded&&<dialog ref={dialog} className="global-search command-palette" aria-labelledby="global-search-title" onCancel={e=>{e.preventDefault();onClose()}}>
   <div className="section-heading"><h2 id="global-search-title"><Search size={18}/> {ui("Ara ve komut çalıştır","Search and run commands")}</h2><button className="icon-button" aria-label={ui("Aramayı kapat","Close search")} onClick={onClose}><X size={18}/></button></div>
   <label className="workspace-search"><span className="sr-only">{ui("Arama metni","Search term")}</span>
    <input ref={input} type="search" maxLength={100} value={query} placeholder={ui("Kayıt, sayfa veya komut ara…","Search records, pages or commands…")} aria-controls="palette-results" aria-describedby="palette-help"
     onChange={e=>changeQuery(e.target.value)}
     onKeyDown={e=>{
       if(e.nativeEvent.isComposing)return;
       if(e.key==='Escape'){e.preventDefault();onClose();return}
       if(e.key==='Enter'){e.preventDefault();if(results[index])openResult(results[index]);return}
       if((e.key==='ArrowDown'||e.key==='ArrowUp')&&results.length){
         e.preventDefault();const next=(index+(e.key==='ArrowDown'?1:-1)+results.length)%results.length;
         setIndex(next);document.getElementById('palette-'+next)?.scrollIntoView({block:'nearest'});
       }
     }}/>
   </label>
   <div className="search-kinds" role="group" aria-label={ui("Arama türü","Search type")}>{Object.entries(kinds).map(([key,label])=><button key={key} aria-pressed={kind===key} onClick={()=>chooseKind(key)}>{label}</button>)}</div>
   <div className="lib-line lib-entry"><button className="text-button" onClick={()=>navigate("Library")}>{ui("Kayıtları düzenle ↗","Organize records ↗")}</button><small>Ctrl + Shift + K</small></div>
   {owner&&!commandOnly&&<SearchTools owner={owner} value={{query,kind,...dates}} change={c=>{setDates({from:c.from,to:c.to});chooseKind(c.kind);changeQuery(c.query)}}/>}
   <p id="palette-help"><kbd>↑ ↓</kbd> {ui("Seç ·","Select ·")} <kbd>Enter</kbd> {ui("Aç ·","Open ·")} <kbd>&gt;</kbd> {ui("Yalnızca komutlar ·","Commands only ·")} <kbd>Esc</kbd> {ui("Kapat","Close")}</p>
   {!owner&&<p>{ui("Yerel kayıtlarda arama için Windows uygulamasında oturum aç.","Sign in to the Windows app to search local records.")}</p>}
   {loading?<p role="status">{ui("Aranıyor…","Searching…")}</p>:error?<p role="alert">{ui("Arama tamamlanamadı.","Search failed.")} <button className="text-button" onClick={()=>setRefresh(n=>n+1)}>{ui("Yeniden dene","Retry")}</button></p>:
     <small role="status">{!needle&&!commandOnly&&!browse?ui("Kayıt aramak için yazmaya başla.","Start typing to search records."):matches.length+' komut · '+total+ui(" kayıt"," items")}</small>}
   <ul id="palette-results" className="search-results">{results.map((item,i)=><li key={i}>
     <button id={'palette-'+i} className={i===index?'highlighted':''} onClick={()=>openResult(item)} onFocus={()=>setIndex(i)}>
       {item.icon==='add'?<Plus size={16}/>:item.icon==='route'?<ArrowUpRight size={16}/>:<Search size={15}/>}
       <div><strong>{item.title}</strong><small>{item.hint}</small></div>{i===index&&<CornerDownLeft size={14}/>}
     </button>
   </li>)}</ul>
   {!loading&&!error&&(needle||browse)&&!results.length&&<p>{ui("Sonuç bulunamadı. Farklı bir kelime veya tür dene.","No results. Try a different keyword or type.")}</p>}
   <div className="search-pagination">{offset>0&&<button className="secondary-button" onClick={()=>setOffset(n=>Math.max(0,n-50))}>{ui("Önceki 50","Previous 50")}</button>}{more&&<button className="secondary-button" onClick={()=>setOffset(n=>n+50)}>{ui("Sonraki 50","Next 50")}</button>}</div>
 </dialog>}
 </div>;
}
