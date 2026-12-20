import {ui} from '../ui/language';
import type {Provider} from './device';
import {isPreview} from '../distribution';
import {call,type Page,type Thread} from './client';
import type {TaskOwner} from '../tasks/client';

export const permissions={task:ui('Görevler','Tasks'),note:ui('Notlar','Notes'),project:ui('Projeler','Projects'),event:ui('Takvim','Calendar'),goal:ui('Hedefler','Goals'),file:ui('Belge metni','Document text'),week:ui('Haftalık takip özeti','Weekly tracking summary'),finance:ui('Aylık finans özeti','Monthly finance summary')};
export type Access=keyof typeof permissions;
export type Preferences={provider:Provider;withHistory:boolean;hideHistory:boolean;includeArchived:boolean;personal:string;ollama:string;allow:Access[]};
const defaults:Preferences={provider:'demo',hideHistory:false,withHistory:false,includeArchived:false,personal:'',ollama:'',allow:['task','note','project','event','goal']};
export const preferencesKey=(owner:TaskOwner)=>'metis-assistant-v1:'+owner.projectRef+':'+owner.userId;
export function preferences(owner:TaskOwner):Preferences{
  try{
    const value=JSON.parse(localStorage.getItem(preferencesKey(owner))||'{}');
    return {provider:!isPreview&&['openai','personal','ollama'].includes(value.provider)?value.provider:'demo',
      personal:typeof value.personal==='string'?value.personal:'',ollama:typeof value.ollama==='string'?value.ollama:'',
      allow:Array.isArray(value.allow)?(Object.keys(permissions) as Access[]).filter(k=>value.allow.includes(k)):defaults.allow,hideHistory:value.hideHistory===true,withHistory:value.hideHistory!==true&&value.withHistory===true,includeArchived:value.includeArchived===true};
  }catch{return defaults}
}

// Storage segments are ordered newest first. Never use a search hit as the write target.
export async function historyIndex(owner:TaskOwner,archived=false){
  const ids:string[]=[];
  for(let offset=0;offset<200;offset+=50){
    const page=await call<Page>('assistant_list',owner,{archived,offset});
    ids.push(...page.items.filter(item=>item.turns>0).map(item=>item.id));
    if(!page.hasMore)break;
  }
  return ids;
}
export function readSegment(owner:TaskOwner,id:string){
  return call<Thread>('assistant_get',owner,{id});
}
