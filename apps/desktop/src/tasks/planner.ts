import {ui} from '../ui/language';
import type {Task,TaskOwner} from './client';
import {completeTask,getTask} from './client';
import {getWork,saveWork,type TaskPlan,type Work,type Schedule} from '../work/client';
import type {Layout,Filters} from './TaskTools';

export const blankPlan=():TaskPlan=>({startDate:'',status:'',group:'',checklist:[],attachments:[]});
export const scheduleOf=(task:Task):Schedule=>({dueDate:task.dueDate??'',projectId:task.projectId??'',priority:task.priority});
export const priorityNames=['Normal',ui('Düşük','Low'),ui('Yüksek','High'),ui('Kritik','Critical')];
export const lanes={todo:'Yapılacak',doing:'Devam ediyor',blocked:'Bekliyor',done:'Tamamlandı'};
// Saved filters and batch mutations use the original lane values.
export function laneLabel(value:string){
  switch(value){
    case lanes.todo:return ui(value,'To do');
    case lanes.doing:return ui(value,'In progress');
    case lanes.blocked:return ui(value,'Waiting');
    case lanes.done:return ui(value,'Completed');
    default:return value;
  }
}
export const stageName=(t:Task)=>t.completed?lanes.done:t.planning?.status||lanes[t.planning?.stage as keyof typeof lanes]||lanes.todo;
export function dayKey(d:Date){
  return [String(d.getFullYear()).padStart(4,'0'),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function shift(day:string,n:number){
  const d=new Date(day+'T12:00:00');
  d.setDate(d.getDate()+n);
  return dayKey(d);
}
export function quadrant(t:Task,today:string){
  const urgent=t.dueDate&&t.dueDate<=today;
  return (t.priority>=2?0:2)+(urgent?0:1);
}
export function span(t:Task,days:string[]){
  const start=t.planning?.startDate||t.dueDate;
  const end=t.dueDate||start;
  if(!start||!end||end<days[0]||start>days[days.length-1])return null;
  return {left:start<=days[0]?0:days.indexOf(start),right:end>=days[days.length-1]?days.length-1:days.indexOf(end)};
}

export type Mutation={field:'dueDate'|'projectId'|'priority'|'group'|'status'|'lifecycle'|'complete';value:string};
export async function mutate(owner:TaskOwner,row:Task,{field,value}:Mutation){
  if(field==='complete'){
    if(row.completed!==(value==='yes'))await completeTask(owner,row.id,value==='yes',row.updatedAt);
    return;
  }
  const [{work,digest},task]=await Promise.all([getWork(owner,'task',row.id),getTask(owner,row.id)]);
  if(work.lifecycle!=='active'||task.completed!==row.completed||task.updatedAt!==row.updatedAt)throw new Error(ui("Görev değişmiş. Listeyi yenile.","Task changed. Refresh."));
  if((field==='group'||field==='status')&&((row.planning?.group||'')!==(work.taskPlan?.group||'')||(row.planning?.status||'')!==(work.taskPlan?.status||'')||row.planning&&row.planning.stage!==work.stage))throw new Error(ui("Görev planı değişmiş. Listeyi yenile.","Task plan changed. Refresh."));
  const before=scheduleOf(row);
  const after={...before};
  const next={...work};
  if(field==='priority')after.priority=Number(value);
  if(field==='projectId'||field==='dueDate')after[field]=value;
  if(field==='lifecycle')next.lifecycle=value==='trashed'?'trashed':'archived';
  if(field==='group'||field==='status'){
    const plan={...(work.taskPlan??blankPlan())};
    if(field==='status'){
      const standard=(Object.keys(lanes) as (keyof typeof lanes)[]).find(k=>lanes[k]===value);
      if(task.completed||standard==='done')throw new Error(ui("Önce görevi yeniden aç.","Reopen task first."));
      if(standard)next.stage=standard;
      plan.status=standard?'':value;
    }else plan.group=value;
    next.taskPlan=plan;
  }
  if(after.dueDate&&after.dueDate<(next.taskPlan?.startDate||''))throw new Error(ui("Bitiş tarihi başlangıçtan önce olamaz.","End date cannot precede start."));
  await saveWork(owner,'task',row.id,digest,next,{before,after});
}

export type SavedView={name:string;filters:Filters;query:string;layout:Layout;group:string;stage:string};
export type Template={name:string;priority:number;work:Pick<Work,'description'|'estimateMinutes'|'labels'|'taskPlan'|'stage'>};
export function templateOf(name:string,priority:number,work:Work):Template{
  const {description,estimateMinutes,labels,stage}=work;
  const taskPlan=work.taskPlan&&{...work.taskPlan,startDate:'',attachments:[],checklist:work.taskPlan.checklist.map(c=>({...c,done:false}))};
  return {name,priority,work:{description,estimateMinutes,labels,stage,taskPlan}};
}
const storageKey=(o:TaskOwner,k:string)=>'metis-tasks-v1:'+o.projectRef+':'+o.userId+':'+k;
type Sets={views:SavedView;templates:Template};
export function readSet<K extends keyof Sets>(o:TaskOwner,k:K):Sets[K][]{
  try{
    const data=JSON.parse(localStorage.getItem(storageKey(o,k))||'[]');
    if(!Array.isArray(data))return [];
    return data.filter(item=>typeof item?.name==='string'&&item.name.trim()&&(k==='templates'?
      item.work&&typeof item.work.description==='string'&&Array.isArray(item.work.labels)&&[0,1,2,3].includes(item.priority):
      item.filters&&typeof item.query==='string'&&typeof item.stage==='string'&&typeof item.group==='string'&&['list','table','agenda','calendar','timeline','matrix'].includes(item.layout))).slice(0,30);
  }catch{return []}
}
export function writeSet<K extends keyof Sets>(owner:TaskOwner,k:K,name:string,item?:Sets[K]){
  const next=readSet(owner,k).filter(v=>v.name!==name);
  if(item)next.unshift(item);
  if(next.length>30)throw new Error(ui("Önce kayıtlı seçeneklerden birini kaldır.","Remove a saved option first."));
  localStorage.setItem(storageKey(owner,k),JSON.stringify(next));
  return next;
}
