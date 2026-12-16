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
  dayProgress:'Bugünkü ilerleme', dates:'Yaklaşan tarihler', favorites:'Favoriler',
};
export type Widget = keyof typeof widgets;
export type Theme = 'system'|'dark'|'light';
export const quickTypes={task:'Görev',note:'Not',project:'Proje',goal:'Hedef',event:'Etkinlik'};
export type QuickKind=keyof typeof quickTypes;
export const captureTypes={...quickTypes,expense:'Harcama',reminder:'Hatırlatma',link:'Bağlantı',inbox:'Gelen kutusu'};
export type CaptureKind=keyof typeof captureTypes;
export const isCaptureKind=(s:unknown):s is CaptureKind=>typeof s==='string'&&Object.hasOwn(captureTypes,s);
export const everyday=['Calendar','Tasks','Notes','Habits','Finance','Files'];
export const workAndStudy=['Tasks','Calendar','Notes','Files','Habits'];
const legacyGroups:Record<string,string>={Projects:'Tasks',Goals:'Habits',Analytics:'Finance',Automations:'Settings'};
export const shortcuts={
  'Tasks:new':'Görev ekle','Notes:new':'Not yaz','Projects:new':'Proje oluştur',Calendar:'Takvimi aç',
  'Calendar:new':'Etkinlik ekle','Tasks:board':'Panoyu aç',Finance:'Finans',Habits:'Takip',
  Files:'Dosyalar',Goals:'Hedefler',Notifications:'Bildirimler',Assistant:'Asistan',
};
export type Shortcut=keyof typeof shortcuts;
export type Favorite={kind:QuickKind;id:string};
export const isQuickKind=(s:unknown):s is QuickKind=>typeof s==='string'&&Object.hasOwn(quickTypes,s);
function readFavorites(input:unknown):Favorite[]{
  const result:Favorite[]=[];
  if(Array.isArray(input))for(const item of input){
    if(item&&isQuickKind(item.kind)&&typeof item.id==='string'&&/^[a-f0-9]{32}$/.test(item.id)
      &&!result.some(f=>f.kind===item.kind&&f.id===item.id))result.push({kind:item.kind,id:item.id});
    if(result.length===12)break;
  }
  return result;
}
function line(value:unknown,length:number){
  return typeof value==='string'?value.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu,'').slice(0,length):'';
}
function menuItems(data:{pinned?:unknown;menuVersion?:number},names:string[]) {
  if(!Array.isArray(data.pinned))return everyday;
  const saved=data.pinned.filter((v):v is string=>typeof v==='string');
  if(data.menuVersion!==2){
    if(saved.join()==='Calendar,Tasks,Notes,Projects,Files,Finance,Notifications'||saved.length>8)return everyday;
    if(saved.join()==='Tasks,Calendar,Projects,Notes,Files,Goals,Notifications,Analytics')return workAndStudy;
  }
  const order=saved.map(n=>legacyGroups[n]??n).filter(n=>names.includes(n)&&(everyday.includes(n)||n==='Library'));
  return [...new Set(data.menuVersion===2?order:[...order,...everyday])];
}
export type Layout = {
  initialized:boolean;displayName:string;photo:string;bio:string;salutation:string;timed:boolean;inspire:boolean;
  favorites:Favorite[];actions:Shortcut[];wide:Widget[];
  hideEmpty:boolean;personalGreeting:boolean;pinned:string[]; quick:CaptureKind; showDate:boolean; showShortcuts:boolean;
  scale:100|110|120; reduceMotion:boolean; order:Widget[]; hidden:Widget[]; compact:boolean; start:string; months:3|6|12};
const keys = Object.keys(widgets) as Widget[];
export const defaults:Layout = {hideEmpty:true,personalGreeting:true,order:keys, hidden:['finance','projects'], compact:false, start:'Dashboard', months:6,
  initialized:false,displayName:'',photo:'',bio:'',salutation:'',timed:false,inspire:false,
  favorites:[],actions:['Tasks:new','Notes:new','Projects:new','Calendar'],wide:['metrics'],
  pinned:everyday, quick:'task', showDate:true, showShortcuts:true, scale:100, reduceMotion:false};
const storageKey = 'metis-layout-v1';
export function readLayout(names:string[],scope:string):Layout {
  try {
    const saved=localStorage.getItem(storageKey+':'+scope);
    const data = JSON.parse(saved ?? localStorage.getItem(storageKey) ?? 'null');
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
    // The old device-wide layout is a template only. Never inherit personal fields.
    const personal=saved?data:{};
    const actions=Array.isArray(data.actions)?[...new Set<Shortcut>(data.actions.filter((s:unknown)=>typeof s==='string'&&Object.hasOwn(shortcuts,s)))]:[];
    return {pinned,hideEmpty:data.hideEmpty!==false,personalGreeting:data.personalGreeting!==false, quick:isCaptureKind(data.quick)?data.quick:'task',
      initialized:personal.initialized===true,displayName:line(personal.displayName,40),bio:line(personal.bio,100),
      salutation:line(personal.salutation,70),timed:personal.timed===true,inspire:personal.inspire===true,
      photo:typeof personal.photo==='string'&&personal.photo.length<100000&&/^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(personal.photo)?personal.photo:'',
      favorites:readFavorites(personal.favorites),actions:actions.length?actions:defaults.actions,
      wide:Array.isArray(data.wide)?keys.filter(k=>data.wide.includes(k)):defaults.wide,
      showDate:data.showDate!==false,showShortcuts:data.showShortcuts!==false,
      scale:[110,120].includes(data.scale)?data.scale:100,reduceMotion:data.reduceMotion===true,
      order,hidden:hidden.length===keys.length?defaults.hidden:hidden,
      compact:data.compact===true,start:names.includes(start)?start:'Dashboard',
      months:[3,6,12].includes(data.months)?data.months:6};
  } catch {return defaults;}
}
export function useLayout(names:string[],scope:string) {
  const [layout,setLayout]=useState(()=>readLayout(names,scope));
  const [volatile,setVolatile]=useState(false);
  function change(next:Layout) {
    setLayout(next);
    try {localStorage.setItem(storageKey+':'+scope,JSON.stringify({...next,menuVersion:2}));setVolatile(false);}
    catch {setVolatile(true);}
  }
  return {layout,change,volatile};
}
