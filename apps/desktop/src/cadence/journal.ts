import {ui} from '../ui/language';
import {useEffect,useRef,useState} from 'react';
import type {TaskOwner} from '../tasks/client';
import {invokeLocal} from '../storage/localCommit';
import {notifyError} from '../ui/Interactions';

export type Period='day'|'week';
export type Metric={kind:'metric';title:string;unit:string;source:string;period:Period;archived:boolean;values:Record<string,number>;targets:Record<string,number>};
export type Review={kind:'review';rating:number;wins:string;challenge:string;next:string};
export type Step={id:string;title:string;due:string;done:string};
export type Steps={kind:'steps';items:Step[]};
export const names={habits:ui('Tamamlanan alışkanlık','Habits completed'),routines:ui('Tamamlanan rutin','Routines completed'),focus:ui('Kayıtlı süre (dk)','Time logged (min)'),tasks:ui('Oluşturulan görev','Tasks created'),notes:ui('Eklenen aktif not','Active notes added'),events:ui('Takvim kaydı','Calendar entries'),steps:ui('Tamamlanan hedef adımı','Goal steps completed'),reviews:ui('Değerlendirme','Reviews')};
export type Area=keyof typeof names;
export const areas=Object.keys(names) as Area[];
type Layout={kind:'layout';sections:Area[]};
type Payload=Metric|Review|Steps|Layout;
export type Row<T=Payload>={id:string;digest:string;payload:T};
export type Activity={facts:[string,Area,string][];practices:[string,string,'habit'|'routine',string][];logs:[string,string,string,string][]};
export type Data={rows:Row[];activity:Activity};
export const uuid=()=>crypto.randomUUID().replaceAll('-','');
export const show=(n:number)=>n.toLocaleString('tr-TR',{maximumFractionDigits:3});
export function shift(day:string,n:number){
  const date=new Date(day+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()+n);
  return date.toISOString().slice(0,10);
}
export const monday=(day:string)=>shift(day,-((new Date(day+'T12:00:00Z').getUTCDay()+6)%7));
export const startOf=(day:string,p:Period)=>p==='week'?monday(day):day;
export const dateLabel=(s:string)=>s.split('-').reverse().join('.');
export function goalAt(metric:Metric,date:string){
  const start=startOf(date,metric.period);
  const key=Object.keys(metric.targets).filter(k=>k<=start).sort().pop();
  return key?metric.targets[key]:0;
}
export function build(data:Data){
  const days={} as Record<Area,Record<string,number>>;
  for(const key of areas)days[key]={};
  function add(key:Area,date:string,n=1){days[key][date]=(days[key][date]??0)+n}
  for(const [date,key,value] of data.activity.facts)add(key,date,Number(value)/(key==='focus'?60:1));
  const values=new Map<string,Record<string,number>>();
  const types=new Map(data.activity.practices.map(([id,,kind])=>[id,kind]));
  for(const [id,date,value,target] of data.activity.logs){
    const mode=types.get(id);
    if(!mode)continue;
    const complete=+value>=+target&&+target>0;
    if(complete)add(mode==='habit'?'habits':'routines',date);
    if(!values.has(id))values.set(id,{});
    values.get(id)![date]=mode==='habit'?+value:Number(complete);
  }
  for(const {id,payload:p} of data.rows){
    if(p.kind==='steps')for(const step of p.items){if(step.done)add('steps',step.done)}
    if(p.kind==='review')add('reviews',id.split(':')[1]);
  }
  return {days,values};
}
export function sum(series:Record<string,number>,from:string,to:string){
  return Math.round(Object.entries(series).reduce((total,[day,n])=>day>=from&&day<=to?total+n:total,0)*1000)/1000;
}
export function seriesFor(metric:Metric,values:Record<string,number>,day:string){
  const weekly=metric.period==='week',step=weekly?7:1;
  const end=startOf(day,metric.period);
  const grouped:Record<string,number>={};
  for(const [date,value] of Object.entries(values)){
    if(date>day)continue;
    const key=startOf(date,metric.period);
    grouped[key]=(grouped[key]??0)+value;
  }
  const keys=Object.keys(metric.targets).sort();
  const history=Array.from({length:weekly?52:364},(_,i)=>{
    const date=shift(end,-i*step);
    while(keys.length&&keys[keys.length-1]>date)keys.pop();
    const target=keys.length?metric.targets[keys[keys.length-1]]:0;
    const value=Math.round((grouped[date]??0)*1000)/1000;
    return {date,target,value,done:target>0&&value>=target,recorded:date in grouped};
  });
  let streak=0,best=0,run=0;
  for(const h of history){run=h.done?run+1:0;best=Math.max(best,run)}
  for(const h of history){if(!h.done)break;streak++}
  return {current:history[0],history,streak,best};
}

export function useJournal(owner:TaskOwner,year:number|null){
  const [data,set]=useState<Data>(),[busy,lock]=useState(false),[error,fail]=useState(''),[nonce,refresh]=useState(0);
  const guard=useRef(false),generation=useRef(0);
  useEffect(()=>{
    const current=++generation.current;
    fail('');set(undefined);
    invokeLocal('tracking_data',{owner,id:'',digest:'',payload:null,year}).then(v=>{
      if(current!==generation.current)return;
      const result=v as Data;
      if(!Array.isArray(result?.rows)||year&&!result.activity)throw Error();
      set(result);
    }).catch(()=>{if(current===generation.current)fail(ui("Takip kayıtları okunamadı.","Could not load trackers."))});
    return ()=>{generation.current++};
  },[owner.userId,owner.projectRef,year,nonce]);
  async function save(id:string,payload:Payload|null){
    if(!data||guard.current)return false;
    const current=generation.current;
    guard.current=true;lock(true);
    try{
      const digest=data.rows.find(r=>r.id===id)?.digest??'';
      const next=await invokeLocal('tracking_data',{owner,id,digest,payload,year}) as Data;
      if(current!==generation.current)return false;
      set(next);fail('');return true;
    }catch(e){
      const message=e==='conflict'?ui("Kayıt değişti. Yenile ve tekrar dene.","Record changed. Refresh and retry."):ui("Kaydedilemedi. Tarihi ve değerleri kontrol et.","Could not save. Check date and values.");
      fail(message);notifyError(message);return false;
    }finally{guard.current=false;lock(false)}
  }
  return {data,save,busy,error,reload:()=>refresh(n=>n+1)};
}
export type Save=ReturnType<typeof useJournal>['save'];

export function reportDates(day:string,range:'month'|'year',today:string){
  const annual=range==='year';
  const from=annual?day.slice(0,4)+'-01-01':day.slice(0,7)+'-01';
  function jump(n:number){
    const date=new Date(from+'T12:00:00Z');
    date.setUTCMonth(date.getUTCMonth()+n);
    return date.toISOString().slice(0,10);
  }
  const last=shift(jump(annual?12:1),-1),prevEnd=shift(from,-1);
  const to=last>today?today:last;
  const before=jump(annual?-12:-1);
  let until=prevEnd;
  // Compare the same calendar slice for an unfinished month/year, clamping leap days.
  if(to<last){
    const candidate=annual?before.slice(0,4)+to.slice(4):before.slice(0,7)+to.slice(7);
    until=annual&&candidate.endsWith('02-29')&&shift(candidate,0)!==candidate?
      candidate.slice(0,8)+'28':candidate>prevEnd?prevEnd:candidate;
  }
  const spans=Array.from({length:annual?12:Number(last.slice(8))},(_,i)=>{
    const start=annual?jump(i):shift(from,i);
    const end=annual?shift(jump(i+1),-1):start;
    return {start,end:end>to?to:end};
  }).filter(s=>s.start<=to);
  return {last,from,to,before,until,spans};
}
