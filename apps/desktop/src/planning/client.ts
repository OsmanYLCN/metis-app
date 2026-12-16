import {invokeLocal} from '../storage/localCommit';
import type { TaskOwner } from '../tasks/client';
export type Recurrence={frequency:'none'|'daily'|'weekly'|'monthly'|'yearly';interval:number;weekdays:number[];until:string|null;count:number|null};
export type EventPlan={timeZone:string;recurrence:Recurrence;exceptions:{date:string;cancelled:boolean;movedDate:string;startTime:string|null;endTime:string|null}[];taskId:string|null;category:'event'|'block'|'reminder'};
export type GoalPlan={mode:'manual'|'tasks'|'project';taskIds:string[];projectId:string|null};
export const deviceZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
export const defaultPlan=():EventPlan=>({timeZone:deviceZone(),recurrence:{frequency:'none',interval:1,weekdays:[],until:null,count:null},exceptions:[],taskId:null,category:'event'});
export const manualPlan=():GoalPlan=>({mode:'manual',taskIds:[],projectId:null});
export const zones=()=>{try{return ['floating','UTC',...Intl.supportedValuesOf('timeZone')]}catch{return ['floating','UTC','Europe/Istanbul','Europe/London','America/New_York']}};
export async function planningCall<T>(command:string,owner:TaskOwner,args:Record<string,unknown>):Promise<T>{
 const invoke=window.__TAURI__ ? invokeLocal : undefined;if(!invoke)throw new Error('Windows uygulamasını aç.');
 try{return await invoke(command,{owner,...args}) as T}catch(e){throw new Error(e==='conflict'?'Kayıt değişmiş. Taslağını koruyup güncel kaydı yeniden aç.':e==='notFound'?'Bağlı kayıt bulunamadı. Seçimini kontrol et.':'Plan kaydedilemedi. Tarihleri ve bağlı kayıtları kontrol et.')}
}
export function describePlan(value:unknown):string{const p=value as EventPlan&GoalPlan;if(!p)return '—';if(p.mode)return p.mode==='manual'?'Elle ilerleme':p.mode==='tasks'?`Seçili görevler: ${p.taskIds.join(', ')}`:`Projenin görevleri: ${p.projectId}`;const names={none:'Tek sefer',daily:'Günlük',weekly:'Haftalık',monthly:'Aylık',yearly:'Yıllık'};return `${names[p.recurrence.frequency]} · ${p.timeZone} · ${p.exceptions.length} özel tarih · ${p.category==='block'?'Zaman bloğu':p.category==='reminder'?'Hatırlatma':'Etkinlik'}`;}
