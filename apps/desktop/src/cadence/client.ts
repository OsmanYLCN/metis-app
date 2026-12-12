import {invokeLocal} from '../storage/localCommit';
import type { TaskOwner } from '../tasks/client';
import type { Recurrence } from '../planning/client';
export type Practice={title:string;details:string;mode:'habit'|'routine'|'task';startDate:string;timeZone:string;recurrence:Recurrence;steps:{id:string;title:string}[];target:number;unit:string;goalId:string|null;projectId:string|null;paused:boolean};
export type Log={id:string;digest:string;payload:{title:string;ruleId:string;day:string;stepId:string;value:number;target:number}};
export type RecordItem={id:string;digest:string;payload:Practice;revision:number;logs:Log[];today:string;scheduled:boolean;streak:number;history:{day:string;scheduled:boolean;value:number;target:number;done:boolean}[];task:{id:string;title:string;completed:boolean}|null;generated:boolean};
export type Page={items:RecordItem[];total:number;hasMore:boolean;automatic:boolean};
export const localDay=()=>{const n=new Date();return [n.getFullYear(),String(n.getMonth()+1).padStart(2,'0'),String(n.getDate()).padStart(2,'0')].join('-')};
export const fresh=():Practice=>({title:'',details:'',mode:'habit',startDate:localDay(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',recurrence:{frequency:'daily',interval:1,weekdays:[],until:null,count:null},steps:[],target:1,unit:'kez',goalId:null,projectId:null,paused:false});
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{
 const invoke=window.__TAURI__ ? invokeLocal : undefined;if(!invoke)throw new Error('Windows uygulamasını aç.');
 try{return await invoke(command,{owner,...args}) as T}catch(e){throw new Error(e==='conflict'?'Kayıt değişmiş. Listeyi yenileyip tekrar dene.':e==='notFound'?'Bağlı kayıt bulunamadı. Seçimini kontrol et.':e==='recoveryRequired'?'Yedek geri yükleme işlemini Ayarlar → Veri ve yedekler ekranında tamamla.':'İşlem tamamlanamadı. Tarihi, programı ve alanları kontrol et.')}
}
export const list=(owner:TaskOwner,day:string,query='',mode='all',offset=0,goalId:string|null=null,scheduledOnly=false)=>call<Page>('cadence_list',owner,{day,query,mode,offset,goalId,scheduledOnly});
export const changed=()=>window.dispatchEvent(new Event('metis-cadence-changed'));

const runtimeMessages=new Map<string,string>();
const runtimeKey=(owner:TaskOwner)=>owner.projectRef+':'+owner.userId;
export const runtimeMessage=(owner:TaskOwner)=>runtimeMessages.get(runtimeKey(owner))??'';
export function reportRuntime(owner:TaskOwner,message:string){if(runtimeMessage(owner)===message)return;runtimeMessages.set(runtimeKey(owner),message);window.dispatchEvent(new Event('metis-cadence-runtime'));}
export const subscribeRuntime=(listener:()=>void)=>{window.addEventListener('metis-cadence-runtime',listener);return()=>window.removeEventListener('metis-cadence-runtime',listener)};
