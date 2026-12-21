import {ui} from '../ui/language';
import {loginStore,WorkspaceConflictError} from '../identity/login';
import {syncPendingTasks} from '../tasks/sync';
import type {TaskOwner} from '../tasks/client';

export type SyncStatus={enabled:boolean;receiving:boolean;mergeConflicts:number;paused:boolean;pending:number;rejected:number;recovering:boolean};
export type Operation={entity:string;id:string;operationId:string;action:string;expectedRevision:number;payload:unknown};
export type SyncReport={more?:boolean;sent:number;rejected:number;received:number;conflicts:number};
export const syncEvent='metis-sync-status';
export async function native<T>(command:string,args:Record<string,unknown>):Promise<T>{
 return await window.__TAURI__!.core.invoke(command,args) as T;
}
export type SyncActivity={busy:boolean;message:string};
const activity=new Map<string,SyncActivity>();
export function getSyncActivity(owner:TaskOwner){return activity.get(owner.projectRef+':'+owner.userId);}
// Manual buttons and the background runner share a receipt, not two competing acknowledgements.
const deliveries=new Map<string,Promise<void>>();
export function deliverWorkspace(owner:TaskOwner,op:Operation,signal:AbortSignal):Promise<void>{
 const key=owner.projectRef+':'+owner.userId+':'+op.operationId;
 const current=deliveries.get(key);if(current)return current;
 const job=(async()=>{
  try{
   const revision=await loginStore.sendWorkspace(owner,op,signal);
   await native('outbound_ack',{owner,entity:op.entity,id:op.id,operation:op.operationId,revision});
  }catch(e){
   if(e instanceof WorkspaceConflictError)await native('outbound_reject',{owner,entity:op.entity,id:op.id,operation:op.operationId});
   throw e;
  }
 })().finally(()=>deliveries.delete(key));
 deliveries.set(key,job);return job;
}
const running=new Map<string,Promise<SyncReport>>();
const offsets=new Map<string,number>();
const merged=new Map<string,string>();
export function resetSweep(owner:TaskOwner){
 const key=owner.projectRef+':'+owner.userId;
 offsets.delete(key);merged.delete(key);
}
export function syncNow(owner:TaskOwner,signal:AbortSignal,automatic=false,receiveOnly=false):Promise<SyncReport>{
 const key=owner.projectRef+':'+owner.userId;
 const current=running.get(key);if(current)return current;
 activity.set(key,{busy:true,message:ui("Değişiklikler eşitleniyor…","Syncing changes…")});
 window.dispatchEvent(new Event(syncEvent));
 const job=perform(owner,signal,key,automatic,receiveOnly).then(result=>{
  activity.set(key,{busy:false,message:result.sent+ui(" işlem gönderildi; "," operations sent · ")+result.rejected+' yeni ret; '+result.received+ui(" alınan/birleşen kayıt; "," received or merged · ")+result.conflicts+ui(" çakışma. Son kontrol: "," conflicts. Last check ")+new Date().toLocaleTimeString('tr-TR')});return result;
 },error=>{activity.set(key,{busy:false,message:error instanceof Error?error.message:ui("Gönderim durdu. Ayarlar → Veri ve yedekler bölümünden bekleyen işlemleri kontrol et.","Upload stopped. Check pending actions under Settings → Data and backups.")});throw error;}).finally(()=>{running.delete(key);window.dispatchEvent(new Event(syncEvent));});
 running.set(key,job);return job;
}
async function perform(owner:TaskOwner,signal:AbortSignal,key:string,automatic:boolean,receiveOnly:boolean):Promise<SyncReport>{
 const active=async(kind?:'send'|'receive')=>{
  if(globalThis.navigator?.onLine===false)throw new Error(ui("Çevrimdışısın. Kayıtlar cihazında korunuyor.","Offline. Data is safe on this device."));
  if(signal.aborted)throw new Error(ui("Gönderim durduruldu; bekleyen işlemler korunuyor.","Upload stopped. Pending operations kept."));
  const state=await native<SyncStatus>('sync_status',{owner});
  if(state.paused)throw new Error(ui("Yedekten dönüş sonrası önce uzlaştırmayı tamamla.","Finish reconciliation after restoring."));
  if(automatic&&((kind==='send'&&!state.enabled)||(kind==='receive'&&!state.receiving)||(!state.enabled&&!state.receiving)))throw new Error(ui("Otomatik gönderim kapatıldı.","Automatic upload disabled."));
  return state;
 };
 const initial=await active();
 let sent=0,rejected=0,received=0,conflicts=0,attempted=0;
 const pull=async()=>{
  await active('receive');
  const frontier=await downloadCloud(owner,signal,undefined,automatic?8:Infinity);
  if(frontier.more)return true;
  // Only a fully applied, conflict-free frontier can be skipped on the next poll.
  if(automatic&&frontier.cursor&&merged.get(key)===frontier.cursor)return false;
  merged.delete(key);
  let deferred=0;
  const before=received;
  let offset=0;conflicts=0;
  do{
   await active('receive');
   const r=await native<{applied:number;conflicts:number;deferred:number;nextOffset:number}>('merge_run',{owner,offset});
   deferred+=r.deferred??0;received+=r.applied;conflicts+=r.conflicts;offset=r.nextOffset;
  }while(offset!==0);
  if(!conflicts&&!deferred&&automatic&&!signal.aborted)merged.set(key,frontier.cursor);
  if(received>before)window.dispatchEvent(new Event('metis-workspace-updated'));
  return false;
 };
 if((initial.receiving||receiveOnly)&&await pull())return {sent,rejected,received,conflicts,more:true};
 if(receiveOnly||(automatic&&!initial.enabled))return {sent,rejected,received,conflicts};
 const deliver=async()=>{
  const pending=await native<Operation[]>('sync_pending',{owner});
  for(const op of pending){
   if(attempted>=100)break;
   await active('send');
   attempted++;
   try{
    await deliverWorkspace(owner,op,signal);sent++;
   }catch(e){
    if(!(e instanceof WorkspaceConflictError))throw e;
    rejected++;
   }
  }
 };
 // Finish frozen planning before the task lifecycle can acquire the same revision.
 await deliver();await active('send');
 if(attempted<100){const tasks=await syncPendingTasks(owner,signal,100-attempted);sent+=tasks.sent;attempted+=tasks.attempted??tasks.sent;}
 // Scan a bounded number of pages; the next run continues rather than starving later pages.
 for(let page=0;page<10&&attempted<100;page++){
  await active('send');
  const scan=await native<{nextOffset:number;queued:number}>('sync_scan',{owner,offset:offsets.get(key)??0});
  offsets.set(key,scan.nextOffset);
  // A manual pass or an acknowledged operation can unblock other deliveries.
  if(automatic&&!attempted&&scan.queued===0){if(!scan.nextOffset)break;continue}
  await deliver();
  if(attempted<100){await active('send');const tasks=await syncPendingTasks(owner,signal,100-attempted);sent+=tasks.sent;attempted+=tasks.attempted??tasks.sent;}
  if(!scan.nextOffset&&!scan.queued)break;
 }
 const catchingUp=initial.receiving&&(sent||rejected)&&await pull();
 const more=catchingUp||attempted>=100||offsets.get(key);
 return {sent,rejected,received,conflicts,...(more?{more:true}:{})};
}
export async function downloadCloud(owner:TaskOwner,signal:AbortSignal,onProgress?:(count:number)=>void,maxPages=Infinity){
 let current=await native<{cursor:string}>('inbox_status',{owner});let count=0;
 for(let pages=1;;pages++){
  if(signal.aborted)throw new Error(ui("İndirme durduruldu. Alınan sayfalar korunuyor.","Download stopped. Received pages kept."));
  const page=await loginStore.readChanges(owner,current.cursor,signal);
  if(signal.aborted)throw new Error(ui("İndirme durduruldu.","Download stopped."));
  const previous=current.cursor;
  current=await native<{cursor:string}>('inbox_stage',{owner,expected:current.cursor,page});
  const summary=page as {items:unknown[];hasMore:boolean};count+=summary.items.length;onProgress?.(count);
  if(summary.hasMore&&current.cursor===previous)throw new Error(ui("Eşitleme ilerlemedi. Son kontrol noktası korunuyor.","Sync stalled. Last checkpoint kept."));
  if(!summary.hasMore||pages>=maxPages)return {more:summary.hasMore,cursor:current.cursor};
 }
}
