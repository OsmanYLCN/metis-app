import { useState } from 'react';

export const widgets = {
  completion:'Görev durumu',weekly:'Haftalık ilerleme',
  metrics: 'Günün özeti',
  agenda:'Takvim önizlemesi', progress:'Hedef ve proje ilerlemesi',
  recentNotes:'Son düzenlenen notlar', files:'Dosyalar ve klasörler',
  today: 'Bugünün planı', upcoming: 'Sıradaki işler',
  habits: 'Alışkanlıklar ve rutinler', reminders: 'Hatırlatmalar',
  notes: 'Sabit notlar', goals: 'Öncelikli hedefler', overdue: 'Geciken görevler',
  projects: 'Aktif projeler', finance: 'Aylık finans özeti',
};
export type Widget = keyof typeof widgets;
export type Theme = 'system'|'dark'|'light';
export const quickTypes={task:'Görev',note:'Not',project:'Proje',goal:'Hedef',event:'Etkinlik'};
export type QuickKind=keyof typeof quickTypes;
export const everyday=['Calendar','Tasks','Notes','Habits','Finance','Files'];
export const workAndStudy=['Tasks','Calendar','Notes','Files','Habits'];
const legacyGroups:Record<string,string>={Projects:'Tasks',Goals:'Habits',Analytics:'Finance',Automations:'Settings'};
function menuItems(data:{pinned?:unknown;menuVersion?:number},names:string[]) {
  if(!Array.isArray(data.pinned))return everyday;
  const saved=data.pinned.filter((v):v is string=>typeof v==='string');
  if(data.menuVersion!==2){
    if(saved.join()==='Calendar,Tasks,Notes,Projects,Files,Finance,Notifications'||saved.length>8)return everyday;
    if(saved.join()==='Tasks,Calendar,Projects,Notes,Files,Goals,Notifications,Analytics')return workAndStudy;
  }
  const order=saved.map(n=>legacyGroups[n]??n).filter(n=>names.includes(n)&&everyday.includes(n));
  return [...new Set(data.menuVersion===2?order:[...order,...everyday])];
}
export type Layout = {
  hideEmpty:boolean;personalGreeting:boolean;pinned:string[]; quick:QuickKind; showDate:boolean; showShortcuts:boolean;
  scale:100|110|120; reduceMotion:boolean; order:Widget[]; hidden:Widget[]; compact:boolean; start:string; months:3|6|12};
const keys = Object.keys(widgets) as Widget[];
export const defaults:Layout = {hideEmpty:true,personalGreeting:true,order:keys, hidden:['finance','projects'], compact:false, start:'Dashboard', months:6,
  pinned:everyday, quick:'task', showDate:true, showShortcuts:true, scale:100, reduceMotion:false};
const storageKey = 'metis-layout-v1';
export function readLayout(names:string[]):Layout {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!data || !Array.isArray(data.order) || !Array.isArray(data.hidden)) return defaults;
    const order = [...new Set<Widget>([...data.order.filter((k:Widget)=>keys.includes(k)), ...keys])];
    if(!data.order.includes('completion')){
      // Keep the relative order of existing lists. Leave explicitly moved weekly summaries in place.
      order.splice(order.indexOf('completion'),1);
      if(data.order.indexOf('weekly')===data.order.indexOf('finance')+1&&data.order.includes('finance')){
        order.splice(order.indexOf('weekly'),1);
        order.unshift('weekly');
      }
      order.unshift('completion');
    }
    // Place new previews after the original summary without reordering existing widgets.
    const additions = (['agenda','progress','files'] as const).filter(k=>!data.order.includes(k));
    for(const key of additions) order.splice(order.indexOf(key),1);
    order.splice(order.indexOf('metrics')+1,0,...additions);
    const hidden = keys.filter(k=>data.hidden.includes(k)||(!data.order.includes(k)&&defaults.hidden.includes(k)));
    const pinned=menuItems(data,names);
    const start=legacyGroups[data.start]??data.start;
    return {pinned,hideEmpty:data.hideEmpty!==false,personalGreeting:data.personalGreeting!==false, quick:typeof data.quick==='string'&&Object.hasOwn(quickTypes,data.quick)?data.quick:'task',
      showDate:data.showDate!==false,showShortcuts:data.showShortcuts!==false,
      scale:[110,120].includes(data.scale)?data.scale:100,reduceMotion:data.reduceMotion===true,
      order,hidden:hidden.length===keys.length?defaults.hidden:hidden,
      compact:data.compact===true,start:names.includes(start)?start:'Dashboard',
      months:[3,6,12].includes(data.months)?data.months:6};
  } catch {return defaults;}
}
export function useLayout(names:string[]) {
  const [layout,setLayout]=useState(()=>readLayout(names));
  const [volatile,setVolatile]=useState(false);
  function change(next:Layout) {
    setLayout(next);
    try {localStorage.setItem(storageKey,JSON.stringify({...next,menuVersion:2}));setVolatile(false);}
    catch {setVolatile(true);}
  }
  return {layout,change,volatile};
}
