import {ui} from '../ui/language';
import {useEffect,useState} from 'react';
import type {TaskOwner} from '../tasks/client';
import {loginStore} from '../identity/login';
import {call} from './money';
import type {Snapshot} from './forecast';

export const financeKey=(o:TaskOwner)=>'metis.finance.'+o.projectRef+'.'+o.userId;
const wake='metis-plan-change';
export const planChanged=()=>window.dispatchEvent(new Event(wake));
const statusEvent='metis-plan-status';
type Status={text:string;conflict?:{digest:string;revision:number}};
type Base={digest:string;revision:number};
const canonical=(v:unknown)=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)
  ?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);

export function direction(base:Base|null,digest:string,revision:number,empty:boolean){
  if(!revision)return empty?'same':'push';
  if(!base)return empty?'pull':'conflict';
  if(base.revision===revision)return base.digest===digest?'same':empty?'conflict':'push';
  return base.digest===digest?'pull':'conflict';
}
export function usePlanCloud(owner:TaskOwner|null){
  const key=owner&&financeKey(owner);
  useEffect(()=>{
    if(!owner||!key)return;
    const account=owner;
    const enabled=()=>localStorage.getItem(key+'.cloud')==='on';
    const report=(value:Status)=>window.dispatchEvent(new CustomEvent(statusEvent,{detail:{key,value}}));
    const abort=new AbortController();
    let busy=false,again=false;
    async function run(event?:Event){
      if(!enabled())return;
      if(busy){again=true;return}
      const force=(event as CustomEvent|undefined)?.detail;
      busy=true;
      try{
        const session=loginStore.getSnapshot();
        if(!navigator.onLine||session.phase!=='signedIn'||session.localOnly)throw Error();
        const sync=await call<{paused:boolean;recovering:boolean}>('sync_status',account);
        if(sync.paused||sync.recovering){
          report({text:ui("Kurtarma tamamlanana kadar plan eşitlemesi duraklatıldı.","Plan sync paused until recovery finishes.")});return;
        }
        const local=await call<Snapshot>('finance_plan',account,{plan:null,expected:null});
        if(!enabled()||abort.signal.aborted)return;
        const cloud=await loginStore.financePlan(account,abort.signal);
        if(!enabled()||abort.signal.aborted)return;
        const base=JSON.parse(localStorage.getItem(key+'.base')??'null') as Base|null;
        let {digest}=local,{revision}=cloud;
        let action=direction(base,digest,revision,!local.plan);
        if(action!=='same'&&canonical(local.plan)===canonical(cloud.plan))action='same';
        if(action==='conflict'){
          if(force?.digest!==digest||force.revision!==revision||!['push','pull'].includes(force.action)){
            report({text:ui("İki farklı plan var. Hangi kopya korunsun?","Plans differ. Which copy should be kept?"),conflict:{digest,revision}});return;
          }
          action=force.action;
        }
        if(action==='push'&&!local.plan)throw Error();
        if(action==='push'&&local.plan){
          revision=(await loginStore.financePlan(account,abort.signal,{expected:revision,plan:local.plan})).revision;
        }else if(action==='pull'&&cloud.plan){
          // Native validation and compare-and-swap run together inside the SQLite transaction.
          digest=(await call<Snapshot>('finance_plan',account,{plan:cloud.plan,expected:digest})).digest;
          window.dispatchEvent(new Event('metis-workspace-updated'));
        }
        if(abort.signal.aborted||!enabled())return;
        localStorage.setItem(key+'.base',JSON.stringify({revision,digest}));
        report({text:revision?ui("Plan eşitlendi.","Plan synced."):ui("İlk plan kaydı bekleniyor.","Waiting for first plan.")});
      }catch{if(!abort.signal.aborted)report({text:ui("Plan bu cihazda korunuyor. Bağlantı ve 0021 kurulumu kontrol edildikten sonra tekrar denenecek.","Plan saved locally. Check connection and migration 0021 before retry.")})}
      finally{busy=false;if(again&&!abort.signal.aborted){again=false;void run()}}
    }
    const interval=setInterval(run,90000);
    window.addEventListener('online',run);window.addEventListener(wake,run);void run();
    return ()=>{abort.abort();clearInterval(interval);window.removeEventListener('online',run);window.removeEventListener(wake,run)};
  },[key]);
}
export function useCloudStatus(owner:TaskOwner){
  const key=financeKey(owner);
  const [enabled,set]=useState(()=>localStorage.getItem(key+'.cloud')==='on');
  const [status,update]=useState<Status>({text:ui("Plan kontrol ediliyor…","Checking plan…")});
  useEffect(()=>{
    const listener=(e:Event)=>{const {key:k,value}=(e as CustomEvent).detail;if(k===key)update(value)};
    window.addEventListener(statusEvent,listener);planChanged();
    return ()=>window.removeEventListener(statusEvent,listener);
  },[key]);
  return {enabled,status,toggle:(on:boolean)=>{
    localStorage.setItem(key+'.cloud',on?'on':'off');set(on);planChanged();
  },resolve:(action:'push'|'pull')=>window.dispatchEvent(new CustomEvent(wake,{detail:{...status.conflict,action}}))};
}
