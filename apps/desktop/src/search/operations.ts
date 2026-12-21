import {ui} from '../ui/language';
import {getTask,setTaskPlanning,type TaskOwner} from '../tasks/client';
import {getWork,saveWork,names} from '../work/client';
import {call as notes,type NoteRecord} from '../notes/client';
import {call as files,type FileRecord} from '../files/client';
import {call as automation,changed,type Page} from '../automations/client';
import type {Thread} from '../assistant/client';
import {invokeLocal} from '../storage/localCommit';
import {keyOf,pair,tagged,update,type Row,type Life} from './library';

export type Edit={type:'tag'|'untag'|'move';value:string}|{type:'life';value:Life}|{type:'pin';value:boolean};
const work=(r:Row)=>r.kind==='task'||r.kind==='project';
const file=(r:Row)=>r.kind==='file'||r.kind==='folder';
export const canArchive=(r:Row)=>work(r)||r.kind==='note'||r.kind==='assistant';
export const canTrash=(r:Row)=>work(r)||r.kind==='note'||file(r)||r.kind==='automation';
export function destination(rows:Row[]){
  if(!rows.length)return '';
  if(rows.every(r=>r.kind==='note'))return ui("Koleksiyon","Collection");
  if(rows.every(r=>r.kind==='task'))return ui("Proje","Project");
  if(rows.every(file))return ui("Klasör","Folder");
  return '';
}
function check(row:Row,life:string){
  if(row.lifecycle!==life)throw new Error(ui("Kayıt değişti. Listeyi yenile.","Record changed. Refresh."));
}

// Read the latest payload before each edit. Native saves still enforce digest checks.
export async function modify(owner:TaskOwner,row:Row,edit:Edit){
  const {id,kind}=row;
  const key=keyOf(row);
  const tag=(tags:string[])=>edit.type==='tag'||edit.type==='untag'?tagged(tags,edit.value,edit.type==='untag'):tags;
  if(edit.type==='life'&&(edit.value==='archived'&&!canArchive(row)||edit.value==='trashed'&&!canTrash(row)))throw new Error();
  if(edit.type==='pin'&&kind!=='note'){
    update(owner,p=>{p.pins=p.pins.filter(k=>k!==key);if(edit.value)p.pins.unshift(key)});
    return;
  }
  if(kind==='note'){
    const {digest,payload}=await notes<NoteRecord>('notes_get',owner,{id});
    const lib=payload.library;
    check(row,lib.lifecycle);
    await notes('notes_save',owner,{id,digest,payload:{...payload,pinned:edit.type==='pin'?edit.value:payload.pinned,
      library:{...lib,tags:tag(lib.tags),collection:edit.type==='move'?edit.value:lib.collection,lifecycle:edit.type==='life'?edit.value:lib.lifecycle}}});
    return;
  }
  if(kind==='task'||kind==='project'){
    const {digest,work}=await getWork(owner,kind,id);
    check(row,work.lifecycle);
    if(edit.type==='move'){
      if(kind!=='task'||work.lifecycle!=='active')throw new Error();
      const task=await getTask(owner,id);
      await setTaskPlanning(owner,id,edit.value||null,task.dueDate,task.priority);
    }else{
      await saveWork(owner,kind,id,digest,{...work,labels:tag(work.labels),lifecycle:edit.type==='life'?edit.value:work.lifecycle});
    }
    return;
  }
  if(edit.type==='tag'||edit.type==='untag'){
    update(owner,p=>{p.tags[key]=tag(p.tags[key]??[])});
    return;
  }
  if(kind==='file'||kind==='folder'){
    const r=await files<FileRecord>('files_get',owner,{kind,id});
    check(row,r.payload.lifecycle);
    const field=kind==='file'?'folderId':'parentId';
    const delta=edit.type==='move'?{[field]:edit.value||null}:{lifecycle:edit.value};
    await files('files_save',owner,{kind,id,digest:r.digest,payload:{...r.payload,...delta}});
    return;
  }
  if(kind==='automation'&&edit.type==='life'){
    const r=(await automation<Page>('automations_list',owner,{offset:0})).rules.find(r=>r.id===id);
    if(!r)throw new Error();
    check(row,r.payload.lifecycle);
    await automation('automations_save',owner,{id,digest:r.digest,payload:{...r.payload,lifecycle:edit.value,enabled:false}});
    changed();
    return;
  }
  if(kind==='assistant'&&edit.type==='life'){
    const r=await invokeLocal('assistant_get',{owner,id}) as Thread;
    check(row,r.payload.archived?'archived':'active');
    await invokeLocal('assistant_update',{owner,id,title:r.payload.title,digest:r.digest,archived:edit.value==='archived'});
    return;
  }
  throw new Error();
}

export function hasLink(a:Row,b:Row){return a.links.some(l=>keyOf(l)===keyOf(b))}
export async function connectRecords(owner:TaskOwner,a:Row,b:Row,remove:boolean){
  if(keyOf(a)===keyOf(b)||a.lifecycle!=='active'||b.lifecycle!=='active')throw new Error();
  const edge=pair(keyOf(a),keyOf(b));
  const candidates=[[a,b],[b,a]].filter(([source,target])=>work(source)&&Object.hasOwn(names,target.kind));
  const native=remove?candidates.filter(([s,t])=>hasLink(s,t)):candidates.slice(0,1);
  for(const [source,target] of native){
    const kind=source.kind;
    if(kind!=='task'&&kind!=='project')continue;
    const {digest,work}=await getWork(owner,kind,source.id);
    check(source,work.lifecycle);
    const links=work.links.filter(l=>keyOf(l)!==keyOf(target));
    if(!remove)links.push({kind:target.kind,id:target.id});
    await saveWork(owner,kind,source.id,digest,{...work,links});
  }
  if(!native.length)update(owner,p=>{
    p.links=p.links.filter(k=>k!==edge);
    if(!remove)p.links.push(edge);
  });
}
