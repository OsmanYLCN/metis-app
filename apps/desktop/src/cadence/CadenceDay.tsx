import {ui} from '../ui/language';
import {useEffect,useState} from 'react';import type {TaskOwner} from '../tasks/client';import {list,type Page} from './client';import {openRecord} from '../work/client';
export function CadenceDay({owner,day,onOpen,hideEmpty=false}:{owner:TaskOwner;day:string;onOpen?:()=>void;hideEmpty?:boolean}){
 const [data,setData]=useState<Page|null>(null),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{const wake=()=>setRefresh(n=>n+1);window.addEventListener('metis-cadence-changed',wake);window.addEventListener('metis-workspace-updated',wake);return()=>{window.removeEventListener('metis-workspace-updated',wake);window.removeEventListener('metis-cadence-changed',wake)}},[]);
 useEffect(()=>{let live=true;setError('');setData(null);list(owner,day,'','all',0,null,true).then(v=>{if(live)setData(v)}).catch(()=>{if(live)setError(ui("Günün alışkanlıkları yüklenemedi.","Could not load today’s habits."))});return()=>{live=false}},[owner.projectRef,owner.userId,day,refresh]);
 if(hideEmpty&&!error&&data&&!data.total)return null;
 if(onOpen&&data?.total)return <section className="progress-chart">
   <div className="preview-heading"><button className="chart-heading" onClick={onOpen}>{ui("Alışkanlıklar ve rutinler ↗","Habits and routines ↗")}</button><small>{ui("Son 7 gün","Last 7 days")}</small></div>
   {data.items.slice(0,4).map(item=><button className="preview-line" key={item.id} onClick={()=>openRecord({kind:'practice',id:item.id})}>
     <span>{item.payload.title}</span>
     {item.payload.mode==='task'?<small>{item.task?.completed?ui("Tamamlandı","Completed"):ui("Sırada","Up next")}</small>:
       <span className="habit-dots">{item.history.slice(-7).map(h=>{
         const status=h.done?ui("Tamamlandı","Completed"):h.scheduled?ui("Bekliyor","Waiting"):ui("Plansız","Unscheduled");
         return <i key={h.day} data-done={h.done} data-planned={h.scheduled} role="img" aria-label={h.day+' '+status} title={h.day+' · '+status}/>;
       })}</span>}
   </button>)}
 </section>;
 return <section className="panel cadence-card"><h3>{ui("Günün alışkanlıkları ve rutinleri","Today’s habits and routines")}</h3>{error&&<p role="alert">{error}</p>}{data?.items.slice(0,5).map(v=><div className="work-actions" key={v.id}><button className="text-button" onClick={()=>openRecord({kind:'practice',id:v.id})}>{v.payload.title}</button><span>{v.payload.mode==='task'?(v.task?.completed?ui("Tamamlandı","Completed"):v.task?ui("Görev hazır","Task ready"):ui("Görev bekliyor","Task pending")):v.history.at(-1)?.done?ui("✓ Tamamlandı","✓ Completed"):ui("Sırada","Up next")}</span></div>)}{data&&!data.total&&<p>{ui("Bu gün için programlanmış alışkanlık veya rutin yok.","No habits or routines scheduled for this day.")}</p>}{data&&data.total>5&&<small>{ui("İlk 5 plan gösteriliyor · Toplam","First 5 plans shown · Total")} {data.total}</small>}</section>
}
