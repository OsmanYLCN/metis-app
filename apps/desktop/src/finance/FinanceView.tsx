import {ui} from '../ui/language';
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
 if(!window.__TAURI__||session.phase!=='signedIn'||session.expiresAt<=Date.now()||loginSettings.kind!=='ready')return <section className="empty-state"><h2>{ui("Finans alanın için giriş yap.","Sign in to view finances.")}</h2><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section>;
 const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:session.userId.toLowerCase()};
 const tabs=view==='reports'?[['main',ui("Karşılaştırma","Comparison")],['invest',ui("Yatırımlar","Investments")],['scenario',ui("Tahminler","Forecasts")],['exchange',ui("Dosya aktarımı","File transfer")],['legacy',ui("Ayrıntılı analiz","Detailed analysis")]]:
    view==='overview'?[['main',ui("Aylık özet","Monthly summary")],['agenda',ui("Finans takvimi","Finance calendar")],['savings',ui("Birikim","Savings")],['timeline',ui("36 aylık tablo","36-month table")],['actual',ui("Yalnızca kayıtlar","Records only")]]:
    view==='debts'?[['main',ui("Krediler ve kartlar","Loans and cards")],['people',ui("Kişisel borç ve alacak","Personal debts and receivables")]]:
    view==='salaries'?[['main',ui("Maaş değişimleri","Salary changes")],['sources',ui("Gelir kaynakları","Income sources")]]:
    view==='transactions'?[['main',ui("Hesap hareketleri","Account activity")],['rules',ui("Planlananlar","Planned")]]:[];
 const planner=view==='reports'||mode==='rules'||(view==='overview'&&mode!=='actual')||['debts','salaries','settings'].includes(view);
 return <div className="finance-space" key={owner.projectRef+':'+owner.userId}>
   {tabs.length>0&&<nav className="fp-tabs" aria-label={ui("Finans görünümü","Finance view")}>{tabs.map(([id,label])=>
     <button key={id} aria-current={mode===id?'page':undefined} onClick={async ()=>{
       if(mode!==id&&(!document.querySelector('.finance-space [data-workspace-dirty=true]')||await confirmAction(ui("Kaydedilmemiş değişikliklerden vazgeçilsin mi?","Discard unsaved changes?"),ui("Kaydetmeden devam et","Continue without saving")))){setMode(id)}
     }}>{label}</button>)}</nav>}
   {mode==='legacy'?legacy:planner?<PlanView owner={owner} month={month} select={change} view={mode==='main'?view:mode} overview={()=>setMode('main')}/>:
     <MoneyBoard view={view} rememberMonth={change} owner={owner} initialMonth={month} initialId={initialId}/>}
 </div>;
}
