import {ui} from '../ui/language';
import {useEffect,useState,useSyncExternalStore} from 'react';
import {Cloud,CloudOff,CloudAlert,RefreshCw} from 'lucide-react';
import {loginStore} from '../identity/login';
import {loginSettings} from '../identity/config';
import {checkHealth} from '../api/health';
import {localCommit} from './localCommit';
import {startFileSync} from '../files/fileSync';
import {native,syncNow,resetSweep,type SyncStatus} from './sync';
import type {TaskOwner} from '../tasks/client';

type Phase='local'|'syncing'|'offline'|'waiting'|'service'|'session'|'paused'|'conflict'|'checked';
const labels:Record<Phase,string>={
  local:ui("Cihaza kaydedildi","Saved to device"), syncing:ui("Eşitleniyor","Syncing"), offline:ui("Çevrimdışı","Offline"),
  waiting:ui("Eşitleme bekliyor","Waiting to sync"), service:ui("Hizmete ulaşılamıyor","Service unavailable"), session:ui("Yerel oturum","Local session"), paused:ui("Kurtarma bekliyor","Recovery pending"),
  conflict:ui("İnceleme gerekiyor","Review needed"), checked:ui("Eşitleme etkin","Sync active")
};
const stateEvent='metis-sync-phase';
const stateKey=(o:TaskOwner)=>o.projectRef+':'+o.userId;
let state:{key:string;phase:Phase}|undefined;
function describe(owner:TaskOwner,phase:Phase){
  state={key:stateKey(owner),phase};
  window.dispatchEvent(new Event(stateEvent));
}
function usePhase(owner:TaskOwner){
  const key=stateKey(owner);
  return useSyncExternalStore(subscribe,()=>state?.key===key?state.phase:'local');
}
function subscribe(listener:()=>void){
  window.addEventListener(stateEvent,listener);
  return ()=>window.removeEventListener(stateEvent,listener);
}
export function SyncIndicator({owner,open}:{owner:TaskOwner;open:()=>void}){
  const phase=usePhase(owner);
  const [spinning,setSpinning]=useState(false);
  useEffect(()=>{
    if(phase!=='syncing'){setSpinning(false);return}
    const timer=setTimeout(()=>setSpinning(true),500);
    return ()=>clearTimeout(timer);
  },[phase]);
  const Icon=phase==='offline'||phase==='session'?CloudOff:['service','waiting','conflict','paused'].includes(phase)?CloudAlert:spinning?RefreshCw:Cloud;
  const text=labels[phase];
  return <button className="sync-indicator" onClick={open} title={text+ui(' · Veri ve yedekler',' · Data and backups')} aria-label={text+ui(" · Veri ayarlarını aç"," · Open data settings")}>
    <Icon size={16} className={spinning?'spin':''}/><span>{text}</span>
  </button>;
}

export function SyncRuntime(){
 const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
 const user=session.phase==='signedIn'?session.userId.toLowerCase():'';
 const localOnly=session.phase==='signedIn'&&!!session.localOnly;
 const project=loginSettings.kind==='ready'?new URL(loginSettings.config.url).hostname.split('.')[0]:'';
 useEffect(()=>{
  if(!window.__TAURI__||!user||!project)return;
  const owner={projectRef:project,userId:user};
  const files=localOnly?null:startFileSync(owner);
  let retryAt=0,lastCompleted=0;
  let stopped=false,busy=false,again=false,failures=0,timer:ReturnType<typeof setTimeout>|undefined;
  let controller:AbortController|null=null;
  const online=()=>!localOnly&&navigator.onLine!==false;
  function schedule(delay:number){
    clearTimeout(timer);
    if(stopped)return;
    if(!online()){describe(owner,navigator.onLine===false?'offline':'session');return}
    if(busy){again=true;return}
    timer=setTimeout(()=>void tick(),Math.max(delay,retryAt-Date.now()));
  }
  async function tick(){
    if(stopped||busy||!online())return;
    busy=true;again=false;
    const request=new AbortController();
    controller=request;
    const valid=()=>!stopped&&online()&&!request.signal.aborted;
    try{
      const status=await native<SyncStatus>('sync_status',{owner});
      if(!valid())return;
      if(status.paused){files?.stop();describe(owner,'paused');return}
      describe(owner,'syncing');
      // Upgrade both legacy switches, including accounts that only ever read the cloud.
      if(!status.receiving)await native('merge_receive',{owner,enabled:true});
      if(!valid())return;
      if(!status.enabled)await native('sync_enable',{owner,enabled:true});
      if(!valid())return;
      const result=await syncNow(owner,request.signal,true);
      if(!valid())return;
      const [after,tasks]=await Promise.all([
        native<SyncStatus>('sync_status',{owner}),
        native<{pending:number;conflicts:number;uncertain:number}>('delivery_status',{owner})
      ]);
      if(!valid())return;
      failures=0;retryAt=0;lastCompleted=Date.now();
      if(result.more||result.sent>=100)again=true;
      if(!result.more&&!after.paused)files?.wake();
      const conflict=after.mergeConflicts||after.rejected||result.rejected||tasks.conflicts;
      const pending=after.pending||tasks.pending||tasks.uncertain||again;
      describe(owner,after.paused?'paused':conflict?'conflict':pending?'local':'checked');
    }catch{
      if(valid()){
        failures=Math.min(failures+1,6);
        retryAt=Date.now()+Math.min(180000,5000*2**(failures-1))+Math.floor(Math.random()*1000);
        const available=await checkHealth(request.signal).then(()=>true,()=>false);
        if(valid())describe(owner,available?'waiting':'service');
      }
    }finally{
      busy=false;controller=null;
      schedule(failures?0:again?900:document.hidden?120000:30000);
    }
  }
  const wake=()=>schedule(100);
  const focus=()=>{if(!document.hidden&&!busy&&Date.now()-lastCompleted>=15000)wake()};
  const changed=()=>{describe(owner,online()?'local':'offline');schedule(850)};
  const offline=()=>{files?.stop();retryAt=0;clearTimeout(timer);controller?.abort();describe(owner,'offline')};
  const settings=()=>{files?.stop();resetSweep(owner);retryAt=0;controller?.abort();wake()};
  window.addEventListener('online',wake);
  window.addEventListener('focus',focus);
  document.addEventListener('visibilitychange',focus);
  window.addEventListener('offline',offline);
  window.addEventListener(localCommit,changed);
  window.addEventListener('metis-native-updated',changed);
  window.addEventListener('metis-sync-settings',settings);
  schedule(100);
  return()=>{
    files?.dispose();resetSweep(owner);stopped=true;clearTimeout(timer);controller?.abort();
    window.removeEventListener('online',wake);
    window.removeEventListener('focus',focus);
    document.removeEventListener('visibilitychange',focus);
    window.removeEventListener('offline',offline);
    window.removeEventListener(localCommit,changed);
    window.removeEventListener('metis-native-updated',changed);
    window.removeEventListener('metis-sync-settings',settings);
    if(state?.key===stateKey(owner))state=undefined;
  };
 },[user,project,localOnly]);
 return null;
}
