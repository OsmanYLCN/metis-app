import {ui} from '../ui/language';
import {invokeLocal} from '../storage/localCommit';
import {listTasks,type TaskOwner} from '../tasks/client';
import {listEntries} from './client';

export const modes={focus:ui('Pomodoro','Pomodoro'),watch:ui('Kronometre','Stopwatch'),countdown:ui('Geri sayım','Countdown'),manual:ui('Elle ekle','Manual entry')};
export type Log={id:string;mode:keyof typeof modes;day:string;seconds:number;label:string;projectId:string;taskId:string};
export const logs=(owner:TaskOwner,entry:Log|null=null,remove:string|null=null)=>invokeLocal('time_entries',{owner,entry,remove}) as Promise<Log[]>;
export function day(date=new Date()){
 return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
export function duration(s:number){
 return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export const total=(items:Log[])=>items.reduce((n,item)=>n+item.seconds,0);
async function pages<T>(read:(offset:number)=>Promise<{items:T[];hasMore:boolean}>){
 const rows:T[]=[];
 while(true){
  const page=await read(rows.length);
  rows.push(...page.items);
  if(!page.hasMore||!page.items.length)return rows;
 }
}
export const tasksFor=(o:TaskOwner,p:string|null=null)=>pages(offset=>listTasks(o,offset,p));
export const projectsFor=(o:TaskOwner)=>pages(offset=>listEntries(o,'project','',offset));
