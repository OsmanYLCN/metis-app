import {useEffect,useSyncExternalStore} from 'react';
import {loginStore} from '../identity/login';import {loginSettings} from '../identity/config';import {call,changed,type Report} from './client';
export function AutomationRuntime(){
 const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot),user=session.phase==='signedIn'?session.userId.toLowerCase():'',project=loginSettings.kind==='ready'?new URL(loginSettings.config.url).hostname.split('.')[0]:'';
 useEffect(()=>{if(!window.__TAURI__||!user||!project)return;let stopped=false,busy=false;const owner={projectRef:project,userId:user};
 async function tick(){const s=loginStore.getSnapshot();if(stopped||busy||s.phase!=='signedIn'||s.userId.toLowerCase()!==user||s.expiresAt<=Date.now())return;busy=true;try{const r=await call<Report>('automations_run',owner,{id:null,digest:null,preview:false,automatic:true});if(!stopped&&(r.created||r.blocked||r.existing)){changed();if(r.created)window.dispatchEvent(new Event('metis-workspace-updated'));window.dispatchEvent(new CustomEvent('metis-automation-runtime',{detail:r.blocked?`${r.blocked} otomasyon işlemi kontrol bekliyor.`:''}));}}catch(e){if(!stopped)window.dispatchEvent(new CustomEvent('metis-automation-runtime',{detail:e instanceof Error?e.message:'Otomasyon çalışması tamamlanamadı.'}))}finally{busy=false}}
 const timer=setInterval(()=>void tick(),60000);const wake=()=>void tick();window.addEventListener('focus',wake);window.addEventListener('metis-automation-settings',wake);void tick();return()=>{stopped=true;clearInterval(timer);window.removeEventListener('focus',wake);window.removeEventListener('metis-automation-settings',wake)};
 },[user,project]);return null;
}
