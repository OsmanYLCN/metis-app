import {ui} from '../ui/language';
import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {Bell, Sparkles, Settings, X} from 'lucide-react';
import {localCommit} from '../storage/localCommit';
import {reminders} from '../notifications/client';
import {call} from '../automations/client';
import type {TaskOwner} from '../tasks/client';

export function InboxButton({owner,open,show}:{owner:TaskOwner|null;open:boolean;show:()=>void}){
  const [unread,setUnread]=useState(0);
  const projectRef=owner?.projectRef, userId=owner?.userId;
  useEffect(()=>{
    if(!projectRef||!userId)return;
    const account={projectRef,userId};
    let generation=0,timer:number;
    function refresh(){
      const id=++generation;
      clearTimeout(timer);
      timer=window.setTimeout(async()=>{
        const [page,messages]=await Promise.all([
          reminders(account).catch(()=>null),
          call<{total:number}>('automations_messages',account,{offset:0,unread:true}).catch(()=>null),
        ]);
        if(id===generation)setUnread((page?.unread??0)+(messages?.total??0));
      },180);
    }
    const events=[localCommit,'metis-workspace-updated','metis:reminders-changed','metis-automations-changed','focus'];
    events.forEach(e=>window.addEventListener(e,refresh));
    const interval=setInterval(refresh,60000);
    refresh();
    return ()=>{++generation;clearTimeout(timer);clearInterval(interval);events.forEach(e=>window.removeEventListener(e,refresh))};
  },[projectRef,userId,open]);
  const label=unread?ui("Bildirimler · ","Notifications · ")+unread+ui(" okunmamış"," unread"):ui("Bildirimler","Notifications");
  return <button className="icon-button inbox-trigger" aria-label={label} title={label}
    aria-haspopup="dialog" aria-expanded={open} onClick={show}>
    <Bell size={18}/>{unread>0&&<b>{unread>99?'99+':unread}</b>}
  </button>;
}

export function UtilityPanel({assistant,settings,close,children}:{
  assistant:boolean;settings:()=>void;close:()=>void;children:ReactNode;
}){
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  const title=assistant?ui("Asistan","Assistant"):ui("Bildirimler","Notifications");
  const Icon=assistant?Sparkles:Bell;
  return <dialog ref={ref} aria-label={title} className={'utility-panel '+(assistant?'assistant-drawer':'inbox-popup')}
    onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="utility-body">
      <header><Icon size={18}/><h2>{title}</h2> {assistant&&<button className="icon-button" aria-label={ui("Asistan ayarları","Assistant settings")} title={ui("Asistan ayarları","Assistant settings")} onClick={settings}><Settings size={17}/></button>}
        <button className="icon-button" aria-label={ui("Kapat","Close")} onClick={close}><X size={18}/></button>
      </header>
      {children}
    </div>
  </dialog>;
}
