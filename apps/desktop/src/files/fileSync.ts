import {ui} from '../ui/language';
import {API_URL} from '../api/health';
import type {TaskOwner} from '../tasks/client';
import {native,type SyncStatus} from '../storage/sync';
import {transfer,StorageUnavailable} from './client';

export type FilePreferences={up:boolean;down:boolean};
type Candidate={id:string;direction:'up'|'down';digest:string};
type Page={items:Candidate[];next:string};
const key=(owner:TaskOwner)=>['metis.files.auto',API_URL,owner.projectRef,owner.userId].join(':');
const messages=new Map<string,string>();
export const fileActivity='metis-file-activity';
export const fileStatus=(owner:TaskOwner)=>messages.get(key(owner))??'';

export function preferences(owner:TaskOwner):FilePreferences{
 try{
  const value=JSON.parse(localStorage.getItem(key(owner))??'null');
  return {up:value?.up===true,down:value?.down===true};
 }catch{return {up:false,down:false}}
}
export function savePreferences(owner:TaskOwner,value:FilePreferences){
 localStorage.setItem(key(owner),JSON.stringify(value));
 window.dispatchEvent(new Event('metis-sync-settings'));
}

// Run separately from the record queue. An unavailable object must not block a note or a task.
export function startFileSync(owner:TaskOwner){
 const scope=key(owner);
 let after='',errors=0,round=0,nextRetry=0;
 let controller:AbortController|undefined,timer:ReturnType<typeof setTimeout>|undefined;
 function report(text:string){
  messages.set(scope,text);
  window.dispatchEvent(new Event(fileActivity));
 }
 function stop(){
  clearTimeout(timer);timer=undefined;
  controller?.abort();controller=undefined;
  after='';errors=0;nextRetry=0;round=0;
  report('');
 }
 function wake(){
  if(controller||timer||navigator.onLine===false||Date.now()<nextRetry)return;
  const options=preferences(owner);
  if(!options.up&&!options.down)return;
  controller=new AbortController();
  void run(options,controller.signal);
 }
 async function run(options:FilePreferences,signal:AbortSignal){
  let more=false,unavailable=false;
  try{
   const status=await native<SyncStatus>('sync_status',{owner});
   if(signal.aborted||status.paused)return;
   const page=await native<Page>('files_queue',{owner,after});
   if(signal.aborted)return;
   const file=page.items.find(item=>options[item.direction]);
   if(file){
    // Move past failures for this pass. A missing part on another device can arrive later.
    const index=page.items.indexOf(file);
    after=index+1<page.items.length?file.id:page.next;
    const label=file.direction==='up'?ui("Yükleniyor","Uploading"):ui("İndiriliyor","Downloading");
    report(label+'…');
    await transfer(owner,file.id,file.direction,signal,(n,total)=>{
     if(!signal.aborted)report(label+' · '+n+' / '+total+ui(" parça"," parts"));
    },file.digest);
    if(signal.aborted)return;
    window.dispatchEvent(new Event('metis-workspace-updated'));
   }else after=page.next;
   more=!!after;
  }catch(error){
   if(signal.aborted)return;
   unavailable=error instanceof StorageUnavailable;
   if(unavailable)after='';
   errors++;
   more=!!after;
  }finally{
   if(!signal.aborted){
    controller=undefined;
    if(more){
     timer=setTimeout(()=>{timer=undefined;wake()},errors?5000:500);
    }else{
     if(errors){
      round=Math.min(4,round+1);
      nextRetry=Date.now()+Math.min(180000,15000*2**round);
      report(unavailable?ui("Bulut dosya deposu henüz etkin değil. Dosyaların cihazında kalır.","Cloud storage disabled. Files stay on this device."):ui("Bazı dosyalar bekliyor. Aktarım otomatik olarak yeniden denenecek. Ayrıntılar için Dosyalar bölümünü aç.","Some files pending. Automatic retry scheduled. See Files for details."));
     }else{
      round=0;nextRetry=0;report(ui("Otomatik aktarım için bekleyen dosya yok.","No files waiting for automatic transfer."));
     }
     errors=0;
    }
   }
  }
 }
 return {wake,stop,dispose:()=>{stop();messages.delete(scope)}};
}
