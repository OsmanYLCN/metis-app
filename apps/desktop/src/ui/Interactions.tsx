import {ui} from '../ui/language';
import {useEffect, useLayoutEffect, useRef, useState, type ReactNode, type MouseEvent, type KeyboardEvent} from 'react';
import {CircleAlert, CheckCircle2, X, type LucideIcon} from 'lucide-react';

type Close = () => void;
type Popup = {
  label:string;
  kind:'menu'|'confirm'|'picker';
  anchor?:DOMRect;
  content:(close:Close)=>ReactNode;
  cancel?:Close;
};
type Notice = {text:string; error?:boolean; undo?:()=>void|Promise<void>};

export function showPopup(popup:Popup) {
  document.dispatchEvent(new CustomEvent('metis-popup',{detail:popup}));
}

export function confirmAction(message:string,accept=ui("Devam et","Continue")):Promise<boolean> {
  return new Promise(resolve=>showPopup({
    label:ui("İşlemi onayla","Confirm action"), kind:'confirm', cancel:()=>resolve(false),
    content:close=><>
      <h2>{ui("İşlemi onayla","Confirm action")}</h2><p>{message}</p>
      <footer><button type="button" className="secondary-button" onClick={close}>{ui("İptal","Cancel")}</button>
        <button type="button" className="primary-button" onClick={()=>{resolve(true);close()}}>{accept}</button></footer>
    </>
  }));
}

export function notifyError(text:string){
  document.dispatchEvent(new CustomEvent<Notice>('metis-notice',{detail:{text,error:true}}));
}

export function notify(text:string, undo?:Notice['undo']){
  document.dispatchEvent(new CustomEvent<Notice>('metis-notice',{detail:{text,undo}}));
}

type Item = {label:string; run:()=>void; icon?:LucideIcon; disabled?:boolean};
export function openMenu(e:MouseEvent|KeyboardEvent,label:string,items:Item[]){
  if('key' in e && !(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')))return;
  if(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable=true]'))return;
  e.preventDefault();
  e.stopPropagation();
  const anchor=e.type==='contextmenu' && 'clientX' in e && (e.clientX||e.clientY)
    ?new DOMRect(e.clientX,e.clientY,0,0):e.currentTarget.getBoundingClientRect();
  showPopup({kind:'menu',label,anchor,content:close=>
    <div role="menu" aria-label={label} onKeyDown={event=>{
      const keys=['ArrowDown','ArrowUp','Home','End'];
      if(!keys.includes(event.key))return;
      event.preventDefault();
      const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
      const i=buttons.findIndex(b=>b===document.activeElement);
      const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:i+(event.key==='ArrowUp'?-1:1);
      buttons[(next+buttons.length)%buttons.length]?.focus();
    }}>
      {items.map(({label,icon:Icon,disabled,run})=><button key={label} role="menuitem" type="button" disabled={disabled}
        onClick={()=>{close();run()}}>{Icon&&<Icon size={16}/>}{label}</button>)}
    </div>
  });
}

function PopupWindow({popup,dismiss}:{popup:Popup;dismiss:Close}){
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    const place=()=>{
      const a=popup.anchor;
      if(!a)return;
      const {width,height}=dialog.getBoundingClientRect();
      const x=Math.max(8,Math.min(a.left,window.innerWidth-width-8));
      const y=a.bottom+height+14>window.innerHeight?a.top-height-6:a.bottom+6;
      dialog.style.left=x+'px';
      dialog.style.top=Math.max(8,Math.min(y,window.innerHeight-height-8))+'px';
    };
    place();
    const observer=new ResizeObserver(place);
    observer.observe(dialog);
    window.addEventListener('resize',place);
    return ()=>{observer.disconnect();window.removeEventListener('resize',place);dialog.close()};
  },[popup]);
  function close(){ref.current?.close();dismiss()}
  return <dialog ref={ref} className={'metis-popup metis-'+popup.kind} aria-label={popup.label}
    onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{
      if(e.target!==e.currentTarget)return;
      const r=e.currentTarget.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
    }}>
    {popup.content(close)}
  </dialog>;
}

function Feedback({notice,dismiss}:{notice:Notice;dismiss:Close}){
  const [hover,setHover]=useState(false);
  const [focus,setFocus]=useState(false);
  const used=useRef(false);
  function undo(){
    if(!notice.undo||used.current)return;
    used.current=true;
    dismiss();
    void Promise.resolve().then(notice.undo).catch(()=>notifyError(ui("İşlem geri alınamadı. Kaydı kontrol et.","Could not undo. Check the item.")));
  }
  useEffect(()=>{
    if(hover||focus||notice.error)return;
    const timer=setTimeout(dismiss,notice.undo?12000:4800);
    return ()=>clearTimeout(timer);
  },[hover,focus,notice,dismiss]);
  useEffect(()=>{
    function shortcut(e:globalThis.KeyboardEvent){
      if(!notice.undo||e.defaultPrevented||e.repeat||e.isComposing||e.shiftKey||e.altKey||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='z')return;
      if(document.querySelector('dialog[open]')||document.activeElement?.closest('input,textarea,select,[contenteditable]'))return;
      e.preventDefault();undo();
    }
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  });
  return <div className="metis-feedback" onPointerEnter={()=>setHover(true)} onPointerLeave={()=>setHover(false)}
    onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)}>
    {notice.error?<CircleAlert size={17}/>:<CheckCircle2 size={17}/>}<span role={notice.error?'alert':'status'}>{notice.text}</span>
    {notice.undo&&<button onClick={undo} title="Ctrl + Z">{ui("Geri al","Undo")}</button>}
    <button onClick={dismiss} aria-label={ui("İşlem bildirimini kapat","Dismiss notification")}><X size={16}/></button>
  </div>;
}

export function InteractionHost({route}:{route:string}){
  const [popup,setPopup]=useState<Popup>();
  const pending=useRef<Popup|undefined>(undefined);
  const [notice,setNotice]=useState<Notice>();
  const serial=useRef(0);
  function dismiss(){pending.current?.cancel?.();pending.current=undefined;setPopup(undefined)}
  useLayoutEffect(()=>{
    const open=(e:Event)=>{
      const next=(e as CustomEvent<Popup>).detail;
      if(pending.current){next.cancel?.();return}
      pending.current=next;
      setPopup(next);
    };
    const show=(e:Event)=>{serial.current++;setNotice((e as CustomEvent<Notice>).detail)};
    document.addEventListener('metis-popup',open);
    document.addEventListener('metis-notice',show);
    return ()=>{
      document.removeEventListener('metis-popup',open);
      document.removeEventListener('metis-notice',show);
      pending.current?.cancel?.();
    };
  },[]);
  useLayoutEffect(()=>{setNotice(undefined);dismiss()},[route]);
  return <>
    {popup&&<PopupWindow popup={popup} dismiss={dismiss}/>}
    {notice&&<Feedback key={serial.current} notice={notice} dismiss={()=>setNotice(undefined)}/>}
  </>;
}
