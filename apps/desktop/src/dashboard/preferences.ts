import { useState } from 'react';

export const widgets = {
  metrics: 'Günün özeti', today: 'Bugünün planı', upcoming: 'Sıradaki işler',
  habits: 'Alışkanlıklar ve rutinler', reminders: 'Hatırlatmalar',
  notes: 'Sabit notlar', goals: 'Öncelikli hedefler', overdue: 'Geciken görevler',
  projects: 'Aktif projeler', finance: 'Aylık finans özeti',
};
export type Widget = keyof typeof widgets;
export type Theme = 'system'|'dark'|'light';
export type Layout = {order:Widget[]; hidden:Widget[]; compact:boolean; start:string; months:3|6|12};
const keys = Object.keys(widgets) as Widget[];
export const defaults:Layout = {order:keys, hidden:['finance','projects'], compact:false, start:'Dashboard', months:6};
const storageKey = 'metis-layout-v1';
export function readLayout(names:string[]):Layout {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!data || !Array.isArray(data.order) || !Array.isArray(data.hidden)) return defaults;
    const order = [...new Set<Widget>([...data.order.filter((k:Widget)=>keys.includes(k)), ...keys])];
    const hidden = keys.filter(k=>data.hidden.includes(k));
    return {order,hidden:hidden.length===keys.length?defaults.hidden:hidden,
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
