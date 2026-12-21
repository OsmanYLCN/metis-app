import {ui} from '../ui/language';
import {useEffect,useRef,useState} from 'react';
import {FilePlus2,X} from 'lucide-react';
import {call,type FilePage,type FileRecord} from '../files/client';
import type {TaskOwner} from '../tasks/client';
import {fileMarkup} from './blocks';
import {safeLink} from '../search/captureText';

type Insert='image'|'file'|'url';
const imageName=(name:string)=>/\.(png|gif|jpe?g|webp)$/i.test(name);
export function InsertDialog({owner,kind,accept,cancel}:{owner:TaskOwner;kind:Insert;accept:(raw:string)=>void;cancel:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [query,setQuery]=useState(''),[label,setLabel]=useState(''),[error,setError]=useState('');
 const [page,setPage]=useState<FilePage>(),[offset,setOffset]=useState(0),[busy,setBusy]=useState(false);
 const url=kind==='url',image=kind==='image';
 useEffect(()=>{const el=dialog.current!;el.showModal();return()=>el.close()},[]);
 useEffect(()=>{
  if(url)return;
  let live=true;
  const timer=setTimeout(()=>call<FilePage>('files_list',owner,{folder:'all',note:'',query,offset,trashed:false,orderedIds:null,options:null})
   .then(p=>{if(live)setPage(p)}).catch(()=>{if(live)setError(ui("Dosya listesi açılamadı.","Could not open file list."))}),180);
  return()=>{live=false;clearTimeout(timer)};
 },[owner.userId,owner.projectRef,query,offset,url]);
 const files=page?.items.filter(r=>r.kind==='file'&&(!image||imageName(r.payload.title)));
 function pick(r:FileRecord){
  if(image&&!imageName(r.payload.title)){setError(ui("Dosya kütüphaneye eklendi. Önizleme için JPG, PNG, GIF veya WebP seç.","File added to library. Choose JPG, PNG, GIF or WebP for a preview."));return}
  accept(fileMarkup(r.id,r.payload.title,image));
 }
 async function browse(){
  setBusy(true);
  try{
   const record=await call<FileRecord|null>('files_import',owner,{folder:null,note:null});
   if(record)pick(record);
  }catch(e){setError((e as Error).message)}
  finally{setBusy(false)}
 }
 function link(){
  const address=safeLink(query.trim());
  if(!address){setError(ui("Geçerli bir http veya https adresi gir.","Enter a valid HTTP or HTTPS address."));return}
  accept(label.trim()?'['+label.trim().replaceAll(']','')+']('+address+')':address);
 }
 return <dialog className="note-insert" ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)cancel()}}
  onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter'&&e.target instanceof HTMLInputElement){e.preventDefault();if(url)link()}}}>
  <header><strong>{url?ui("Bağlantı önizlemesi","Link preview"):image?ui("Görsel ekle","Add image"):ui("Dosya ekle","Add file")}</strong>
   <button type="button" disabled={busy} className="icon-button" aria-label={ui("Kapat","Close")} onClick={cancel}><X size={16}/></button></header>
  <input autoFocus maxLength={url?2048:100} placeholder={url?'https://':ui("Dosyalarda ara","Search files")} aria-label={url?ui("Web adresi","Web address"):ui("Dosyalarda ara","Search files")} value={query} onChange={e=>{setPage(undefined);setOffset(0);setQuery(e.target.value);setError('')}}/>
  {url?<><input placeholder={ui("Başlık (isteğe bağlı)","Title (optional)")} value={label} onChange={e=>setLabel(e.target.value)}/>
  <button type="button" className="primary-button" onClick={link}>{ui("Ekle","Add")}</button></>:<>
   <button type="button" disabled={busy} className="text-button" onClick={browse}><FilePlus2 size={16}/>{ui("Bilgisayardan içe aktar","Import from computer")}</button>
   <small>{ui("İçe aktarılan dosya Dosyalar’da saklanır. Bloku kaldırırsan dosya korunur.","Imported files remain in Files after removing the block.")}</small>
   <div>{files?.map(r=><button type="button" key={r.id} disabled={busy} className="text-button" onClick={()=>pick(r)}>{r.payload.title}</button>)}
   {files?.length===0&&<p>{ui("Bu sayfada uygun dosya yok.","No suitable files on this page.")}</p>}</div>
   {!!offset&&<button className="text-button" type="button" onClick={()=>setOffset(Math.max(0,offset-50))}>{ui("Önceki","Previous")}</button>}
   {page?.hasMore&&<button className="text-button" type="button" onClick={()=>setOffset(offset+50)}>{ui("Sonraki","Next")}</button>}
  </>}
  {error&&<p role="alert">{error}</p>}
 </dialog>
}

export function TableEditor({raw,change}:{raw:string;change:(raw:string)=>void}){
 const rows=raw.split('\n').map(line=>line.trim().replace(/^\||\|$/g,'').split('|').map(v=>v.replace(/^ | $/g,'')));
 const width=Math.max(...rows.map(r=>r.length));
 function save(){
  change(rows.map((r,i)=>'| '+Array.from({length:width},(_,j)=>r[j]??(i===1?'---':'')).join(' | ')+' |').join('\n'));
 }
 return <div className="block-table"><table><tbody>{rows.map((row,i)=>i===1?null:
  <tr key={i}>{Array.from({length:width},(_,j)=><td key={j}><input aria-label={(i?ui("Satır ","Row ")+(i-1):ui("Başlık","Title"))+ui(" sütun "," columns ")+(j+1)}
   value={row[j]??''} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}
   onChange={e=>{row[j]=e.target.value.replaceAll('|','｜');save()}}/></td>)}</tr>)}</tbody></table>
 <button type="button" className="text-button" onClick={()=>{rows.push([]);save()}}>{ui("+ Satır","+ Row")}</button>
 <button type="button" className="text-button" onClick={()=>change(raw.split('\n').map((line,i)=>line+(line.endsWith('|')?'':' |')+(i===1?' --- |':'  |')).join('\n'))}>{ui("+ Sütun","+ Column")}</button>
 </div>
}
