import {ui} from '../ui/language';
import {desktopSessionReady} from '../desktop/session';
import {useEffect,useState} from 'react';
import type {TaskOwner} from '../tasks/client';

import {keepsHistory,changeHistory,clearRecent} from '../search/library';

type Status={hours:number;keep:number;last:string|null;checked:number;ids:string[];created:boolean;paused:boolean;verified:boolean};
type Action='due'|'set'|'status'|'verify'|'now';
const channel='metis-backup-update';
const key=(o:TaskOwner)=>o.projectRef+':'+o.userId;
const failures=new Set<string>();
const call=async (owner:TaskOwner,action:Action,hours=0,keep=0)=>{
  await desktopSessionReady();
  return window.__TAURI__!.core.invoke('backup_protection',{owner,action,hours,keep}) as Promise<Status>;
};
const date=(iso:string|number)=>new Date(iso).toLocaleString('tr-TR',{dateStyle:'medium',timeStyle:'short'});

export function BackupRuntime({owner}:{owner:TaskOwner}){
  useEffect(()=>{
    if(!window.__TAURI__)return;
    let stopped=false,running=false;
    async function tick(){
      if(stopped||running)return;
      running=true;
      const scope=key(owner);
      let changed=false;
      try{
        const result=await call(owner,'due');
        changed=failures.delete(scope)||result.created;
      }catch{failures.add(scope);changed=true}
      finally{
        running=false;
        if(!stopped&&changed)window.dispatchEvent(new CustomEvent(channel,{detail:scope}));
      }
    }
    const first=setTimeout(()=>void tick(),12000);
    const timer=setInterval(()=>void tick(),15*60*1000);
    return ()=>{stopped=true;clearTimeout(first);clearInterval(timer)};
  },[owner.userId,owner.projectRef]);
  return null;
}

export function ProtectionPanel({owner,refresh}:{owner:TaskOwner;refresh:()=>Promise<void>}){
 const [state,set]=useState<Status|null>(null);
 const [history,remember]=useState(()=>keepsHistory(owner));
 const [confirm,ask]=useState(false);
 const [busy,wait]=useState(false);
 const [message,show]=useState('');
 const [error,warn]=useState('');
 const scope=key(owner);
 useEffect(()=>{
   let live=true;
   function load(event?:Event){
     if(event&&(event as CustomEvent).detail!==scope)return;
     void call(owner,'status').then(s=>{
      if(live){
       set(s);
       warn(failures.has(scope)?ui("Otomatik yedek oluşturulamadı. Boş alanı kontrol edip yeniden dene.","Automatic backup failed. Check free space and retry."):'');
       if(event)void refresh().catch(()=>warn(ui("Yedek listesi yenilenemedi.","Could not refresh backups.")));
      }
     },()=>{if(live){set(null);warn(ui("Veritabanı veya koruma ayarları açılamadı.","Could not open database or protection settings."))}});
   }
   load();window.addEventListener(channel,load);
   return ()=>{live=false;window.removeEventListener(channel,load)};
 },[scope]);
 async function run(action:Action,hours?:number,keep?:number){
   if(busy)return;
   wait(true);warn('');show('');
   try{
    const s=await call(owner,action,hours,keep);
    set(s);
    if(action==='now')failures.delete(scope);
    show(s.paused?ui("Geri yükleme uzlaştırılana kadar otomatik yedekler duraklatıldı.","Automatic backups paused pending restore reconciliation."):
      action==='set'?ui("Tercihin kaydedildi. Bir sonraki denetimde uygulanacak.","Preference saved. Applies at next check."):
      s.verified?ui("Veritabanları, bu hesabın dosya parçaları ve varsa son otomatik yedek doğrulandı.","Verified databases, account file parts and latest automatic backup if available."):
      s.created?ui("Şifreli yedek oluşturuldu ve doğrulandı.","Encrypted backup created and verified."):ui("Son yedekten beri değişiklik yok.","No changes since last backup."));
    if(action==='now')await refresh();
   }catch(error){
    warn(error==='conflict'?ui("Gönderimi süren bir kayıt var. İşlem tamamlandığında yeniden dene.","Upload in progress. Retry when finished."):action==='verify'?ui("Bütünlük doğrulanamadı. Önceki yedeklerini koru ve başka bir kopyayla karşılaştır.","Integrity check failed. Keep previous backups and compare with another copy."):
      ui("İşlem tamamlanamadı. Disk alanını, yedek boyutunu ve Windows hesabını kontrol et.","Check disk space, backup size and Windows account."));
   }finally{wait(false)}
 }
 return <article className="panel protection-settings" aria-busy={busy}>
   <h3>{ui("Veri koruması","Data protection")}</h3>
   {state&&<>
   <p>{ui("Veritabanı ve eşitleme önbelleği bu Windows hesabıyla şifrelenir. Yeni bilgisayar için ayrıca taşınabilir yedek oluştur.","Database and sync cache are encrypted for this Windows account. Make a portable backup for a new PC.")}</p>
    <div className="workspace-quick-links">
      <label>{ui("Otomatik yedekleme","Automatic backups")}
       <select disabled={busy} value={state.hours} onChange={e=>void run('set',Number(e.target.value),state.keep)}>
         <option value={0}>{ui("Kapalı","Off")}</option><option value={1}>{ui("Saatte bir","Hourly")}</option><option value={6}>{ui("6 saatte bir","Every 6 hours")}</option>
         <option value={24}>{ui("Günde bir","Daily")}</option><option value={168}>{ui("Haftada bir","Weekly")}</option>
       </select>
      </label>
      <label>{ui("Saklanacak otomatik yedek","Automatic backups to keep")}
       <select disabled={busy} value={state.keep} onChange={e=>void run('set',state.hours,Number(e.target.value))}>
        {[3,7,14,30].map(n=><option key={n} value={n}>{ui("Son","Last")} {n} {ui("kopya","copies")}</option>)}
       </select>
      </label>
    </div>
    <p>{ui("Metis açıkken değişiklik varsa yedek alınır. Sınırı aşan eski otomatik kopyalar sonraki yedek kontrolünde silinir. Elle oluşturulan ve geri yükleme öncesinde alınan kopyalar korunur.","While open, Metis backs up changes. Older automatic copies beyond the limit are removed at the next check. Manual and pre-restore copies are kept.")}</p>
    <p>{ui("Son otomatik yedek ·","Last automatic backup ·")} {state.last?date(state.last):ui("Henüz yok","None yet")}{state.checked>0?' · Son denetim '+date(state.checked*1000):''}</p>
    <div className="workspace-quick-links">
      <button disabled={busy} className="secondary-button" onClick={()=>void run('now')}>{ui("Değişiklikleri yedekle","Back up changes")}</button>
      <button disabled={busy} className="text-button" onClick={()=>void run('verify')}>{ui("Bütünlüğü doğrula","Verify integrity")}</button>
    </div>
   </>}
   <h3>{ui("Bu cihazdaki geçmiş","History on this device")}</h3>
   <label className="history-switch"><input type="checkbox" checked={history} onChange={e=>{
     try{changeHistory(owner,e.target.checked);remember(e.target.checked);warn('');show(ui("Geçmiş tercihin kaydedildi.","History preference saved."))}
     catch{warn(ui("Geçmiş tercihi kaydedilemedi.","Could not save history preference."))}
   }}/> {ui("Son açtığım kayıt ve dosyaları hatırla","Remember recently opened items and files")}</label>
   {confirm?<div className="workspace-quick-links">
    <span>{ui("Bu hesaptaki son kullanılanlar listeleri temizlensin mi? Favoriler ve kayıtlar korunur.","Clear recent lists for this account? Favorites and records will remain.")}</span>
    <button className="secondary-button" onClick={()=>ask(false)}>{ui("Vazgeç","Cancel")}</button>
    <button className="text-button" onClick={()=>{
     try{clearRecent(owner);ask(false);warn('');show(ui("Son kullanılanlar temizlendi.","Recent lists cleared."))}
     catch{warn(ui("Geçmiş tamamen temizlenemedi.","Some history could not be cleared."))}
    }}>{ui("Temizle","Clear")}</button>
   </div>:<button className="text-button" onClick={()=>ask(true)}>{ui("Son kullanılanları temizle","Clear recent items")}</button>}
   {busy&&<p role="status">{ui("Kontrol ediliyor…","Checking…")}</p>}
   {message&&<p role="status">{message}</p>}
   {error&&<p className="workspace-error" role="alert">{error}</p>}
 </article>;
}
