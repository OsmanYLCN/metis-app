import {ui} from '../ui/language';
import {useEffect,useState} from 'react';
import {ArrowUpRight,Paperclip} from 'lucide-react';
import {call,type FileRecord} from '../files/client';
import {FilePreview} from '../files/FilePreview';
import {openRecord} from '../work/client';
import {safeLink} from '../search/captureText';
import type {TaskOwner} from '../tasks/client';

export function Media({owner,id,title,image}:{owner:TaskOwner;id:string;title:string;image:boolean}){
 const [record,setRecord]=useState<FileRecord|null>();
 useEffect(()=>{
  let live=true;
  call<FileRecord>('files_get',owner,{kind:'file',id}).then(r=>{
   if(live)setRecord(r?.payload.lifecycle==='active'?r:null);
  }).catch(()=>{if(live)setRecord(null)});
  return()=>{live=false};
 },[owner.userId,owner.projectRef,id]);
 return <div className="note-media">
  {image&&record&&'chunks' in record.payload&&/\.(png|gif|jpe?g|webp)$/i.test(record.payload.title)&&<FilePreview key={id} owner={owner} id={id} file={record.payload}/>}
  <button type="button" className="text-button" onClick={()=>openRecord({kind:'file',id})}><Paperclip size={15}/>{record?.payload.title??title}<ArrowUpRight size={14}/></button>
  {record===null&&<small>{ui("Dosya bu cihazda bulunamadı.","File not found on this device.")}</small>}
 </div>
}

export function LinkPreview({url,title}:{url:string;title?:string}){
 const address=safeLink(url);
 const [failed,setFailed]=useState(false);
 if(!address)return <span>{url}</span>;
 const target=new URL(address);
 return <div className="note-link-view">
  <button type="button" title={address} onClick={async()=>{
   try{await window.__TAURI__!.core.invoke('open_bookmark',{address})}catch{setFailed(true)}
  }}><span><strong>{title||target.hostname}</strong><small>{title?target.hostname:decodePath(target.pathname)}</small></span><ArrowUpRight size={16}/></button>
  {failed&&<small>{ui("Tarayıcı açılamadı.","Could not open browser.")} {address}</small>}
 </div>
}
function decodePath(path:string){try{return decodeURIComponent(path)}catch{return path}}
