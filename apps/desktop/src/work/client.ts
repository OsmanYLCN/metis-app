import {ui} from '../ui/language';
import {invokeLocal} from '../storage/localCommit';
import type { TaskOwner } from '../tasks/client';
export type WorkKind='task'|'project';
export type Link={kind:string;id:string};
export type TaskPlan={startDate:string;status:string;group:string;checklist:{title:string;done:boolean}[];attachments:string[]};
export type Schedule={dueDate:string;projectId:string;priority:number};
export type Work={taskPlan?:TaskPlan;description:string;stage:'todo'|'doing'|'blocked';parentId:string|null;dependencies:string[];labels:string[];fields:{id:string;label:string;kind:'text'|'number'|'date'|'checkbox';value:string}[];milestones:{id:string;title:string;dueDate:string|null;completed:boolean}[];links:Link[];lifecycle:'active'|'archived'|'trashed';estimateMinutes:number};
export type Detail={work:Work;digest:string;history:{action:string;summary:string;at:string}[];related:(Link&{relation:string;date?:string;time?:string;title:string|null;completed:boolean})[]};
export type WorkItem={id:string;kind:string;title:string;completed:boolean;projectId:string;dueDate:string;priority:number;stage:string;work:Work};
export type Filter={kind:string;query:string;lifecycle:string;stage:string;label:string;projectId:string;offset:number};
export const baseFilter=(kind:string):Filter=>({kind,query:'',lifecycle:'active',stage:'all',label:'',projectId:'',offset:0});
async function call<T>(command:string,args:Record<string,unknown>):Promise<T>{
 const bridge=window.__TAURI__ ? invokeLocal : undefined;if(!bridge)throw new Error('Bu özellik Windows uygulamasında çalışır.');
 try{return await bridge(command,args) as T;}catch(e){throw new Error(e==='conflict'?'Kayıt başka bir işlemde değişti. Taslağını koruyup güncel kaydı tekrar aç.':e==='invalidInput'?'Alanları kontrol et. Aynı kayıt iki kez eklenemez; alt görev ve bağımlılıklar döngü oluşturamaz.':e==='notFound'?'Bağlanan kayıt bulunamadı. Listeyi yenile.':'Değişiklik kaydedilemedi. Tekrar dene.');}
}
export const getWork=(owner:TaskOwner,kind:WorkKind,id:string)=>call<Detail>('work_get',{owner,kind,id});
export async function saveWork(owner:TaskOwner,kind:WorkKind,id:string,digest:string,work:Work,schedule?:{before:Schedule;after:Schedule}){await call<void>('work_save',{owner,kind,id,digest,work,schedule});window.dispatchEvent(new Event('metis-work-changed'));}
export const catalog=(owner:TaskOwner,filter:Filter)=>call<{items:WorkItem[];hasMore:boolean}>('work_catalog',{owner,filter});
export async function lifecycle(owner:TaskOwner,kind:WorkKind,id:string,value:Work['lifecycle']){const d=await getWork(owner,kind,id);await saveWork(owner,kind,id,d.digest,{...d.work,lifecycle:value});}
export const freshId=()=>crypto.randomUUID().replaceAll('-','');
export const names:Record<string,string>={task:ui('Görev','Task'),project:ui('Proje','Project'),note:ui('Not','Note'),goal:ui('Hedef','Goal'),event:ui('Takvim','Calendar'),finance:ui('Finans','Finance')};
export function openRecord(link:Link){window.dispatchEvent(new CustomEvent('metis-open-record',{detail:link}));}

export async function createChild(owner:TaskOwner,parent:string,id:string,title:string){await call<void>('work_create_child',{owner,parent,id,title});window.dispatchEvent(new Event('metis-work-changed'));}

export function describeWork(value:unknown):string {
 if(!value||typeof value!=='object')return '—';
 const w=value as Work;const stages:Record<string,string>={todo:'Yapılacak',doing:'Devam ediyor',blocked:'Bekliyor'};
 const areas:Record<string,string>={active:'Çalışma alanı',archived:'Arşiv',trashed:'Çöp kutusu'};
 return [`Alan: ${areas[w.lifecycle]??w.lifecycle}`,`Durum: ${stages[w.stage]??w.stage}`,`Açıklama: ${w.description||'—'}`,`Tahmin: ${w.estimateMinutes} dakika`,`Etiketler: ${w.labels?.join(', ')||'—'}`,`Üst görev: ${w.parentId||'—'}`,`Ön koşullar: ${w.dependencies?.join(', ')||'—'}`,`Özel alanlar: ${w.fields?.map(f=>f.label+': '+f.value).join('; ')||'—'}`,`Kilometre taşları: ${w.milestones?.map(m=>(m.completed?'✓ ':'○ ')+m.title+(m.dueDate?' ('+m.dueDate+')':'')).join('; ')||'—'}`,`Bağlantılar: ${w.links?.map(l=>(names[l.kind]??l.kind)+' '+l.id).join('; ')||'—'}`].join('\n');
}
