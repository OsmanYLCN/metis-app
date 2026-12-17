import {confirmAction} from '../ui/Interactions';
import {today} from './money';
import {PlanView} from './PlanView';
import './plan.css';
import {useSyncExternalStore,useState,useCallback} from 'react';
import {loginStore} from '../identity/login';import {loginSettings} from '../identity/config';import {MoneyBoard} from './MoneyBoard';
export function FinanceView({legacy,view,rememberMonth,onAccount,initialMonth='',initialId=''}:{legacy?:React.ReactNode;view:string;rememberMonth:(v:string)=>void;onAccount:()=>void;initialMonth?:string;initialId?:string}){
 const [mode,setMode]=useState('main');
 const [month,setMonth]=useState(initialMonth||today().slice(0,7));
 const change=useCallback((m:string)=>{setMonth(m);rememberMonth(m)},[rememberMonth]);
 const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
 if(!window.__TAURI__||session.phase!=='signedIn'||session.expiresAt<=Date.now()||loginSettings.kind!=='ready')return <section className="empty-state"><h2>Finans alanın için giriş yap.</h2><button className="primary-button" onClick={onAccount}>Hesabıma git</button></section>;
 const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:session.userId.toLowerCase()};
 const tabs=view==='reports'?[['main','Karşılaştırma'],['invest','Yatırımlar'],['scenario','Tahminler'],['exchange','Dosya aktarımı'],['legacy','Ayrıntılı analiz']]:
    view==='overview'?[['main','Aylık özet'],['agenda','Finans takvimi'],['savings','Birikim'],['timeline','36 aylık tablo'],['actual','Yalnızca kayıtlar']]:
    view==='debts'?[['main','Krediler ve kartlar'],['people','Kişisel borç ve alacak']]:
    view==='salaries'?[['main','Maaş değişimleri'],['sources','Gelir kaynakları']]:
    view==='transactions'?[['main','Hesap hareketleri'],['rules','Planlananlar']]:[];
 const planner=view==='reports'||mode==='rules'||(view==='overview'&&mode!=='actual')||['debts','salaries','settings'].includes(view);
 return <div className="finance-space" key={owner.projectRef+':'+owner.userId}>
   {tabs.length>0&&<nav className="fp-tabs" aria-label="Finans görünümü">{tabs.map(([id,label])=>
     <button key={id} aria-current={mode===id?'page':undefined} onClick={async ()=>{
       if(mode!==id&&(!document.querySelector('.finance-space [data-workspace-dirty=true]')||await confirmAction('Kaydedilmemiş değişikliklerden vazgeçilsin mi?','Kaydetmeden devam et'))){setMode(id)}
     }}>{label}</button>)}</nav>}
   {mode==='legacy'?legacy:planner?<PlanView owner={owner} month={month} select={change} view={mode==='main'?view:mode} overview={()=>setMode('main')}/>:
     <MoneyBoard view={view} rememberMonth={change} owner={owner} initialMonth={month} initialId={initialId}/>}
 </div>;
}
