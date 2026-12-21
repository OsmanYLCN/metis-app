import {dateLocale,ui} from '../ui/language';
import {useEffect,useState,useRef,type Dispatch,type SetStateAction} from 'react';
import {desktopSessionReady} from '../desktop/session';
import type {TaskOwner} from '../tasks/client';
import {clock,toTime} from './calendarModel';
import type {CalendarEvent} from './client';

type Provider='google'|'outlook';
type Remote={id:string;start:string;end:string;all:boolean;title:string|null};
type Result={events:Remote[];write:boolean};
const errors:Record<string,string>={
  auth:ui("Oturum yenilenemedi. Hesabı yeniden bağla.","Session refresh failed. Reconnect your account."),
  denied:ui("Takvim izni verilmedi. Hesap izinlerini kontrol edip yeniden bağla.","Calendar access denied. Check permissions and reconnect."),
  config:ui("Google için masaüstü istemci dosyasını, Outlook için uygulama kimliğini kontrol et.","Check your Google desktop client file or Outlook application ID."),
  cancel:ui("Dosya seçimi iptal edildi.","File selection cancelled."),timeout:ui("Giriş süresi doldu. Tekrar bağlan.","Sign-in timed out. Reconnect."),
  callback:ui("Tarayıcı veya yerel dönüş adresi açılamadı.","Could not open the browser or local callback."),
  limit:ui("İstek veya etkinlik sınırına ulaşıldı. Daha dar bir tarih aralığında tekrar dene.","Request or event limit reached. Try a shorter period."),
  busy:ui("Bir bağlantı işlemi sürüyor. Biraz sonra tekrar dene.","Already connecting. Try again shortly."),
  duplicate:ui("Bu etkinliğin bir kopyası zaten var.","This event already has a copy."),date:'Tarih, saat veya saat dilimini kontrol et.',
  storage:ui("Windows üzerinde bağlantı bilgileri okunamadı veya kaydedilemedi.","Could not read or save connection details on Windows."),
  owner:ui("Metis oturumunu yenile.","Refresh your Metis session."),connection:ui("Takvime ulaşılamadı. İnternet bağlantını kontrol et.","Cannot reach calendar. Check your connection.")
};
export function overlay(provider:Provider,events:Remote[],zone:string,from:string,to:string):CalendarEvent[]{
 const instant=(stamp:string)=>clock(zone,new Date(provider==='outlook'?stamp.replace(/Z?$/,'Z'):stamp));
 const rows:CalendarEvent[]=[];
 for(const e of events){
   const a=e.all?null:instant(e.start),b=e.all?null:instant(e.end);
   const first=a?.day??e.start.slice(0,10),last=b?.day??e.end.slice(0,10);
   const title=(provider==='google'?'Google':'Outlook')+' · '+(e.title?.trim()||ui("Meşgul","Busy"));
   for(let day=first<from?from:first;day<=to&&(day<last||day===last&&!!b?.minute);){
     const startTime=a?day===first?toTime(a.minute):'00:00':null;
     const endTime=b?day===last?toTime(b.minute):'23:59':null;
     rows.push({id:'remote-'+provider+'-'+e.id+'-'+day,title,details:'',eventDate:day,startTime,endTime,revision:1,createdAt:'',updatedAt:''});
     if(rows.length>8000)throw 'limit';
     const next=new Date(day+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+1);day=next.toISOString().slice(0,10);
   }
 }
 return rows;
}
type Props={provider:Provider;owner:TaskOwner;from:string;to:string;zone:string;local:CalendarEvent[];setRows:Dispatch<SetStateAction<CalendarEvent[]>>};
export function LinkedCalendar({provider,owner,from,to,zone,local,setRows}:Props){
 const google=provider==='google',name=google?ui("Google Takvim","Google Calendar"):'Outlook';
 const [linked,setLinked]=useState(false),[write,setWrite]=useState(false),[requested,setRequested]=useState(false);
 const [sent,setSent]=useState<string[]>([]);
 const [client,setClient]=useState(''),[selected,choose]=useState(''),[busy,setBusy]=useState(false),[stamp,setStamp]=useState('');
 const [error,setError]=useState(''),[actionError,setActionError]=useState(''),[notice,setNotice]=useState(''),[reload,setReload]=useState(0);
 const pending=useRef(false);
 async function call<T>(op:string,args:object={}):Promise<T>{
   await desktopSessionReady();
   if(!window.__TAURI__)throw 'owner';
   return window.__TAURI__.core.invoke('linked_calendar',{provider,owner,op,args}) as Promise<T>;
 }
 const explain=(e:unknown)=>errors[String(e)]??ui("Takvim işlemi tamamlanamadı. İzinleri kontrol edip yeniden dene.","Could not complete calendar action. Check permissions and retry.");
 useEffect(()=>{
   let live=true;
   call<boolean>('status').then(v=>{if(live)setLinked(!!v)}).catch(e=>{if(live)setError(explain(e))});
   return()=>{live=false};
 },[provider,owner.userId,owner.projectRef]);
 useEffect(()=>{
   if(!linked||busy)return;
   let live=true;
   async function sync(){
     if(!live)return;
     if(!navigator.onLine){setError(ui("Çevrimdışısın. Bağlantı geldiğinde takvim yenilenecek.","Offline. Calendar will refresh when you reconnect."));return}
     if(pending.current){timer=window.setTimeout(sync,1000);return}
     pending.current=true;
     try{
       const result=await call<Result>('sync',{from,to});
       if(!live)return;
       setRows(overlay(provider,result.events,zone,from,to));setWrite(result.write);
       setStamp(new Date().toLocaleTimeString(dateLocale));setError('');
     }catch(e){if(live)setError(explain(e));if(live&&(e==='auth'||e==='denied')){setRows([]);setStamp('');setWrite(false)}}finally{pending.current=false}
   }
   let timer=window.setTimeout(sync,350);
   const refresh=()=>{if(!pending.current)void sync()};
   const interval=window.setInterval(refresh,300000);
   window.addEventListener('online',refresh);
   return()=>{live=false;clearTimeout(timer);clearInterval(interval);window.removeEventListener('online',refresh)};
 },[linked,busy,from,to,zone,reload,provider,owner.userId,owner.projectRef]);
 useEffect(()=>{setRows([]);setStamp('')},[from,to,zone,setRows]);
 const options=local.filter(e=>!sent.includes(e.id)&&(!e.plan||e.plan.recurrence.frequency==='none')&&(!e.endDate||e.endDate===e.eventDate)&&(!e.startTime||!!e.endTime));
 const event=options.find(e=>e.id===selected);
 async function action(op:'connect'|'disconnect'|'publish'){
   if(busy)return;
   setBusy(true);setActionError('');setNotice('');
   try{
     if(op==='publish'&&event){
       const {title,eventDate,startTime,endTime,id}=event;
       await call(op,{confirmed:true,event:{title,eventDate,startTime,endTime,id,zone}});
       setSent(previous=>[...previous,id]);choose('');setNotice(ui("Etkinlik kopyası gönderildi. Sonraki düzenlemeler birbirinden bağımsızdır.","Event copy sent. Future changes are independent."));
     }else if(op!=='publish'){
       await call(op,{client:client.trim(),write:requested});
       setRows([]);setError('');setLinked(op==='connect');setSent([]);setWrite(false);setStamp('');choose('');
       setNotice(op==='connect'?ui("Hesap bağlandı.","Account connected."):ui("Bu cihazdaki bağlantı kaldırıldı.","Connection removed from this device."));
     }
   }catch(e){setActionError(explain(e))}finally{setBusy(false)}
 }
 return <details className="linked-calendar">
   <summary>{name} · {busy?ui("İşlem sürüyor…","In progress…"):linked?error?ui("Kontrol gerekli","Needs review"):stamp?ui("Son yenileme ","Last refresh ")+stamp:ui("Bağlı","Connected"):ui("Bağlan","Connect")}</summary>
   {actionError&&<p role="alert">{actionError}</p>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
   <fieldset disabled={busy}>
     <p>{ui("Birincil takvimdeki etkinlikler görünür dönem için alınır. Takvim açıkken beş dakikada bir yenilenir.","Loads primary calendar events for the visible period. Refreshes every five minutes while open.")}</p>
     {linked&&<div className="work-actions">
       <button className="text-button" onClick={()=>setReload(n=>n+1)}>{ui("Yenile","Refresh")}</button>
       <button className="text-button" onClick={()=>void action('disconnect')}>{ui("Bu cihazdan kaldır","Remove from this device")}</button>
     </div>}
     {linked&&write&&<div className="work-actions">
       <label>{ui("Tek seferlik etkinliği kopyala","Copy one-time event")}<select value={selected} onChange={e=>choose(e.target.value)}>
         <option value="">{ui("Etkinlik seç","Select event")}</option>{options.map(e=><option key={e.id} value={e.id}>{e.eventDate} · {e.title}</option>)}
       </select></label>
       {event&&<><span>{event.eventDate} · {event.startTime?event.startTime+'–'+event.endTime+' '+zone:ui("Tüm gün","All day")} {ui("· Yalnızca başlık ve zaman paylaşılır.","· Only title and time will be shared.")}</span>
       <button className="secondary-button" onClick={()=>void action('publish')}>{name} {ui("hesabına kopyala","copy to account")}</button></>}
     </div>}
     {(!linked||error)&&<>
       {google?<p>{ui("Google Cloud’dan indirdiğin masaüstü OAuth JSON dosyasını seç. Ardından tarayıcıda izin ver.","Choose your desktop OAuth JSON from Google Cloud and grant permission in the browser.")}</p>:
       <label>{ui("Microsoft uygulama kimliği","Microsoft application ID")}<input value={client} onChange={e=>setClient(e.target.value)} maxLength={36}/></label>}
       <label className="workspace-check"><input type="checkbox" checked={requested} onChange={e=>setRequested(e.target.checked)}/>{ui("Seçtiğim etkinlikleri bu hesaba kopyalamaya izin ver","Allow copying selected events to this account")}</label>
       <button className="secondary-button" onClick={()=>void action('connect')}>{google?ui("Dosya seç ve bağlan","Select file and connect"):ui("Tarayıcıda bağlan","Connect in browser")}</button>
     </>}
   </fieldset>
 </details>
}
