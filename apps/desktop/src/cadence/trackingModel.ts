import {ui} from '../ui/language';
import type {Practice,RecordItem} from './client';
export const weekdays=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
export const names={habit:ui('Alışkanlık','Habit'),routine:ui('Rutin','Routine'),task:ui('Tekrarlayan görev','Recurring task')};
export const frequencies={daily:ui('Günlük','Daily'),weekly:ui('Haftalık','Weekly'),monthly:ui('Aylık','Monthly'),yearly:ui('Yıllık','Yearly'),none:ui('Tek sefer','Once')};
export function schedule(p:Practice){
  const {frequency,interval,weekdays:days}=p.recurrence;
  if(frequency==='none')return 'Tek sefer';
  const unit={daily:'günde',weekly:'haftada',monthly:'ayda',yearly:'yılda'}[frequency];
  if(frequency==='weekly'&&days.length&&interval===1){
    const sorted=[...days].sort();
    if(sorted.join()==='1,2,3,4,5')return 'Hafta içi';
    if(sorted.join()==='6,7')return 'Hafta sonu';
    return sorted.map(n=>weekdays[n-1]).join(' · ');
  }
  return interval===1?(frequency==='daily'?'Her gün':frequencies[frequency]):interval+' '+unit+' bir';
}
export function totals(items:RecordItem[],days:number){
  const history=items.flatMap(item=>item.history.slice(-days).filter(h=>h.scheduled&&h.day<=item.today));
  const done=history.filter(h=>h.done).length;
  return {done,count:history.length,percent:history.length?Math.round(done/history.length*100):0};
}
export function canLog(item:RecordItem,day:string,step:string){
  return day<=item.today&&((item.scheduled&&!item.payload.paused)||item.logs.some(l=>l.payload.stepId===step));
}
export const isDone=(item:RecordItem)=>item.payload.mode==='task'?!!item.task?.completed:!!item.history.at(-1)?.done;
