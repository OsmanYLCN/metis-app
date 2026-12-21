import {ui} from '../ui/language';
import {invokeLocal} from '../storage/localCommit';
import type {TaskOwner} from '../tasks/client';
import {loginStore} from '../identity/login';
import {deliverWorkspace,type Operation} from '../storage/sync';
export type Folder={title:string;parentId:string|null;lifecycle:'active'|'trashed'};
export type FileInfo={title:string;folderId:string|null;noteId:string|null;bytes:number;sha256:string;chunks:string[];lifecycle:'active'|'trashed'};
export type FileRecord={category?:'folder'|'document'|'archive'|'sheet'|'image'|'media'|'other';kind:'file'|'folder';id:string;payload:FileInfo|Folder;digest:string;parts:number[];uploaded:number[]};
export type FilePage={totalBytes?:number;items:FileRecord[];folders:{id:string;payload:Folder}[];total:number;hasMore:boolean};
const byteFormat=new Intl.NumberFormat('tr-TR',{maximumFractionDigits:1});
export function size(n:number){
 const unit=n>=1073741824?3:n>=1048576?2:n>=1024?1:0;
 return byteFormat.format(n/1024**unit)+' '+['B','KB','MB','GB'][unit];
}
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{try{return await invokeLocal(command,{owner,...args}) as T}catch(e){throw new Error(e==='conflict'?ui("Kayıt değişmiş veya bağlı kayıt eşitlenmemiş. Kaydı yeniden aç; bağlı notu önce eşitle.","Record changed or linked record missing. Reopen and sync linked note first."):e==='notFound'?ui("Dosya, klasör veya gerekli içerik bu cihazda bulunamadı. Önce indir veya eşitle.","File, folder or content missing. Download or sync first."):ui("Dosya işlemi tamamlanamadı. Dosya 20 MB sınırını, adı ve klasör bağlantısını kontrol et.","Check the 20 MB limit, file name and folder link."))}}
export class StorageUnavailable extends Error {}
const jobs=new Set<string>();
export async function transfer(owner:TaskOwner,id:string,direction:'up'|'down',signal:AbortSignal,progress:(n:number,total:number)=>void,automaticDigest?:string){
 const key=owner.projectRef+':'+owner.userId+':'+id;if(jobs.has(key))throw new Error(ui("Bu dosyanın aktarımı zaten sürüyor.","Transfer already running."));jobs.add(key);
 try{
  const state=await loginStore.fileRequest(owner,'status',signal) as {configured:boolean;demo:boolean};if(!state.configured)throw new StorageUnavailable(ui("R2 henüz yapılandırılmamış. Yerel dosyalar kullanılabilir; bulut kurulumu için dosya rehberini izle.","R2 not configured. Local files available. See the file guide for cloud setup."));
  if(automaticDigest&&state.demo)throw new StorageUnavailable(ui("Otomatik aktarım için dosya depolaması gerekiyor.","Automatic transfer requires file storage."));
  const r=await call<FileRecord>('files_get',owner,{kind:'file',id});const p=r.payload as FileInfo;
  const active=()=>{if(signal.aborted||globalThis.navigator?.onLine===false)throw new Error(ui("Aktarım durduruldu. Tamamlanan parçalar korunuyor.","Transfer stopped. Completed parts kept."));};
  async function checkManifest(){
   active();
   if(!automaticDigest)return;
   const current=await call<FileRecord>('files_get',owner,{kind:'file',id});
   const status=await call<{paused:boolean}>('sync_status',owner);
   active();
   if(status.paused||current.digest!==automaticDigest||current.payload.lifecycle!=='active'||current.digest!==r.digest)
    throw new Error(ui("Dosya veya eşitleme durumu değişti.","File or sync status changed."));
  }
  await checkManifest();
  if(direction==='up'){
   await call('files_verify',owner,{id});
   const seen=new Set<string>();
   async function send(record:FileRecord){active();if(seen.has(record.id)||seen.size>33)throw new Error(ui("Klasör bağlantısı doğrulanamadı.","Cannot verify folder link."));seen.add(record.id);const parent='parentId' in record.payload?record.payload.parentId:record.payload.folderId;if(parent)await send(await call<FileRecord>('files_get',owner,{kind:'folder',id:parent}));const op=await call<Operation>('outbound_prepare',owner,{entity:record.kind,id:record.id,expectedDigest:record.digest,month:'',category:''});await deliverWorkspace(owner,op,signal);}
   if(!automaticDigest)await send(r);
  }
  for(let n=0;n<p.chunks.length;n++){
   active();if((direction==='up'?r.uploaded:r.parts).includes(n)){progress(n+1,p.chunks.length);continue}
   await checkManifest();
   if(direction==='up'){const text=await call<string>('files_chunk',owner,{id,part:n,content:null});const b=Uint8Array.from(text.match(/../g)??[],v=>parseInt(v,16));await loginStore.fileRequest(owner,`${id}/chunks/${n}`,signal,b);active();}
   else{const bytes=await loginStore.fileRequest(owner,`${id}/chunks/${n}`,signal) as Uint8Array;active();const text=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');await call('files_chunk',owner,{id,part:n,content:text});}
   // A verified download also proves this part exists in the private store.
   if(!state.demo)await call('files_ack',owner,{id,part:n});
   progress(n+1,p.chunks.length);
  }
  active();if(direction==='down')await call('files_verify',owner,{id});return state.demo?ui("Yerel demo aktarımı tamamlandı. R2 kullanılmadı.","Local demo transfer complete without R2."):direction==='up'?ui("Buluta yükleme tamamlandı.","Upload complete."):ui("İndirme ve dosya doğrulaması tamamlandı.","Download and verification complete.");
 }finally{jobs.delete(key)}
}
