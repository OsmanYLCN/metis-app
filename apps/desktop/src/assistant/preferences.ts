import {isPreview} from '../distribution';
import {call,type Page,type Thread} from './client';
import type {TaskOwner} from '../tasks/client';

export type Preferences={provider:'demo'|'openai';withHistory:boolean;includeArchived:boolean};
export const preferencesKey=(owner:TaskOwner)=>'metis-assistant-v1:'+owner.projectRef+':'+owner.userId;
export function preferences(owner:TaskOwner):Preferences{
  try{
    const value=JSON.parse(localStorage.getItem(preferencesKey(owner))||'{}');
    return {provider:!isPreview&&value.provider==='openai'?'openai':'demo',withHistory:value.withHistory===true,includeArchived:value.includeArchived===true};
  }catch{return {provider:'demo',withHistory:false,includeArchived:false}}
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
