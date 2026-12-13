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
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{try{return await invokeLocal(command,{owner,...args}) as T}catch(e){throw new Error(e==='conflict'?'Kayıt değişmiş veya bağlı kayıt eşitlenmemiş. Kaydı yeniden aç; bağlı notu önce eşitle.':e==='notFound'?'Dosya, klasör veya gerekli içerik bu cihazda bulunamadı. Önce indir veya eşitle.':'Dosya işlemi tamamlanamadı. Dosya 20 MB sınırını, adı ve klasör bağlantısını kontrol et.')}}
const jobs=new Set<string>();
export async function transfer(owner:TaskOwner,id:string,direction:'up'|'down',signal:AbortSignal,progress:(n:number,total:number)=>void){
 const key=owner.projectRef+':'+owner.userId+':'+id;if(jobs.has(key))throw new Error('Bu dosyanın aktarımı zaten sürüyor.');jobs.add(key);
 try{
  const state=await loginStore.fileRequest(owner,'status',signal) as {configured:boolean;demo:boolean};if(!state.configured)throw new Error('R2 henüz yapılandırılmamış. Yerel dosyalar kullanılabilir; bulut kurulumu için dosya rehberini izle.');
  let r=await call<FileRecord>('files_get',owner,{kind:'file',id});const p=r.payload as FileInfo;
  const active=()=>{if(signal.aborted)throw new Error('Aktarım durduruldu. Tamamlanan parçalar korunuyor.');};
  if(direction==='up'){
   await call('files_verify',owner,{id});
   const seen=new Set<string>();
   async function send(record:FileRecord){active();if(seen.has(record.id)||seen.size>33)throw new Error('Klasör bağlantısı doğrulanamadı.');seen.add(record.id);const parent='parentId' in record.payload?record.payload.parentId:record.payload.folderId;if(parent)await send(await call<FileRecord>('files_get',owner,{kind:'folder',id:parent}));const op=await call<Operation>('outbound_prepare',owner,{entity:record.kind,id:record.id,expectedDigest:record.digest,month:'',category:''});await deliverWorkspace(owner,op,signal);}
   await send(r);
  }
  for(let n=0;n<p.chunks.length;n++){
   active();if((direction==='up'?r.uploaded:r.parts).includes(n)){progress(n+1,p.chunks.length);continue}
   if(direction==='up'){const text=await call<string>('files_chunk',owner,{id,part:n,content:null});const b=Uint8Array.from(text.match(/../g)??[],v=>parseInt(v,16));await loginStore.fileRequest(owner,`${id}/chunks/${n}`,signal,b);active();await call('files_ack',owner,{id,part:n});}
   else{const bytes=await loginStore.fileRequest(owner,`${id}/chunks/${n}`,signal) as Uint8Array;active();const text=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');await call('files_chunk',owner,{id,part:n,content:text});}
   progress(n+1,p.chunks.length);
  }
  active();await call('files_verify',owner,{id});return state.demo?'Yerel demo aktarımı tamamlandı. R2 kullanılmadı.':direction==='up'?'Buluta yükleme tamamlandı.':'İndirme ve dosya doğrulaması tamamlandı.';
 }finally{jobs.delete(key)}
}
