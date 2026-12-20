import {ui} from '../ui/language';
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
   void Promise.resolve().then(()=>loginStore.security().user()).then(u=>{if(alive)setUser(u)}).catch(()=>{if(alive)setError(ui("Hesap bilgileri alınamadı. Bağlantını kontrol et.","Could not load your account. Check your connection."))});
   return()=>{alive=false};
 },[online]);
 const factors=verifiedFactors(user);
 async function run(work:()=>Promise<void>){
   if(busy)return;
   setBusy(true);setError('');setMessage('');
   try{await work()}catch(e){setError(e instanceof Error&&!(e instanceof TypeError)?e.message:ui("Bağlantı kesildi. Durumu kontrol edip tekrar dene.","Disconnected. Check the status and try again."))}
   finally{setBusy(false);setConfirm('')}
 }
 function change(event:FormEvent<HTMLFormElement>,password:boolean){
   event.preventDefault();
   const form=event.currentTarget,data=new FormData(form);
   const value=String(data.get('value'));
   void run(async()=>{
     if(password&&value!==data.get('again'))throw Error(ui("Yeni parolalar eşleşmiyor.","The new passwords do not match."));
     const next=await loginStore.security().change(String(data.get('current')),password?{password:value}:{email:value.trim()});
     setUser(next);form.reset();
     setMessage(password?ui("Parolan değiştirildi.","Password changed."):ui("Gerekli onaylar için eski ve yeni e-posta kutularını kontrol et.","Check your old and new inboxes for confirmation requests."));
   });
 }
 function confirmAction(key:string,title:string,work:()=>Promise<void>){
   return confirm===key?<div className="work-actions">
    <button type="button" className="secondary-button" onClick={()=>void run(work)}>{ui("Onayla ·","Confirm ·")} {title}</button>
    <button type="button" className="text-button" onClick={()=>setConfirm('')}>{ui("Vazgeç","Cancel")}</button>
   </div>:<button type="button" className="text-button" onClick={()=>setConfirm(key)}>{title}</button>
 }
 async function refresh(){setDevices(await loginStore.security().devices())}
 return <section className="account-security">
   <h2>{ui("Güvenlik ve erişim","Security and access")}</h2>
   <LockSettings/>
   {!online?<p>{ui("Çevrimiçi hesap işlemleri için internete bağlan.","Connect to the internet to manage your account.")}</p>:<>
    <fieldset disabled={busy}>
     {[true,false].map(password=><details key={String(password)}>
      <summary>{password?ui("Parolayı değiştir","Change password"):ui("E-posta adresini değiştir","Change email address")}{!password&&user?.email?' · '+user.email:''}</summary>
      <form onSubmit={e=>change(e,password)}>
       <label>{ui("Mevcut parola","Current password")}<input type="password" autoComplete="current-password" name="current" maxLength={1024} required/></label>
       <label>{password?ui("Yeni parola","New password"):ui("Yeni e-posta adresi","New email address")}<input type={password?'password':'email'} name="value" autoComplete={password?'new-password':'email'} minLength={password?8:3} maxLength={password?1024:254} required/></label>
       {password&&<label>{ui("Yeni parola tekrarı","Confirm new password")}<input name="again" type="password" autoComplete="new-password" required/></label>}
       <button className="secondary-button">{password?ui("Parolayı kaydet","Save password"):ui("Değişikliği başlat","Request change")}</button>
      </form>
     </details>)}
     <details>
       <summary>{ui("İki aşamalı giriş","Two-step sign-in")} {user&&(factors.length?ui("· Açık","· On"):ui("· Kapalı","· Off"))}</summary>
       <p>{ui("Girişte parolandan sonra doğrulayıcı uygulamanın ürettiği kod istenir. Telefon değiştirmeden önce doğrulayıcını aktar.","After entering your password, enter the code from your authenticator app. Transfer your authenticator before changing phones.")}</p>
       {!user?<button className="text-button" onClick={()=>void run(async()=>setUser(await loginStore.security().user()))}>{ui("Durumu kontrol et","Check status")}</button>:
         factors.length?factors.map(f=><div key={f.id}>{confirmAction(f.id,ui("Doğrulayıcıyı kaldır","Remove authenticator"),async()=>{
            await loginStore.security().unenroll(f.id);await loginStore.signOut();
         })}</div>):!setup?<button className="secondary-button" onClick={()=>void run(async()=>setSetup(await loginStore.security().enroll()))}>{ui("Doğrulayıcı ekle","Add authenticator")}</button>:null}
       {setup&&<form onSubmit={e=>{
         e.preventDefault();const code=String(new FormData(e.currentTarget).get('code'));
         void run(async()=>{await loginStore.security().verify(setup.id,code);setSetup(undefined);await loginStore.signOut()});
       }}>
         <p>{ui("Kodu uygulamanda tara. Bu ekranı paylaşma. Onaydan sonra tekrar giriş yapacaksın.","Scan the code in your app. Keep this screen private. You will need to sign in again after confirmation.")}</p>
         {qr(setup.totp.qr_code)&&<img width="190" height="190" alt={ui("Doğrulayıcı kurulum kodu","Authenticator setup code")} src={qr(setup.totp.qr_code)}/>}
         <details><summary>{ui("Elle kurulum anahtarı","Manual setup key")}</summary><code>{setup.totp.secret}</code></details>
         <label>{ui("6 haneli kod","6-digit code")}<input name="code" inputMode="numeric" pattern="[0-9]{6}" required autoComplete="one-time-code"/></label>
         <div className="work-actions"><button className="primary-button">{ui("Doğrula ve çıkış yap","Verify and sign out")}</button>
         <button type="button" className="text-button" onClick={()=>void run(async()=>{await loginStore.security().unenroll(setup.id);setSetup(undefined)})}>{ui("İptal et","Cancel")}</button></div>
       </form>}
       {user?.factors?.filter(f=>f.status==='unverified'&&f.factor_type==='totp'&&f.id!==setup?.id).map(f=><div key={f.id}>{confirmAction(f.id,ui("Yarım kalan kurulumu kaldır","Remove incomplete setup"),async()=>{await loginStore.security().unenroll(f.id);setUser(await loginStore.security().user())})}</div>)}
     </details>
     {!isPreview&&<>
     <details>
       <summary>{ui("Cihazlar ve açık oturumlar","Devices and sessions")}</summary>
       <p>{ui("Bir cihazda birden fazla oturum olabilir. Uzaktan çıkış, çevrimdışı kopyaları silmez.","One device may have several sessions. Signing out remotely keeps offline copies on the device.")}</p>
       <div className="work-actions"><button className="secondary-button" onClick={()=>void run(refresh)}>{devices?ui("Yenile","Refresh"):ui("Oturumları göster","Show sessions")}</button>
       {confirmAction('others',ui("Diğer oturumları kapat","Sign out of other sessions"),async()=>{await loginStore.security().others();setMessage(ui("Diğer oturumlar kapatıldı.","Signed out of other sessions."));setDevices(undefined)})}</div>
       {devices?.map(d=><div className="security-device" key={d.session_key}>
         <span>{d.platform}{d.current_device?' · Bu oturum':''}<small>{ui("Başlangıç","Start")} {new Date(d.created_at).toLocaleString('tr-TR')} {ui("· Son yenileme","· Last refresh")} {new Date(d.last_seen).toLocaleString('tr-TR')}</small></span>
         {!d.current_device&&confirmAction(d.session_key,ui("Oturumu kapat","Sign out"),async()=>{await loginStore.security().end(d.session_key);await refresh()})}
       </div>)}
     </details>
     <details>
       <summary>{ui("Hesabı kalıcı olarak sil","Permanently delete account")}</summary>
       <p>{ui("Supabase hesabın ve ona bağlı merkezi kayıtlar silinir. Yerel dosyalar, yedekler ve harici depolardaki kopyalar kalır. Bu işlem geri alınamaz. Önce yedek al. Parolanla giriş yaptıktan sonraki beş dakika içinde onayla.","This permanently deletes your Supabase account and its cloud records. Local files, backups and external copies will remain. Back up first. Confirm within five minutes of signing in with your password.")}</p>
       <form onSubmit={e=>{
         e.preventDefault();const value=String(new FormData(e.currentTarget).get('confirmation'));
         if(confirm!=='delete'){setConfirm('delete');return}
         void run(async()=>{await loginStore.security().remove(value);await loginStore.signOut()});
       }}>
         <label>{ui("Onay için HESABIMI SIL yaz","Type HESABIMI SIL to confirm")}<input required name="confirmation" autoComplete="off" pattern="HESABIMI SIL" onChange={()=>setConfirm('')}/></label>
         <button className="secondary-button">{confirm==='delete'?ui("Kalıcı silmeyi onayla","Confirm permanent deletion"):ui("Hesabı sil","Delete account")}</button>
       </form>
     </details>
     </>}
    </fieldset>
    {(busy||message||error)&&<p className="security-response" role={error?'alert':'status'}>{busy?ui("İşlem sürüyor…","In progress…"):error||message}</p>}
   </>}
 </section>
}
