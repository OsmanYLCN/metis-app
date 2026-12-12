import { useState } from 'react';

export const widgets = {
  metrics: 'Günün özeti', today: 'Bugünün planı', upcoming: 'Sıradaki işler',
  habits: 'Alışkanlıklar ve rutinler', reminders: 'Hatırlatmalar',
  notes: 'Sabit notlar', goals: 'Öncelikli hedefler', overdue: 'Geciken görevler',
  projects: 'Aktif projeler', finance: 'Aylık finans özeti',
};
export type Widget = keyof typeof widgets;
export type Theme = 'system'|'dark'|'light';
export const quickTypes={task:'Görev',note:'Not',project:'Proje',goal:'Hedef',event:'Etkinlik'};
export type QuickKind=keyof typeof quickTypes;
export const everyday=['Calendar','Tasks','Notes','Projects','Files','Finance','Notifications'];
export const workAndStudy=['Tasks','Calendar','Projects','Notes','Files','Goals','Notifications','Analytics'];
export type Layout = {
  pinned:string[]; quick:QuickKind; showDate:boolean; showShortcuts:boolean;
  scale:100|110|120; reduceMotion:boolean; order:Widget[]; hidden:Widget[]; compact:boolean; start:string; months:3|6|12};
const keys = Object.keys(widgets) as Widget[];
export const defaults:Layout = {order:keys, hidden:['finance','projects'], compact:false, start:'Dashboard', months:6,
  pinned:everyday, quick:'task', showDate:true, showShortcuts:true, scale:100, reduceMotion:false};
const storageKey = 'metis-layout-v1';
export function readLayout(names:string[]):Layout {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!data || !Array.isArray(data.order) || !Array.isArray(data.hidden)) return defaults;
    const order = [...new Set<Widget>([...data.order.filter((k:Widget)=>keys.includes(k)), ...keys])];
    const hidden = keys.filter(k=>data.hidden.includes(k));
    const pinned=Array.isArray(data.pinned)
      ? [...new Set<string>(data.pinned.filter((name:string)=>names.includes(name)&&name!=='Dashboard'&&name!=='Settings'))]
      : everyday;
    return {pinned, quick:typeof data.quick==='string'&&Object.hasOwn(quickTypes,data.quick)?data.quick:'task',
      showDate:data.showDate!==false,showShortcuts:data.showShortcuts!==false,
      scale:[110,120].includes(data.scale)?data.scale:100,reduceMotion:data.reduceMotion===true,
      order,hidden:hidden.length===keys.length?defaults.hidden:hidden,
      compact:data.compact===true,start:names.includes(data.start)?data.start:'Dashboard',
      months:[3,6,12].includes(data.months)?data.months:6};
  } catch {return defaults;}
}
export function useLayout(names:string[]) {
  const [layout,setLayout]=useState(()=>readLayout(names));
  const [volatile,setVolatile]=useState(false);
  function change(next:Layout) {
    setLayout(next);
    try {localStorage.setItem(storageKey,JSON.stringify(next));setVolatile(false);}
    catch {setVolatile(true);}
  }
  return {layout,change,volatile};
}
