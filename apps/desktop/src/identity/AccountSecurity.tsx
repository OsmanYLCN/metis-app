import {isPreview} from '../distribution';
import {useEffect,useState,useSyncExternalStore,type FormEvent} from 'react';
import {loginStore} from './login';
import {LockSettings} from './DeviceLock';
import {verifiedFactors,type Account,type Session} from './security';

type Setup={id:string;totp:{secret:string;qr_code:string}};
function qr(data:string){
 if(data.startsWith('data:image/svg+xml,'))return data;
 if(data.trim().startsWith('<svg'))return 'data:image/svg+xml,'+encodeURIComponent(data);
 return undefined;
}
export function SecuritySettings(){
 const login=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
 const [user,setUser]=useState<Account>(),[devices,setDevices]=useState<Session[]>();
 const [setup,setSetup]=useState<Setup>(),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [error,setError]=useState(''),[confirm,setConfirm]=useState('');
 const online=login.phase==='signedIn'&&!login.localOnly;
 useEffect(()=>{
   if(!online)return;
   let alive=true;
   void Promise.resolve().then(()=>loginStore.security().user()).then(u=>{if(alive)setUser(u)}).catch(()=>{if(alive)setError('Hesap bilgileri alınamadı. Bağlantını kontrol et.')});
   return()=>{alive=false};
 },[online]);
 const factors=verifiedFactors(user);
 async function run(work:()=>Promise<void>){
   if(busy)return;
   setBusy(true);setError('');setMessage('');
   try{await work()}catch(e){setError(e instanceof Error&&!(e instanceof TypeError)?e.message:'Bağlantı kesildi. Durumu kontrol edip tekrar dene.')}
   finally{setBusy(false);setConfirm('')}
 }
 function change(event:FormEvent<HTMLFormElement>,password:boolean){
   event.preventDefault();
   const form=event.currentTarget,data=new FormData(form);
   const value=String(data.get('value'));
   void run(async()=>{
     if(password&&value!==data.get('again'))throw Error('Yeni parolalar eşleşmiyor.');
     const next=await loginStore.security().change(String(data.get('current')),password?{password:value}:{email:value.trim()});
     setUser(next);form.reset();
     setMessage(password?'Parolan değiştirildi.':'Gerekli onaylar için eski ve yeni e-posta kutularını kontrol et.');
   });
 }
 function confirmAction(key:string,title:string,work:()=>Promise<void>){
   return confirm===key?<div className="work-actions">
    <button type="button" className="secondary-button" onClick={()=>void run(work)}>Onayla · {title}</button>
    <button type="button" className="text-button" onClick={()=>setConfirm('')}>Vazgeç</button>
   </div>:<button type="button" className="text-button" onClick={()=>setConfirm(key)}>{title}</button>
 }
 async function refresh(){setDevices(await loginStore.security().devices())}
 return <section className="account-security">
   <h2>Güvenlik ve erişim</h2>
   <LockSettings/>
   {!online?<p>Çevrimiçi hesap işlemleri için internete bağlan.</p>:<>
    <fieldset disabled={busy}>
     {[true,false].map(password=><details key={String(password)}>
      <summary>{password?'Parolayı değiştir':'E-posta adresini değiştir'}{!password&&user?.email?' · '+user.email:''}</summary>
      <form onSubmit={e=>change(e,password)}>
       <label>Mevcut parola<input type="password" autoComplete="current-password" name="current" maxLength={1024} required/></label>
       <label>{password?'Yeni parola':'Yeni e-posta adresi'}<input type={password?'password':'email'} name="value" autoComplete={password?'new-password':'email'} minLength={password?8:3} maxLength={password?1024:254} required/></label>
       {password&&<label>Yeni parola tekrarı<input name="again" type="password" autoComplete="new-password" required/></label>}
       <button className="secondary-button">{password?'Parolayı kaydet':'Değişikliği başlat'}</button>
      </form>
     </details>)}
     <details>
       <summary>İki aşamalı giriş {user&&(factors.length?'· Açık':'· Kapalı')}</summary>
       <p>Girişte parolandan sonra doğrulayıcı uygulamanın ürettiği kod istenir. Telefon değiştirmeden önce doğrulayıcını aktar.</p>
       {!user?<button className="text-button" onClick={()=>void run(async()=>setUser(await loginStore.security().user()))}>Durumu kontrol et</button>:
         factors.length?factors.map(f=><div key={f.id}>{confirmAction(f.id,'Doğrulayıcıyı kaldır',async()=>{
            await loginStore.security().unenroll(f.id);await loginStore.signOut();
         })}</div>):!setup?<button className="secondary-button" onClick={()=>void run(async()=>setSetup(await loginStore.security().enroll()))}>Doğrulayıcı ekle</button>:null}
       {setup&&<form onSubmit={e=>{
         e.preventDefault();const code=String(new FormData(e.currentTarget).get('code'));
         void run(async()=>{await loginStore.security().verify(setup.id,code);setSetup(undefined);await loginStore.signOut()});
       }}>
         <p>Kodu uygulamanda tara. Bu ekranı paylaşma. Onaydan sonra tekrar giriş yapacaksın.</p>
         {qr(setup.totp.qr_code)&&<img width="190" height="190" alt="Doğrulayıcı kurulum kodu" src={qr(setup.totp.qr_code)}/>}
         <details><summary>Elle kurulum anahtarı</summary><code>{setup.totp.secret}</code></details>
         <label>6 haneli kod<input name="code" inputMode="numeric" pattern="[0-9]{6}" required autoComplete="one-time-code"/></label>
         <div className="work-actions"><button className="primary-button">Doğrula ve çıkış yap</button>
         <button type="button" className="text-button" onClick={()=>void run(async()=>{await loginStore.security().unenroll(setup.id);setSetup(undefined)})}>İptal et</button></div>
       </form>}
       {user?.factors?.filter(f=>f.status==='unverified'&&f.factor_type==='totp'&&f.id!==setup?.id).map(f=><div key={f.id}>{confirmAction(f.id,'Yarım kalan kurulumu kaldır',async()=>{await loginStore.security().unenroll(f.id);setUser(await loginStore.security().user())})}</div>)}
     </details>
     {!isPreview&&<>
     <details>
       <summary>Cihazlar ve açık oturumlar</summary>
       <p>Bir cihazda birden fazla oturum olabilir. Uzaktan çıkış, çevrimdışı kopyaları silmez.</p>
       <div className="work-actions"><button className="secondary-button" onClick={()=>void run(refresh)}>{devices?'Yenile':'Oturumları göster'}</button>
       {confirmAction('others','Diğer oturumları kapat',async()=>{await loginStore.security().others();setMessage('Diğer oturumlar kapatıldı.');setDevices(undefined)})}</div>
       {devices?.map(d=><div className="security-device" key={d.session_key}>
         <span>{d.platform}{d.current_device?' · Bu oturum':''}<small>Başlangıç {new Date(d.created_at).toLocaleString('tr-TR')} · Son yenileme {new Date(d.last_seen).toLocaleString('tr-TR')}</small></span>
         {!d.current_device&&confirmAction(d.session_key,'Oturumu kapat',async()=>{await loginStore.security().end(d.session_key);await refresh()})}
       </div>)}
     </details>
     <details>
       <summary>Hesabı kalıcı olarak sil</summary>
       <p>Supabase hesabın ve ona bağlı merkezi kayıtlar silinir. Yerel dosyalar, yedekler ve harici depolardaki kopyalar kalır. Bu işlem geri alınamaz. Önce yedek al. Parolanla giriş yaptıktan sonraki beş dakika içinde onayla.</p>
       <form onSubmit={e=>{
         e.preventDefault();const value=String(new FormData(e.currentTarget).get('confirmation'));
         if(confirm!=='delete'){setConfirm('delete');return}
         void run(async()=>{await loginStore.security().remove(value);await loginStore.signOut()});
       }}>
         <label>Onay için HESABIMI SIL yaz<input required name="confirmation" autoComplete="off" pattern="HESABIMI SIL" onChange={()=>setConfirm('')}/></label>
         <button className="secondary-button">{confirm==='delete'?'Kalıcı silmeyi onayla':'Hesabı sil'}</button>
       </form>
     </details>
     </>}
    </fieldset>
    {(busy||message||error)&&<p className="security-response" role={error?'alert':'status'}>{busy?'İşlem sürüyor…':error||message}</p>}
   </>}
 </section>
}
