import {ui} from '../ui/language';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {isPreview} from '../distribution';
import type {TaskOwner} from '../tasks/client';
import {confirmAction} from '../ui/Interactions';
import {call,transfer,type FilePage,type FileInfo} from './client';
type Props={owner:TaskOwner;run:(fn:()=>Promise<void>)=>Promise<void>;message:(s:string)=>void;change:()=>void};
function useStop(){
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  return active;
}
export function DropZone({folder,disabled,owner,run,message,change}:Props&{folder:string;disabled:boolean}){
  const [hover,set]=useState(false),[count,progress]=useState('');
  const active=useStop();
  async function ingest(files:File[]){
    if(!files.length||disabled)return;
    await run(async()=>{
      if(files.length>50)throw Error(ui("Bir seferde en fazla 50 dosya ekle.","Add up to 50 files at once."));
      const controller=new AbortController();active.current=controller;
      let done=0;
      const skipped:string[]=[];
      for(const file of files){
        if(controller.signal.aborted)break;
        progress(file.name);
        if(file.size>20*1024*1024){skipped.push(file.name);continue}
        try{
          const content=await new Promise<string>((resolve,reject)=>{
            const reader=new FileReader();
            reader.onload=()=>resolve(String(reader.result).split(',')[1]);
            reader.onerror=reject;reader.readAsDataURL(file);
          });
          if(controller.signal.aborted)break;
          await call('file_drop',owner,{title:file.name,content,folder:folder==='all'||!folder?null:folder,note:null});
          done++;
        }catch{skipped.push(file.name)}
      }
      progress('');active.current=null;
      if(done)change();
      message(done+' dosya eklendi.'+(skipped.length?ui(" Eklenemedi · "," Could not add · ")+skipped.slice(0,5).join(', '):'')+(controller.signal.aborted?' Durduruldu.':''));
    });
  }
  return <div className={'drop-zone'+(hover?' hovering':'')} onDragOver={e=>{e.preventDefault();if(!disabled)set(true)}}
    onDragLeave={()=>set(false)} onDrop={e=>{e.preventDefault();set(false);void ingest(Array.from(e.dataTransfer.files))}}>
    {count?<>{count} <button className="text-button" onClick={()=>active.current?.abort()}>{ui("Durdur","Stop")}</button></>:
      <label>{ui("Dosyaları buraya bırak veya","Drop files here or")} <u>{ui("birden fazla seç","select multiple")}</u> {ui("· en fazla 20 MB / dosya","· up to 20 MB per file")}
        <input type="file" multiple disabled={disabled} onChange={e=>{void ingest(Array.from(e.target.files??[]));e.target.value=''}}/></label>}
  </div>
}
type Batch=Props&{checked:string[];check:(ids:string[])=>void;choosing:boolean;choose:(v:boolean)=>void;trashed:boolean;
  data:FilePage;locations:ReactNode;busy:boolean};
export function BatchTools({owner,data,locations,busy,checked,check,choose,choosing,trashed,run,message,change}:Batch){
  const [target,setTarget]=useState(''),[step,progress]=useState('');
  const active=useStop();
  const files=data.items.filter(r=>r.kind==='file'),selected=files.filter(r=>checked.includes(r.id));
  if(!files.length&&!choosing)return null;
  async function apply(action:'move'|'trash'|'up'|'down'){
    if(!selected.length||busy)return;
    if(action==='trash'&&!trashed&&!await confirmAction(selected.length+ui(" dosya çöp kutusuna taşınsın mı?"," files to trash?"),ui("Taşı","Move")))return;
    if(action==='up'&&!await confirmAction(selected.length+ui(" dosyanın içeriği buluta yüklensin mi?"," files to upload to the cloud?"),ui("Yükle","Upload")))return;
    await run(async()=>{
      const controller=new AbortController();active.current=controller;
      const done=new Set<string>();let reason='';
      for(const r of selected){
        if(controller.signal.aborted)break;
        const p=r.payload as FileInfo;
        progress((done.size+1)+' / '+selected.length+' · '+p.title);
        try{
          if(action==='up'||action==='down'){
            if(action==='down'&&r.parts.length===p.chunks.length)await call('files_verify',owner,{id:r.id});
            else await transfer(owner,r.id,action,controller.signal,()=>{});
          }else await call('files_save',owner,{kind:'file',id:r.id,digest:r.digest,payload:action==='move'?{...p,folderId:target||null}:{...p,lifecycle:trashed?'active':'trashed'}});
          done.add(r.id);
        }catch(e){reason=(e as Error).message;break}
      }
      active.current=null;progress('');
      check(checked.filter(id=>!done.has(id)));
      if(done.size)change();
      if(done.size===selected.length)choose(false);
      message(done.size+' / '+selected.length+ui(" tamamlandı. "," completed. ")+reason);
    });
  }
  return <div className="dir-tools file-batch">
    {step?<>{step}<button className="text-button" onClick={()=>active.current?.abort()}>{ui("Durdur","Stop")}</button></>:<>
      <button className="text-button" disabled={busy} onClick={()=>{choose(!choosing);check([])}}>{choosing?ui("Vazgeç","Cancel"):ui("Toplu işlemler","Bulk actions")}</button>
      {choosing&&<>
        <button className="text-button" onClick={()=>check(files.map(r=>r.id))}>{ui("Sayfadakileri seç (","Select page (")}{selected.length})</button>
        {!!selected.length&&<>
          {!trashed&&<><select aria-label={ui("Hedef klasör","Destination folder")} value={target} onChange={e=>setTarget(e.target.value)}>{locations}</select>
            <button className="text-button" disabled={busy} onClick={()=>apply('move')}>{ui("Taşı","Move")}</button>
            {!isPreview&&<><button className="text-button" disabled={busy} onClick={()=>apply('down')}>{ui("Çevrimdışı kullan","Keep offline")}</button>
              <button className="text-button" disabled={busy} onClick={()=>apply('up')}>{ui("Buluta yükle","Upload to cloud")}</button></>}</>}
          <button className="text-button" disabled={busy} onClick={()=>apply('trash')}>{trashed?ui("Geri yükle","Restore"):ui("Çöpe taşı","Move to trash")}</button>
        </>}
      </>}
    </>}
  </div>
}
