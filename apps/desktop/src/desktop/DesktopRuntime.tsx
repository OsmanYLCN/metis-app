import {language,ui} from '../ui/language';
import {notifyError,confirmAction} from '../ui/Interactions';
import {useEffect,useRef,useSyncExternalStore} from 'react';
import {loginStore} from '../identity/login';
import {loginSettings} from '../identity/config';
import {reportRuntime} from '../cadence/client';
import {bindDesktopSession} from './session';
import {call,type Status} from './client';
export function DesktopRuntime({navigate}:{navigate:(route:string)=>void}){
 const navigation=useRef(navigate);navigation.current=navigate;
 const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
 const user=session.phase==='signedIn'?session.userId.toLowerCase():'';
 useEffect(()=>{
  if(!window.__TAURI__)return;
  bindDesktopSession(loginSettings.kind==='ready'?loginSettings.config:undefined,loginStore.getSnapshot());
  const exit=async ()=>{if(document.querySelector('[data-workspace-dirty="true"]')&&!await confirmAction(ui("Kaydedilmemiş değişiklikler var. Metis tamamen kapatılsın mı?","Unsaved changes. Quit Metis?"),'Metis’i kapat'))return;void window.__TAURI__!.core.invoke('desktop_exit').catch(()=>notifyError(ui("Metis kapatılamadı. Tekrar dene.","Could not quit Metis. Try again.")));};
  const open=()=>navigation.current('Notifications');
  window.addEventListener('metis-request-exit',exit);window.addEventListener('metis-open-notifications',open);
  return()=>{window.removeEventListener('metis-request-exit',exit);window.removeEventListener('metis-open-notifications',open);};
 },[]);
 useEffect(()=>{
  if(!window.__TAURI__||!user||loginSettings.kind!=='ready')return;
  const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:user};let stopped=false,busy=false,last=0;
  async function refresh(){if(stopped||busy)return;busy=true;try{const s=await call<Status>('desktop_status',owner);if(stopped)return;
   const r=s.report;reportRuntime(owner,s.error||(s.paused?ui("Arka plan duraklatıldı. Bildirimler ekranından sürdürebilirsin.","Background activity paused. Resume in Notifications."):r?.cadence.blocked?(language==="en"?`${r.cadence.blocked} recurring plans need review.`:`${r.cadence.blocked} tekrar planı kontrol bekliyor.`):''));
   window.dispatchEvent(new CustomEvent('metis-automation-runtime',{detail:s.error||(s.paused?ui("Arka plan duraklatıldı.","Background activity paused."):r?.automation.blocked?(language==="en"?`${r.automation.blocked} automation actions need review.`:`${r.automation.blocked} otomasyon işlemi kontrol bekliyor.`):'')}));
   if(s.lastCheck!==last){last=s.lastCheck;if(r?.automation.created||r?.cadence.created){window.dispatchEvent(new Event('metis-workspace-updated'));window.dispatchEvent(new Event('metis-cadence-changed'));window.dispatchEvent(new Event('metis-automations-changed'));}}
  }catch{if(!stopped)reportRuntime(owner,ui("Arka plan durumu alınamadı. Oturumu kontrol et.","Cannot read background status. Check your session."));}finally{busy=false;}}
  window.addEventListener('metis-native-updated',refresh);window.addEventListener('focus',refresh);void refresh();
  return()=>{stopped=true;window.removeEventListener('metis-native-updated',refresh);window.removeEventListener('focus',refresh);};
 },[user]);return null;
}
