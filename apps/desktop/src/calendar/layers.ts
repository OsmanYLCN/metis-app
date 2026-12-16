import {moveDate} from './calendarModel';
import type {CalendarEvent} from './client';
import type {TaskOwner} from '../tasks/client';

export type Layer={id:string;name:string;color:string;hidden:boolean};
export type Settings={layers:Layer[];assignment:Record<string,string>};
const key=(o:TaskOwner)=>'metis.calendar.1.'+o.projectRef+'.'+o.userId;
export function readSettings(owner:TaskOwner):Settings{
 try{
  const s=JSON.parse(localStorage.getItem(key(owner))||'null');
  if(Array.isArray(s?.layers)&&s.layers[0]?.id==='main'&&s.assignment)return s;
 }catch{/* Storage unavailable */}
 return {layers:[
  {id:'main',name:'Kişisel',color:'#679de4',hidden:false},
  {id:'work',name:'İş',color:'#a481e4',hidden:false},
  {id:'birth',name:'Doğum günleri',color:'#d781aa',hidden:false},
  {id:'holiday',name:'Türkiye tatilleri',color:'#e38c56',hidden:false}
 ],assignment:{}};
}
export function writeSettings(owner:TaskOwner,s:Settings){localStorage.setItem(key(owner),JSON.stringify(s))}
export const layerId=(s:Settings,id:string)=>id.startsWith('holiday-')?'holiday':s.assignment[id]||'main';
// 2429 sayılı Kanun ve DHMİ AIP GEN 2.1 (2026–2028), Diyanet (2025)
const fixed:Record<string,string>={
 '01-01':'Yılbaşı','04-23':'Ulusal Egemenlik ve Çocuk Bayramı','05-01':'Emek ve Dayanışma Günü',
 '05-19':'Atatürk’ü Anma, Gençlik ve Spor Bayramı','07-15':'Demokrasi ve Millî Birlik Günü',
 '08-30':'Zafer Bayramı','10-28':'Cumhuriyet Bayramı · 13.00 sonrası','10-29':'Cumhuriyet Bayramı'
};
const festivals:Record<string,string[]>={'2025':['03-30','06-06'],'2026':['03-20','05-27'],'2027':['03-09','05-16'],'2028':['02-27','05-05']};
export function holidays(dates:string[]):CalendarEvent[]{
 const names=new Map<string,string>();
 for(const year of new Set(dates.map(d=>d.slice(0,4)))){
  for(const [date,name] of Object.entries(fixed))names.set(year+'-'+date,name);
  festivals[year]?.forEach((date,i)=>{
   const title=i?'Kurban Bayramı':'Ramazan Bayramı';
   for(let j=-1;j<3+i;j++)names.set(moveDate(year+'-'+date,'day',j),title+(j<0?' arifesi · 13.00 sonrası':' · '+(j+1)+'. gün'));
  });
 }
 return dates.filter(d=>names.has(d)).map(eventDate=>({eventDate,title:names.get(eventDate)!,id:'holiday-'+eventDate,
  startTime:null,endTime:null,revision:1,createdAt:'',updatedAt:'',details:''}));
}
