import {useEffect,useSyncExternalStore} from 'react';
import {loginStore} from '../identity/login';import {loginSettings} from '../identity/config';import {call,changed,reportRuntime} from './client';
export function CadenceRuntime(){
 const s=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot),user=s.phase==='signedIn'?s.userId.toLowerCase():'',project=loginSettings.kind==='ready'?new URL(loginSettings.config.url).hostname.split('.')[0]:'';
 useEffect(()=>{if(!window.__TAURI__||!user||!project)return;let stopped=false,busy=false;const owner={projectRef:project,userId:user};
 async function tick(){if(stopped||busy)return;busy=true;try{const r=await call<{created:number;blocked:number}>('cadence_generate',owner,{id:null,day:null,automatic:true});if(!stopped)reportRuntime(owner,r.blocked?`${r.blocked} tekrar planı kaynak veya eşitleme kontrolü bekliyor.`:'');if(!stopped&&r.created){changed();window.dispatchEvent(new Event('metis-workspace-updated'));}}catch(e){if(!stopped)reportRuntime(owner,e instanceof Error?e.message:'Otomatik görev üretimi tamamlanamadı.')}finally{busy=false}}
 const timer=setInterval(()=>void tick(),60000);const wake=()=>void tick();window.addEventListener('focus',wake);window.addEventListener('metis-cadence-changed',wake);window.addEventListener('metis-workspace-updated',wake);void tick();
 return()=>{stopped=true;clearInterval(timer);window.removeEventListener('focus',wake);window.removeEventListener('metis-workspace-updated',wake);window.removeEventListener('metis-cadence-changed',wake)};
 },[user,project]);return null;
}
