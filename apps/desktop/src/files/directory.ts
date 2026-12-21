import {ui} from '../ui/language';
import {useCallback,useEffect,useState} from 'react';
import type {TaskOwner} from '../tasks/client';
import {call} from './client';

export type Ref={kind:string;id:string;title:string};
export type Item={kind:'person'|'link'|'document';title:string;id:string;digest:string;person:string;
  phone:string;email:string;notes:string;birthday:string;address:string;category:string;previous:string;due:string;
  links:Ref[];ocr:string;favorite:boolean;read:boolean};
export function blank(kind:Item['kind'],id=crypto.randomUUID().replaceAll('-',''),title=''):Item{
  return {id,kind,title,digest:'',person:'',phone:'',email:'',notes:'',birthday:'',address:'',category:'',previous:'',due:'',links:[],ocr:'',favorite:false,read:false};
}
export function address(input:string){
  const raw=input.trim();
  if(!raw||raw.includes('\\')||/[\s]/.test(raw))return '';
  try{
    const u=new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw)?raw:'https://'+raw);
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.href.length>4096)return '';
    return u.href;
  }catch{return ''}
}
export function reminders(items:Item[],today:string,until:string){
  const year=+today.slice(0,4);
  return items.flatMap(item=>{
    const events:{item:Item;date:string;label:string}[]=[];
    if(item.due&&item.due<=until)events.push({item,date:item.due,label:item.kind==='document'?ui("Belge süresi","Document expiry"):ui("Hatırlatma","Reminder")});
    if(item.birthday){
      for(const y of [year,year+1]){
        const date=y+item.birthday.slice(4);
        const actual=date.endsWith('02-29')&&new Date(date+'T12:00:00').getDate()!==29?y+'-02-28':date;
        if(actual>=today&&actual<=until)events.push({item,date:actual,label:ui("Doğum günü","Birthday")});
      }
    }
    return events;
  }).sort((a,b)=>a.date.localeCompare(b.date));
}
export function useDirectory(owner:TaskOwner){
  const [items,set]=useState<Item[]>([]),[error,fail]=useState(''),[revision,bump]=useState(0);
  useEffect(()=>{
    let live=true;
    const update=()=>bump(n=>n+1);
    window.addEventListener('metis-directory',update);
    call<Item[]>('directory_items',owner,{id:'',digest:'',payload:null}).then(rows=>{
      if(live&&Array.isArray(rows)){set(rows);fail('')}
    }).catch(()=>{if(live)fail(ui("Rehber ve belge ayrıntıları okunamadı.","Could not load contact and document details."))});
    return ()=>{live=false;window.removeEventListener('metis-directory',update)};
  },[owner.projectRef,owner.userId,revision]);
  const save=useCallback(async(item:Item,remove=false)=>{
    const rows=await call<Item[]>('directory_items',owner,{id:item.id,digest:item.digest,payload:remove?null:item});
    set(rows);window.dispatchEvent(new Event('metis-directory'));
    return rows.find(r=>r.id===item.id);
  },[owner.projectRef,owner.userId]);
  return {items,save,error};
}
export function openRecord(r:Ref){
  window.dispatchEvent(new CustomEvent('metis-open-record',{detail:{kind:r.kind,id:r.id}}));
}
