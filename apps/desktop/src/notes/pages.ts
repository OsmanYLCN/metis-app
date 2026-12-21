import {ui} from '../ui/language';
import type {Note,NoteRecord} from './client';

export const icons=['','📓','📌','🌿','🎯','💡','📚','🗓️','✈️','💼','🔖','☕'];
export const covers=[ui("Yok","None"),ui("Gece","Night"),ui("Gün batımı","Sunset"),ui("Orman","Forest"),ui("Deniz","Sea"),ui("Lavanta","Lavender")];
export type Page={parent:string;folder:string;icon:string;cover:number};
export const emptyPage:Page={parent:'',folder:'',icon:'',cover:0};
export type PageRow={id:string;title:string;collection:string;meta:string;links:string[]};
export type Item=PageRow&Page;
const marker='\n<!--metis-page-v1:';
export function decode(raw:string):Page|undefined{
 if(!raw.endsWith('-->'))return;
 try{
  const [parent,folder,icon,cover]=JSON.parse(decodeURIComponent(raw.slice(0,-3)));
  if(typeof parent==='string'&&(!parent||/^[a-f0-9]{32}$/.test(parent))&&typeof folder==='string'&&folder.length<=80&&icons.includes(icon)&&Number.isInteger(cover)&&covers[cover])
   return {parent,folder,icon,cover};
 }catch{/* Unknown metadata remains editable text. */}
}
export function unpack(note:Note):Note{
 const pos=note.body.lastIndexOf(marker);
 const page=pos>=0?decode(note.body.slice(pos+marker.length)):undefined;
 return page?{...note,page,body:note.body.slice(0,pos)}:note;
}
export function pack({page,...note}:Note):Note{
 if(!page||!Object.values(page).some(Boolean))return note;
 const data=encodeURIComponent(JSON.stringify([page.parent,page.folder.trim(),page.icon,page.cover])).replaceAll('-','%2D');
 return {...note,body:note.body+marker+data+'-->'};
}
export function unpackRecord(record:NoteRecord):NoteRecord{
 return {...record,payload:unpack(record.payload),history:record.history?.map(v=>({...v,payload:unpack(v.payload)}))};
}
export function indexPages(rows:PageRow[]){
 return rows.map(r=>({...r,...(decode(r.meta)||emptyPage)})).sort((a,b)=>a.title.localeCompare(b.title,'tr'));
}
export function ancestors(pages:Item[],parent:string){
 const map=new Map(pages.map(p=>[p.id,p]));
 const chain:Item[]=[],seen=new Set<string>();
 while(parent&&!seen.has(parent)){
  seen.add(parent);
  const p=map.get(parent);if(!p)break;
  chain.push(p);parent=p.parent;
 }
 return chain.reverse();
}
export function noteLink(id:string,title:string){return '['+title.replaceAll(']','）')+'](metis-note:'+id+')'}
export function headings(body:string){
 let code=false;
 return body.split('\n').flatMap((line,index)=>{
  if(/^\s*\x60{3}/.test(line))code=!code;
  const match=!code&&/^(#{1,6}) (.+)$/.exec(line);
  return match?[{index,title:match[2],depth:match[1].length}]:[];
 });
}
