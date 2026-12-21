import {ui} from '../ui/language';
import {invokeLocal} from '../storage/localCommit';
import type { TaskOwner } from '../tasks/client';
export type GoalState='active'|'paused'|'done';
export type Goal={id:string;title:string;description:string;state:GoalState;targetDate:string|null;progress:number;revision:number;createdAt:string;updatedAt:string;source?:{mode:string;percent:number;total:number;completed:number;missing:number}};
export type GoalDraft=Pick<Goal,'title'|'description'|'state'|'targetDate'|'progress'>;
const object=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null;
function parse(value:unknown):Goal{if(!object(value)||!/^[a-f0-9]{32}$/.test(String(value.id))||typeof value.title!=='string'||!value.title.trim()||[...value.title].length>200||typeof value.description!=='string'||[...value.description].length>10000||!['active','paused','done'].includes(String(value.state))||!(value.targetDate===null||(typeof value.targetDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.targetDate)))||!Number.isSafeInteger(value.progress)||Number(value.progress)<0||Number(value.progress)>100||!Number.isSafeInteger(value.revision)||Number(value.revision)<1||typeof value.createdAt!=='string'||!Number.isFinite(Date.parse(value.createdAt))||typeof value.updatedAt!=='string'||!Number.isFinite(Date.parse(value.updatedAt)))throw new Error(ui("Hedef kaydı okunamadı.","Could not read goal."));return value as Goal}
async function invoke(command:string,args:Record<string,unknown>):Promise<unknown>{const bridge=window.__TAURI__ ? invokeLocal : undefined;if(!bridge)throw new Error(ui("Hedeflerini kullanmak için Windows uygulamasını aç.","Open the Windows app for goals."));try{return await bridge(command,args)}catch(error){if(error==='invalidInput')throw new Error(ui("Hedef bilgilerini kontrol et.","Check goal details."));if(error==='conflict')throw new Error(ui("Hedef başka bir işlemde değişti. Listeyi yenile.","Goal changed. Refresh list."));if(error==='notFound')throw new Error(ui("Hedef bulunamadı.","Goal missing."));throw new Error(ui("Hedef işlemi tamamlanamadı.","Goal action failed."))}}
export async function listGoals(owner:TaskOwner):Promise<Goal[]>{const value=await invoke('goals_list',{owner});if(!Array.isArray(value)||value.length>200)throw new Error(ui("Hedef listesi okunamadı.","Could not load goals."));return value.map(parse)}
export async function createGoal(owner:TaskOwner,id:string,draft:GoalDraft):Promise<Goal>{return parse(await invoke('goals_create',{owner,id,...draft}))}
export async function saveGoal(owner:TaskOwner,goal:Goal,draft:GoalDraft):Promise<Goal>{return parse(await invoke('goals_save',{owner,id:goal.id,expectedRevision:goal.revision,...draft}))}
export async function deleteGoal(owner:TaskOwner,goal:Goal):Promise<void>{const value=await invoke('goals_delete',{owner,id:goal.id,expectedRevision:goal.revision});if(value!==null)throw new Error(ui("Silme işlemi doğrulanamadı.","Could not verify deletion."))}

export async function getGoal(owner:TaskOwner,id:string):Promise<Goal>{return parse(await invoke('goals_get',{owner,id}))}

export async function goalPage(owner:TaskOwner,query:string,state:string,sort:string,offset:number):Promise<{items:Goal[];total:number;hasMore:boolean}>{const v=await invoke('goals_page',{owner,query,state,sort,offset});if(!object(v)||!Array.isArray(v.items)||v.items.length>100||!Number.isSafeInteger(v.total)||Number(v.total)<0||typeof v.hasMore!=='boolean')throw new Error(ui("Hedef sayfası okunamadı.","Could not load goal page."));return {items:v.items.map(parse),total:Number(v.total),hasMore:v.hasMore}}

export type GoalSummary={total:number;active:number;paused:number;done:number;overdue:number;averageProgress:number;upcoming:Goal[]};
export async function goalSummary(owner:TaskOwner):Promise<GoalSummary>{
 const now=new Date();const today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 const v=await invoke('goals_summary',{owner,today});
 if(!object(v)||!['total','active','paused','done','overdue','averageProgress'].every(k=>Number.isSafeInteger(v[k])&&Number(v[k])>=0)||Number(v.averageProgress)>100||!Array.isArray(v.upcoming)||v.upcoming.length>5)throw new Error(ui("Hedef özeti okunamadı.","Could not load goal summary."));
 return {...v,upcoming:v.upcoming.map(parse)} as GoalSummary;
}
