import {ui} from '../ui/language';
import type {TaskOwner} from '../tasks/client';
import {quickTypes} from '../dashboard/preferences';
import type {Link} from '../work/client';

export const types:Record<string,string>={...quickTypes,finance:ui("Finans","Finance"),practice:ui("Alışkanlık","Habit"),file:ui("Dosya","File"),folder:ui("Klasör","Folder"),automation:ui("Otomasyon","Automation"),assistant:ui("Sohbet","Chat")};
export const routes:Record<string,string>={task:'Tasks',note:'Notes',project:'Projects',goal:'Goals',event:'Calendar',finance:'Finance',practice:'Habits',file:'Files',folder:'Files',automation:'Automations',assistant:'Assistant'};
export type Life='active'|'archived'|'trashed';
export type Row=Link&{title:string;route:string;date:string;tags:string[];pinned:boolean;collection:string;lifecycle:Life;links:Link[]};
export const keyOf=({kind,id}:Link)=>kind+':'+id;
export const routeOf=(r:Link)=>routes[r.kind]+':record:'+r.id+(r.kind==='folder'?':folder':'');
export type Criteria={query:string;kind:string;from:string;to:string};
export const empty:Criteria={query:'',kind:'all',from:'',to:''};
const scope=(owner:TaskOwner)=>'metis-library-v1:'+owner.projectRef+':'+owner.userId;
export const fileKey=(owner:TaskOwner)=>'metis-files-v1:'+owner.projectRef+':'+owner.userId;
export function readLists(key:string){
  try{
    const value=JSON.parse(localStorage.getItem(key)||'{}');
    const ids=(v:unknown)=>Array.isArray(v)?Array.from(new Set(v.filter((id):id is string=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id)))):[];
    return {favorites:ids(value.favorites),recent:ids(value.recent)};
  }catch{return {favorites:[],recent:[]} as {favorites:string[];recent:string[]}}
}
type Preferences={
  stars:string[];pins:string[];recent:string[];links:string[];
  tags:Record<string,string[]>;saved:Criteria[];
};
function validKey(s:unknown):s is string{
  return typeof s==='string'&&/^[a-z]+:[a-f0-9]{32}$/.test(s)&&Object.hasOwn(types,s.split(':')[0]);
}
function validCriteria(c:Criteria){
  return c&&typeof c.query==='string'&&c.query.length<=100&&typeof c.kind==='string'&&(c.kind==='all'||Object.hasOwn(types,c.kind))
   &&[c.from,c.to].every(d=>typeof d==='string'&&(!d||/^\d{4}-\d\d-\d\d$/.test(d)))&&(!c.to||c.from<=c.to);
}
export function preferences(o:TaskOwner):Preferences{
  const p:Preferences={stars:[],pins:[],recent:[],links:[],saved:[],tags:{}};
  try{
    const a=JSON.parse(localStorage.getItem(scope(o))||'{}');
    for(const k of ['stars','pins','recent'] as const)if(Array.isArray(a[k]))p[k]=a[k].filter(validKey);
    if(Array.isArray(a.saved))p.saved=a.saved.filter(validCriteria).slice(0,30);
    if(Array.isArray(a.links))p.links=a.links.filter((s:unknown)=>typeof s==='string'&&s.split('|').length===2&&s.split('|').every(validKey));
    for(const [key,list] of Object.entries(a.tags??{}))if(validKey(key)&&Array.isArray(list))p.tags[key]=list.filter(t=>typeof t==='string'&&t.length<=80);
  }catch{/* Read-only environments still allow browsing. */}
  return p;
}
export function update(o:TaskOwner,fn:(p:Preferences)=>void){
  const p=preferences(o);
  fn(p);
  localStorage.setItem(scope(o),JSON.stringify(p));
  return p;
}
export function keepsHistory(o:TaskOwner){
  try{return localStorage.getItem(scope(o)+':history')!=='off'}catch{return false}
}
export function changeHistory(o:TaskOwner,enabled:boolean){
  localStorage.setItem(scope(o)+':history',enabled?'on':'off');
}
export function clearRecent(o:TaskOwner){
  const files=fileKey(o);
  const remove=(key:string)=>{
    const raw=localStorage.getItem(key);
    if(raw===null)return;
    const value=JSON.parse(raw);
    if(value===null||typeof value!=='object'||Array.isArray(value))throw Error();
    localStorage.setItem(key,JSON.stringify({...value,recent:[]}));
  };
  remove(scope(o));remove(files);
}
export function remember(o:TaskOwner,kind:string,id:string){
  if(!keepsHistory(o))return;
  const key=keyOf({kind,id});
  if(!validKey(key))return;
  try{update(o,p=>{p.recent=[key,...p.recent.filter(k=>k!==key)].slice(0,100)})}catch{/* Opening a record must still work. */}
}
export function visit(o:TaskOwner,path:string){
  const [route,mode,id,detail]=path.split(':');
  if(mode!=='record')return;
  const kind=route==='Files'&&detail==='folder'?'folder':Object.keys(routes).find(k=>routes[k]===route);
  if(kind)remember(o,kind,id);
}
export const pair=(a:string,b:string)=>[a,b].sort().join('|');
export function connections(rows:Row[],pairs:string[]){
  const result=new Map<string,Set<string>>();
  function add(a:string,b:string){
    if(a===b)return;
    if(!result.has(a))result.set(a,new Set());
    result.get(a)!.add(b);
  }
  function join(a:string,b:string){add(a,b);add(b,a)}
  for(const row of rows)for(const target of row.links)join(keyOf(row),keyOf(target));
  for(const link of pairs){const [a,b]=link.split('|');join(a,b)}
  return result;
}
export function tagged(current:string[],label:string,remove:boolean){
  const same=(v:string)=>v.toLocaleLowerCase('tr-TR')===label.toLocaleLowerCase('tr-TR');
  if(remove)return current.filter(v=>!same(v));
  if(current.some(same))return current;
  if(current.length>=20)throw new Error(ui("Etiket sınırına ulaşıldı.","Tag limit reached."));
  return [...current,label];
}
