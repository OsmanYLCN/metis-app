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
       warn(failures.has(scope)?'Otomatik yedek oluşturulamadı. Boş alanı kontrol edip yeniden dene.':'');
       if(event)void refresh().catch(()=>warn('Yedek listesi yenilenemedi.'));
      }
     },()=>{if(live){set(null);warn('Veritabanı veya koruma ayarları açılamadı.')}});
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
    show(s.paused?'Geri yükleme uzlaştırılana kadar otomatik yedekler duraklatıldı.':
      action==='set'?'Tercihin kaydedildi. Bir sonraki denetimde uygulanacak.':
      s.verified?'Veritabanları, bu hesabın dosya parçaları ve varsa son otomatik yedek doğrulandı.':
      s.created?'Şifreli yedek oluşturuldu ve doğrulandı.':'Son yedekten beri değişiklik yok.');
    if(action==='now')await refresh();
   }catch(error){
    warn(error==='conflict'?'Gönderimi süren bir kayıt var. İşlem tamamlandığında yeniden dene.':action==='verify'?'Bütünlük doğrulanamadı. Önceki yedeklerini koru ve başka bir kopyayla karşılaştır.':
      'İşlem tamamlanamadı. Disk alanını, yedek boyutunu ve Windows hesabını kontrol et.');
   }finally{wait(false)}
 }
 return <article className="panel protection-settings" aria-busy={busy}>
   <h3>Veri koruması</h3>
   {state&&<>
   <p>Veritabanı ve eşitleme önbelleği bu Windows hesabıyla şifrelenir. Yeni bilgisayar için ayrıca taşınabilir yedek oluştur.</p>
    <div className="workspace-quick-links">
      <label>Otomatik yedekleme
       <select disabled={busy} value={state.hours} onChange={e=>void run('set',Number(e.target.value),state.keep)}>
         <option value={0}>{ui("Kapalı","Off")}</option><option value={1}>Saatte bir</option><option value={6}>6 saatte bir</option>
         <option value={24}>Günde bir</option><option value={168}>Haftada bir</option>
       </select>
      </label>
      <label>Saklanacak otomatik yedek
       <select disabled={busy} value={state.keep} onChange={e=>void run('set',state.hours,Number(e.target.value))}>
        {[3,7,14,30].map(n=><option key={n} value={n}>{ui("Son","Last")} {n} kopya</option>)}
       </select>
      </label>
    </div>
    <p>Metis açıkken değişiklik varsa yedek alınır. Sınırı aşan eski otomatik kopyalar sonraki yedek kontrolünde silinir. Elle oluşturulan ve geri yükleme öncesinde alınan kopyalar korunur.</p>
    <p>Son otomatik yedek · {state.last?date(state.last):ui("Henüz yok","None yet")}{state.checked>0?' · Son denetim '+date(state.checked*1000):''}</p>
    <div className="workspace-quick-links">
      <button disabled={busy} className="secondary-button" onClick={()=>void run('now')}>Değişiklikleri yedekle</button>
      <button disabled={busy} className="text-button" onClick={()=>void run('verify')}>Bütünlüğü doğrula</button>
    </div>
   </>}
   <h3>Bu cihazdaki geçmiş</h3>
   <label className="history-switch"><input type="checkbox" checked={history} onChange={e=>{
     try{changeHistory(owner,e.target.checked);remember(e.target.checked);warn('');show('Geçmiş tercihin kaydedildi.')}
     catch{warn('Geçmiş tercihi kaydedilemedi.')}
   }}/> Son açtığım kayıt ve dosyaları hatırla</label>
   {confirm?<div className="workspace-quick-links">
    <span>Bu hesaptaki son kullanılanlar listeleri temizlensin mi? Favoriler ve kayıtlar korunur.</span>
    <button className="secondary-button" onClick={()=>ask(false)}>{ui("Vazgeç","Cancel")}</button>
    <button className="text-button" onClick={()=>{
     try{clearRecent(owner);ask(false);warn('');show('Son kullanılanlar temizlendi.')}
     catch{warn('Geçmiş tamamen temizlenemedi.')}
    }}>{ui("Temizle","Clear")}</button>
   </div>:<button className="text-button" onClick={()=>ask(true)}>Son kullanılanları temizle</button>}
   {busy&&<p role="status">{ui("Kontrol ediliyor…","Checking…")}</p>}
   {message&&<p role="status">{message}</p>}
   {error&&<p className="workspace-error" role="alert">{error}</p>}
 </article>;
}
