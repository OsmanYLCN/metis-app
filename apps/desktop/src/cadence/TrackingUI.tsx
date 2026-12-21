import {ui} from '../ui/language';
import {useEffect,useRef,type ReactNode} from 'react';
import {ChevronLeft,ChevronRight,X} from 'lucide-react';
import './tracking.css';

export function TrackingDialog({title,close,disabled,children}:{
  title:string;close:()=>void;disabled:boolean;children:ReactNode;
}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const modal=ref.current!;
    modal.showModal();
    modal.querySelector<HTMLInputElement>('input[data-title]')?.focus();
    return ()=>modal.close();
  },[]);
  return <dialog className="track-dialog" ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();if(!disabled)close()}}>
    <header><h2>{title}</h2><button className="tr-icon" disabled={disabled} onClick={close} aria-label={ui("Kapat","Close")}><X size={18}/></button></header>
    {children}
  </dialog>
}

export function Pages({offset,total,size=50,change,disabled}:{
  offset:number;total:number;size?:number;change:(n:number)=>void;disabled:boolean
}){
  if(!offset&&total<=size)return null;
  return <div className="tr-line tr-pages">
    <button className="tr-icon" aria-label={ui("Önceki sayfa","Previous page")} disabled={disabled||!offset} onClick={()=>change(Math.max(0,offset-size))}><ChevronLeft size={16}/></button>
    <span>{offset+1}–{Math.min(offset+size,total)} / {total}</span>
    <button className="tr-icon" aria-label={ui("Sonraki sayfa","Next page")} disabled={disabled||offset+size>=total} onClick={()=>change(offset+size)}><ChevronRight size={16}/></button>
  </div>
}

export function Meter({value,total=100}:{value:number;total?:number}){
  return <span className="tr-meter" aria-hidden="true"><i style={{width:(total?Math.min(100,100*value/total):0)+'%'}}/></span>
}
