import type { TaskOwner } from '../tasks/client';
export type WorkspaceSummary={total:number;completed:number;weekTotal:number;weekCompleted:number;weekDays?:[number,number][];overdue:number;today:number;upcoming:number;unscheduled:number;activeProjects:number;pausedProjects:number;doneProjects:number;todayEvents:number};
export const dayKey=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export function summaryDates(){const now=new Date(),future=new Date(now);future.setDate(now.getDate()+7);return {today:dayKey(now),week:dayKey(future)}}
export async function workspaceSummary(owner:TaskOwner):Promise<WorkspaceSummary>{
 const bridge=window.__TAURI__?.core.invoke;if(!bridge)throw new Error('Windows uygulamasını aç.');
 let value:unknown;try{value=await bridge('workspace_summary',{owner,...summaryDates()})}catch{throw new Error('Çalışma alanı özeti okunamadı.')}
 if(typeof value!=='object'||value===null)throw new Error('Özet yanıtı okunamadı.');
 const v=value as Record<string,unknown>;
 if(!['total','completed','overdue','today','upcoming','unscheduled','activeProjects','pausedProjects','doneProjects','todayEvents'].every(k=>Number.isSafeInteger(v[k])&&Number(v[k])>=0)||Number(v.completed)>Number(v.total))throw new Error('Özet yanıtı okunamadı.');
 if(!['weekTotal','weekCompleted'].every(k=>Number.isSafeInteger(v[k])&&Number(v[k])>=0)||Number(v.weekCompleted)>Number(v.weekTotal))throw new Error('Haftalık özet okunamadı.');
 if(v.weekDays!==undefined&&(!Array.isArray(v.weekDays)||v.weekDays.length!==7||
   v.weekDays.some(pair=>!Array.isArray(pair)||pair.length!==2||!pair.every(n=>Number.isSafeInteger(n)&&n>=0)||pair[1]>pair[0])||
   v.weekDays.reduce((sum,pair)=>sum+pair[0],0)!==v.weekTotal||v.weekDays.reduce((sum,pair)=>sum+pair[1],0)!==v.weekCompleted))
   throw new Error('Haftalık dağılım okunamadı.');
 return v as WorkspaceSummary;
}
