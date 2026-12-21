import {ui} from '../ui/language';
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
   <div>{[ui("Pt","Mo"),ui("Sa","Tu"),ui("Ça","We"),ui("Pe","Th"),ui("Cu","Fr"),ui("Ct","Sa"),ui("Pa","Su")].map((v,n)=><small key={n}>{v}</small>)}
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
  }).catch(()=>{if(live)fail(ui("Kayıtlar okunamadı.","Could not load records."))});
  return()=>{live=false};
 },[owner.userId,owner.projectRef]);
 const linked=(r:Row)=>links.includes(pair(event,keyOf(r)));
 function toggle(row:Row){
  const k=pair(event,keyOf(row));
  try{setLinks(update(owner,p=>{p.links=p.links.includes(k)?p.links.filter(l=>l!==k):[...p.links,k]}).links)}
  catch{fail(ui("Bağlantı bu cihaza kaydedilemedi.","Could not save the link on this device."))}
 }
 return <details className="cal-links"><summary>{ui("Finans, alışkanlık ve hedefler ·","Finance, habits and goals ·")} {rows.filter(linked).length}</summary>
 <small>{ui("Bağlantılar bu cihazda hemen kaydedilir.","Links are saved on this device immediately.")}</small>
 {error&&<p role="alert">{error}</p>}
 {rows.filter(linked).map(r=><div key={keyOf(r)}><button type="button" onClick={()=>openRecord(r)}>{types[r.kind]} · {r.title}</button><button type="button" onClick={()=>toggle(r)}>{ui("Ayır","Disconnect")}</button></div>)}
 <input type="search" placeholder={ui("Bağlanacak kayıt ara","Search for a record to link")} value={query} onChange={e=>search(e.target.value)}/>
 {rows.filter(r=>!linked(r)&&(types[r.kind]+' '+r.title).toLocaleLowerCase('tr').includes(query.trim().toLocaleLowerCase('tr'))).slice(0,8).map(r=>
 <div key={keyOf(r)}>{types[r.kind]} · {r.title}<button type="button" onClick={()=>toggle(r)}>{ui("Bağla","Connect")}</button></div>)}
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
   preview(parsed.drafts);report(parsed.drafts.length+ui(" etkinlik hazır · "," events ready · ")+parsed.skipped+ui(" desteklenmeyen kayıt atlandı."," unsupported items skipped."));
  }catch{report(ui("Dosya okunamadı. En fazla 2 MB ve 500 etkinlik içeren bir ICS seç.","Could not read file. Choose an ICS up to 2 MB with at most 500 events."))}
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
   preview(failed);report(added+' eklendi · '+duplicates+ui(" dosya içi tekrar · "," duplicates in file · ")+failed.length+' mevcut veya kaydedilemedi.');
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
 <input maxLength={36} value={name} placeholder={ui("Yeni takvim","New calendar")} onChange={e=>setName(e.target.value)}/><button className="text-button" disabled={!name.trim()}>{ui("Ekle","Add")}</button></form>
 <button className="text-button" onClick={birthday}>{ui("+ Doğum günü","+ Birthday")}</button></div>
 <small>{ui("Takvim renkleri ve grupları bu cihaza özel. Türkiye için dinî bayramlar 2025–2028 arasında gösterilir.","Calendar colors and groups apply to this device. Turkish religious holidays cover 2025–2028.")}</small>
 <details><summary>{ui("ICS aktarımı · Google Takvim ve Outlook","ICS transfer · Google Calendar and Outlook")}</summary>
 <p>{ui("Görünen etkinlikler açıklamalarıyla ayrı tarihler olarak aktarılır. Tekrarlar dosyada bağımsız etkinlik olur. Hesaba bağlanılmaz.","Visible events and descriptions are exported as separate dates. Recurrences become independent events. No account connection is made.")}</p>
 <div className="cal-layers"><select aria-label={ui("Dosya uyumluluğu","File compatibility")} value={provider} disabled={busy} onChange={e=>{setProvider(+e.target.value);preview([]);report('')}}>{providers.map((p,i)=><option key={p.name} value={i}>{p.name}</option>)}</select>
 <button className="secondary-button" onClick={download} disabled={!events.length}>{ui("ICS indir (","Download ICS (")}{events.length})</button>
 <label>{ui("ICS seç","Choose ICS")}<input type="file" disabled={busy} accept=".ics,text/calendar" onChange={e=>{const f=e.target.files?.[0];if(f)void inspect(f);e.target.value=''}}/></label></div>
 <p role="status">{busy?ui("İşleniyor…","Processing…"):message}</p>
 {!!drafts.length&&<><div className="ics-preview">{drafts.map((d,i)=><div key={i}>{d.eventDate} {d.startTime} · {d.title} {d.plan?.recurrence.frequency!=='none'?'↻':''}</div>)}</div>
 <button className="primary-button" disabled={busy} onClick={commit}>{ui("Kişisel takvime ekle","Add to personal calendar")}</button>
 <button className="text-button" disabled={busy} onClick={()=>{preview([]);report('')}}>{ui("Vazgeç","Cancel")}</button></>}
 </details></div>
}
