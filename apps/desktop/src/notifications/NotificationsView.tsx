import {AutomationMessages} from '../automations/AutomationMessages';
import { useEffect,useRef,useState,useSyncExternalStore } from 'react';
import { Bell,RefreshCw } from 'lucide-react';
import { loginStore } from '../identity/login';
import { loginSettings } from '../identity/config';
import type { TaskOwner } from '../tasks/client';
import { reminders,updateReminder,dateOffset,route,label,itemKey,type Reminder,type ReminderPage } from './client';
export function NotificationsView({onAccount,navigate}:{onAccount:()=>void;navigate:(name:string)=>void}){const session=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);if(!window.__TAURI__||session.phase!=='signedIn'||session.expiresAt<=Date.now()||loginSettings.kind!=='ready')return <section className="empty-state"><Bell size={32}/><h2>Hatırlatmaların için giriş yap.</h2><p>Bu cihazdaki planlarından hatırlatmalar oluşturulur.</p><button className="primary-button" onClick={onAccount}>Hesabıma git</button></section>;const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:session.userId.toLowerCase()};return <Board key={`${owner.projectRef}:${owner.userId}`} owner={owner} navigate={navigate}/>}
function Board({owner,navigate}:{owner:TaskOwner;navigate:(route:string)=>void}){
 const[page,setPage]=useState<ReminderPage>({items:[],total:0,unread:0,hasMore:false});
 const[query,setQuery]=useState(''),[kind,setKind]=useState('all'),[mode,setMode]=useState('new'),[offset,setOffset]=useState(0),[refresh,setRefresh]=useState(0);
 const[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const inFlight=useRef(false);
 useEffect(()=>{let active=true;setLoading(true);setError('');const timer=setTimeout(()=>{reminders(owner,query,kind,mode,offset).then(value=>{if(active)setPage(value)}).catch(()=>{if(active)setError('Hatırlatmalar yüklenemedi. Yenile ile tekrar dene.')}).finally(()=>{if(active)setLoading(false)})},200);return()=>{active=false;clearTimeout(timer)}},[owner.projectRef,owner.userId,query,kind,mode,offset,refresh]);
 async function update(item:Reminder,read:boolean,snooze:string|null){if(inFlight.current)return;inFlight.current=true;setBusy(true);setError('');try{await updateReminder(owner,item,read,snooze);setOffset(0);setRefresh(n=>n+1)}catch{setError('Değişiklik kaydedilemedi. Tekrar dene.')}finally{inFlight.current=false;setBusy(false)}}
 useEffect(()=>{const timer=setInterval(()=>setRefresh(n=>n+1),60000);return()=>clearInterval(timer)},[]);
 const disabled=busy||loading,today=dateOffset();
 return <section className="notifications-board" aria-busy={disabled}>
 <button className="text-button" onClick={()=>navigate('Settings:notifications')}>Bildirim ayarları ve sessiz saatler →</button>

 <div className="workspace-toolbar"><div><h2>Hatırlatmalar</h2><p>{page.unread} okunmamış · Seçili arama ve tür kapsamında.</p></div><button className="secondary-button" disabled={disabled} onClick={()=>setRefresh(n=>n+1)}><RefreshCw size={15}/> Yenile</button></div>
 <p className="workspace-local-note">Tüm geciken açık görevler ve aktif hedefler; gelecek 30 gündeki planlar. Uygulama içi liste, sistem bildirimi göndermez.</p>
 <div className="goal-filters"><label>Hatırlatma ara<input type="search" maxLength={100} value={query} disabled={busy} onChange={e=>{setQuery(e.target.value);setOffset(0)}}/></label><label>Tür<select value={kind} disabled={busy} onChange={e=>{setKind(e.target.value);setOffset(0)}}><option value="all">Tümü</option><option value="task">Görevler</option><option value="event">Etkinlikler</option><option value="goal">Hedefler</option><option value="payment">Ödemeler</option><option value="document">Belgeler</option></select></label></div>
 <div className="notifications-controls">{[['new','Yeni'],['overdue','Geciken'],['all','Tümü'],['snoozed','Ertelenen']].map(([value,text])=><button key={value} disabled={busy} aria-pressed={mode===value} className={mode===value?'active':''} onClick={()=>{setMode(value);setOffset(0)}}>{text}</button>)}</div>
 {error&&<p role="alert" className="workspace-error">{error}</p>}
 {!loading&&!error&&<p className="section-description">Bugün <strong>{page.todayCount??0}</strong> · Önümüzdeki 7 gün <strong>{page.weekCount??0}</strong> · Seçili filtrelere göre</p>}
 <p className="section-description">{loading?'Yükleniyor…':`${page.total} sonuç · ${page.total?offset+1:0}–${offset+page.items.length}`}</p>
 <div className="notifications-list">{!loading&&!error&&(page.items.length?page.items.map(item=><article key={itemKey(item)} className={`notification-card ${item.isRead?'read':''}`}><span className="notification-icon"><Bell size={17}/></span><div><span className="notification-context">{label(item)} · {item.due<today?'Gecikti · ':''}{new Date(`${item.due}T12:00:00`).toLocaleDateString('tr-TR')}{item.time&&` · ${item.time}`}</span><button className="notification-title" onClick={()=>navigate(route(item))}>{item.title}</button>{item.snoozedUntil&&item.snoozedUntil>today&&<p className="section-description">{new Date(`${item.snoozedUntil}T12:00:00`).toLocaleDateString('tr-TR')} tarihine ertelendi.</p>}</div><div className="notification-actions">
 {item.snoozedUntil&&item.snoozedUntil>today?<button className="text-button" disabled={disabled} onClick={()=>void update(item,false,null)}>Ertelemeyi kaldır</button>:<><button className="text-button" disabled={disabled} onClick={()=>void update(item,!item.isRead,null)}>{item.isRead?'Okunmadı yap':'Okundu'}</button>{!item.isRead&&<><button className="text-button" disabled={disabled} onClick={()=>void update(item,false,dateOffset(1))}>Yarın</button><button className="text-button" disabled={disabled} onClick={()=>void update(item,false,dateOffset(7))}>Bir hafta sonra</button></>}</>}
 </div></article>):<div className="panel notifications-empty"><Bell size={25}/><h3>Bu görünümde hatırlatma yok.</h3><p>Başka bir filtre seçebilir veya planlarına tarih ekleyebilirsin.</p></div>)}</div>
 <div className="workspace-quick-links"><button className="secondary-button" disabled={disabled||offset===0} onClick={()=>setOffset(n=>Math.max(0,n-50))}>Önceki 50</button><button className="secondary-button" disabled={disabled||!page.hasMore} onClick={()=>setOffset(n=>n+50)}>Sonraki 50</button></div>
 <AutomationMessages owner={owner} navigate={navigate}/>
 </section>
}
