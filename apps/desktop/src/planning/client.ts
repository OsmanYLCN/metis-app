import {language,ui} from '../ui/language';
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
 const invoke=window.__TAURI__ ? invokeLocal : undefined;if(!invoke)throw new Error(ui("Windows uygulamasını aç.","Open the Windows app."));
 try{return await invoke(command,{owner,...args}) as T}catch(e){throw new Error(e==='conflict'?ui("Kayıt değişmiş. Taslağını koruyup güncel kaydı yeniden aç.","Item changed. Keep your draft and reopen the latest version."):e==='notFound'?ui("Bağlı kayıt bulunamadı. Seçimini kontrol et.","Linked item missing. Check selection."):ui("Plan kaydedilemedi. Tarihleri ve bağlı kayıtları kontrol et.","Could not save plan. Check dates and links."))}
}
export function describePlan(value:unknown):string{const p=value as EventPlan&GoalPlan;if(!p)return '—';if(p.mode)return p.mode==='manual'?ui("Elle ilerleme","Manual progress"):p.mode==='tasks'?(language==="en"?`Selected tasks: ${p.taskIds.join(', ')}`:`Seçili görevler: ${p.taskIds.join(', ')}`):(language==="en"?`Project tasks: ${p.projectId}`:`Projenin görevleri: ${p.projectId}`);const names={none:ui("Tek sefer","Once"),daily:ui("Günlük","Daily"),weekly:ui("Haftalık","Weekly"),monthly:ui("Aylık","Monthly"),yearly:ui("Yıllık","Yearly")};return (language==="en"?`${names[p.recurrence.frequency]} · ${p.timeZone} · ${p.exceptions.length} custom dates · ${p.category==='block'?ui("Zaman bloğu","Time block"):p.category==='reminder'?ui("Hatırlatma","Reminder"):ui("Etkinlik","Event")}`:`${names[p.recurrence.frequency]} · ${p.timeZone} · ${p.exceptions.length} özel tarih · ${p.category==='block'?ui("Zaman bloğu","Time block"):p.category==='reminder'?ui("Hatırlatma","Reminder"):ui("Etkinlik","Event")}`);}
