import {useSyncExternalStore} from 'react';
import {loginStore} from '../identity/login';import {loginSettings} from '../identity/config';import {MoneyBoard} from './MoneyBoard';
export function FinanceView({view,rememberMonth,onAccount,initialMonth='',initialId=''}:{view:string;rememberMonth:(v:string)=>void;onAccount:()=>void;initialMonth?:string;initialId?:string}){
 const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
 if(!window.__TAURI__||session.phase!=='signedIn'||session.expiresAt<=Date.now()||loginSettings.kind!=='ready')return <section className="empty-state"><h2>Finans alanın için giriş yap.</h2><button className="primary-button" onClick={onAccount}>Hesabıma git</button></section>;
 const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:session.userId.toLowerCase()};
 return <MoneyBoard view={view} rememberMonth={rememberMonth} key={owner.projectRef+':'+owner.userId} owner={owner} initialMonth={initialMonth} initialId={initialId}/>;
}
