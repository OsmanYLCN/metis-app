import {ui} from '../ui/language';
import {useEffect,useRef,useState} from 'react';
import {File, FileArchive, FileImage, FileSpreadsheet, FileText, FileVideo, Folder} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {call,type FileRecord,type FileInfo} from './client';

const icons = {folder:Folder,document:FileText,archive:FileArchive,sheet:FileSpreadsheet,image:FileImage,media:FileVideo,other:File};
export function FileGlyph({record}:{record:FileRecord}) {
  const category=record.kind==='folder'?'folder':record.category??'other';
  const Icon=icons[category]||File;
  return <Icon className="library-symbol" data-category={category} size={21} strokeWidth={1.6} aria-hidden/>;
}

const images = new Map([['jpg','jpeg'],['jpeg','jpeg'],['png','png'],['gif','gif'],['webp','webp']]);
const texts = new Set(['txt','md','csv','tsv','log','json']);
type Preview = {image?:string;text?:string;error?:string;truncated?:boolean};

// Only read local, hash-checked chunks. Text is rendered literally, including Markdown.
async function preview(owner:TaskOwner,id:string,p:FileInfo,signal:AbortSignal):Promise<Preview> {
  const ext=p.title.split('.').pop()?.toLowerCase()||'';
  const format=images.get(ext);
  if(!p.title.includes('.')||(!format&&!texts.has(ext))||!p.bytes)return {};
  if(format&&p.bytes>4*1024*1024)return {error:ui("Görsel önizleme sınırı 4 MB. Dosyayı dışa aktarabilirsin.","Image preview limit is 4 MB. You can export the file.")};
  const bytes=new Uint8Array(format?p.bytes:Math.min(p.bytes,65536));
  let offset=0;
  for(let part=0;offset<bytes.length&&part<p.chunks.length;part++) {
    const hex=await call<string>('files_chunk',owner,{id,part,content:null});
    if(signal.aborted)return {};
    for(let i=0;i<hex.length&&offset<bytes.length;i+=2)bytes[offset++]=parseInt(hex.slice(i,i+2),16);
  }
  if(offset!==bytes.length)throw new Error();
  if(!format){
    const truncated=bytes.length<p.bytes;
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes,{stream:truncated});
    if(text.includes('\0'))throw new Error();
    return {text,truncated};
  }
  const image=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=reject;
    reader.readAsDataURL(new Blob([bytes],{type:'image/'+format}));
  });
  return {image};
}
export function FilePreview({owner,id,file}:{owner:TaskOwner;id:string;file:FileInfo}) {
  const [result,setResult]=useState<Preview|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    setResult(null);
    preview(owner,id,file,controller.signal).catch(()=>({error:ui("Bu dosya önizlenemiyor.","No preview available.")})).then(value=>{
      if(!controller.signal.aborted)setResult(value);
    });
    return ()=>controller.abort();
  },[owner.projectRef,owner.userId,id,file]);
  if(!result)return <small role="status">{ui("Önizleme hazırlanıyor…","Preparing preview…")}</small>;
  if(result.error)return <small>{result.error}</small>;
  if(result.image)return <img className="library-image" alt={file.title} src={result.image}
    onError={()=>setResult({error:ui("Görsel önizlenemiyor.","Cannot preview image.")})}/>;
  if(result.text)return <div><pre className="library-text" tabIndex={0}>{result.text}</pre>
    {result.truncated&&<small>{ui("Yalnızca metnin başlangıcı gösteriliyor.","Only the beginning of the text is shown.")}</small>}</div>;
  return null;
}

export function Thumbnail({owner,record}:{owner:TaskOwner;record:FileRecord}){
  const holder=useRef<HTMLSpanElement>(null);
  const [url,set]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(e=>e.isIntersecting))return;
      observer.disconnect();
      preview(owner,record.id,record.payload as FileInfo,controller.signal).then(p=>{
        if(!controller.signal.aborted&&p.image)set(p.image);
      }).catch(()=>{});
    });
    observer.observe(holder.current!);
    return ()=>{observer.disconnect();controller.abort()};
  },[owner.projectRef,owner.userId,record.id]);
  return <span ref={holder} className="file-thumb">{url?<img alt="" src={url} onError={()=>set('')}/>:<FileGlyph record={record}/>}</span>
}
