import {useEffect,useState} from 'react';
import type {TaskOwner} from '../tasks/client';
import {keyOf,pair,preferences,types,update,type Row} from '../search/library';
import {openRecord} from '../work/client';
import {createEvent,type EventDraft,type CalendarEvent} from './client';
import {providers} from './ics';
import {type Settings} from './layers';
import {label,local,type Day} from './calendarModel';

export function Year({days,today,selected,choose}:{days:Day[];today:string;selected:string;choose:(date:string,month:boolean)=>void}){
 return <div className="year-grid">{Array.from({length:12},(_,i)=>{
  const group=days.filter(d=>Number(d.date.slice(5,7))===i+1);
  const first=group[0].date;
  return <section key={first}><button className="year-title" onClick={()=>choose(first,true)}>{label(first,{month:'long'})}</button>
   <div>{['Pt','Sa','Ça','Pe','Cu','Ct','Pa'].map((v,n)=><small key={n}>{v}</small>)}
   {group.map(({date,events,tasks},n)=>{
    const count=events.length+tasks.length;
    return <button key={date} style={n===0?{gridColumnStart:(local(date).getDay()+6)%7+1}:undefined}
     title={date+' · '+count+' plan'} aria-current={today===date?'date':undefined} aria-pressed={selected===date}
     data-level={Math.min(3,count)} onClick={()=>choose(date,false)}>{n+1}</button>
   })}</div></section>
 })}</div>
}

export function RecordLinks({owner,id}:{owner:TaskOwner;id:string}){
 const [rows,setRows]=useState<Row[]>([]),[query,search]=useState(''),[error,fail]=useState('');
 const [links,setLinks]=useState(()=>preferences(owner).links);
 const event='event:'+id;
 useEffect(()=>{
  let live=true;
  window.__TAURI__!.core.invoke('workspace_search',{owner,kind:'all',query:'',offset:0,filters:{library:true}}).then(value=>{
   if(live)setRows((value as {items:Row[]}).items.filter(r=>r.lifecycle==='active'&&['finance','practice','goal'].includes(r.kind)));
  }).catch(()=>{if(live)fail('Kayıtlar okunamadı.')});
  return()=>{live=false};
 },[owner.userId,owner.projectRef]);
 const linked=(r:Row)=>links.includes(pair(event,keyOf(r)));
 function toggle(row:Row){
  const k=pair(event,keyOf(row));
  try{setLinks(update(owner,p=>{p.links=p.links.includes(k)?p.links.filter(l=>l!==k):[...p.links,k]}).links)}
  catch{fail('Bağlantı bu cihaza kaydedilemedi.')}
 }
 return <details className="cal-links"><summary>Finans, alışkanlık ve hedefler · {rows.filter(linked).length}</summary>
 <small>Bağlantılar bu cihazda hemen kaydedilir.</small>
 {error&&<p role="alert">{error}</p>}
 {rows.filter(linked).map(r=><div key={keyOf(r)}><button type="button" onClick={()=>openRecord(r)}>{types[r.kind]} · {r.title}</button><button type="button" onClick={()=>toggle(r)}>Ayır</button></div>)}
 <input type="search" placeholder="Bağlanacak kayıt ara" value={query} onChange={e=>search(e.target.value)}/>
 {rows.filter(r=>!linked(r)&&(types[r.kind]+' '+r.title).toLocaleLowerCase('tr').includes(query.trim().toLocaleLowerCase('tr'))).slice(0,8).map(r=>
 <div key={keyOf(r)}>{types[r.kind]} · {r.title}<button type="button" onClick={()=>toggle(r)}>Bağla</button></div>)}
 </details>
}

type Props={settings:Settings;change:(s:Settings)=>void;owner:TaskOwner;events:CalendarEvent[];zone:string;reload:()=>void;birthday:()=>void};
export function CalendarTools({settings,change,owner,events,zone,reload,birthday}:Props){
 const [name,setName]=useState(''),[provider,setProvider]=useState(0),[message,report]=useState('');
 const [drafts,preview]=useState<EventDraft[]>([]),[busy,setBusy]=useState(false);
 const source=providers[provider];
 function download(){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([source.export(events,zone)],{type:source.format+';charset=utf-8'}));
  link.download='Metis.ics';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 }
 async function inspect(file:File){
  preview([]);setBusy(true);
  try{
   if(file.size>2_000_000)throw Error();
   const parsed=source.import(await file.text());
   preview(parsed.drafts);report(parsed.drafts.length+' etkinlik hazır · '+parsed.skipped+' desteklenmeyen kayıt atlandı.');
  }catch{report('Dosya okunamadı. En fazla 2 MB ve 500 etkinlik içeren bir ICS seç.')}
  finally{setBusy(false)}
 }
 async function commit(){
  setBusy(true);
  const failed:EventDraft[]=[];
  let added=0,duplicates=0;
  const seen=new Set<string>();
  try{
   for(const d of drafts){
    const signature=JSON.stringify([d.title,d.eventDate,d.startTime,d.endTime,d.details,d.plan]);
    if(seen.has(signature)){duplicates++;continue}
    seen.add(signature);
    try{
     const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([owner.projectRef,owner.userId,signature])));
     const id=Array.from(new Uint8Array(hash).slice(0,16),n=>n.toString(16).padStart(2,'0')).join('');
     await createEvent(owner,id,d);added++;
    }catch{failed.push(d)}
   }
  }finally{
   preview(failed);report(added+' eklendi · '+duplicates+' dosya içi tekrar · '+failed.length+' mevcut veya kaydedilemedi.');
   setBusy(false);reload();
  }
 }
 return <div className="calendar-tools" data-workspace-dirty={busy||drafts.length>0}>
 <div className="cal-layers">{settings.layers.map(layer=>{
  function patch(values:Partial<typeof layer>){change({...settings,layers:settings.layers.map(l=>l.id===layer.id?{...l,...values}:l)})}
  return <div key={layer.id}><input type="color" aria-label={layer.name+' rengi'} value={layer.color} onChange={e=>patch({color:e.target.value})}/>
   <label><input type="checkbox" checked={!layer.hidden} onChange={()=>patch({hidden:!layer.hidden})}/>{layer.name}</label></div>
 })}
 <form onSubmit={e=>{e.preventDefault();if(!name.trim())return;change({...settings,layers:[...settings.layers,{id:crypto.randomUUID(),name:name.trim(),color:'#48ae9a',hidden:false}]});setName('')}}>
 <input maxLength={36} value={name} placeholder="Yeni takvim" onChange={e=>setName(e.target.value)}/><button className="text-button" disabled={!name.trim()}>Ekle</button></form>
 <button className="text-button" onClick={birthday}>+ Doğum günü</button></div>
 <small>Takvim renkleri ve grupları bu cihaza özel. Türkiye için dinî bayramlar 2025–2028 arasında gösterilir.</small>
 <details><summary>ICS aktarımı · Google Takvim ve Outlook</summary>
 <p>Görünen etkinlikler açıklamalarıyla ayrı tarihler olarak aktarılır. Tekrarlar dosyada bağımsız etkinlik olur. Hesaba bağlanılmaz.</p>
 <div className="cal-layers"><select aria-label="Dosya uyumluluğu" value={provider} disabled={busy} onChange={e=>{setProvider(+e.target.value);preview([]);report('')}}>{providers.map((p,i)=><option key={p.name} value={i}>{p.name}</option>)}</select>
 <button className="secondary-button" onClick={download} disabled={!events.length}>ICS indir ({events.length})</button>
 <label>ICS seç<input type="file" disabled={busy} accept=".ics,text/calendar" onChange={e=>{const f=e.target.files?.[0];if(f)void inspect(f);e.target.value=''}}/></label></div>
 <p role="status">{busy?'İşleniyor…':message}</p>
 {!!drafts.length&&<><div className="ics-preview">{drafts.map((d,i)=><div key={i}>{d.eventDate} {d.startTime} · {d.title} {d.plan?.recurrence.frequency!=='none'?'↻':''}</div>)}</div>
 <button className="primary-button" disabled={busy} onClick={commit}>Kişisel takvime ekle</button>
 <button className="text-button" disabled={busy} onClick={()=>{preview([]);report('')}}>Vazgeç</button></>}
 </details></div>
}
