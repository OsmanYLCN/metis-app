import {ui} from '../ui/language';
import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {desktopSessionReady} from '../desktop/session';
import {loginStore} from './login';
import type {TaskOwner} from '../tasks/client';

type Policy={minutes:number;hello:boolean};
type Action='status'|'save'|'unlock'|'hello'|'remove';
async function invoke(owner:TaskOwner,op:Action,args:object={}){
  await desktopSessionReady();
  try{return await window.__TAURI__!.core.invoke('device_lock',{owner,op,...args}) as Policy|null}
  catch(e){
    const errors:Record<string,string>={pin:ui("PIN yanlış.","Incorrect PIN."),wait:ui("Çok fazla deneme. Biraz bekleyip tekrar dene.","Too many attempts. Wait a moment and try again."),hello:ui("Windows Hello doğrulanamadı. Windows oturum açma seçeneklerini kontrol et.","Windows Hello failed. Check your Windows sign-in options."),invalid:'6–12 haneli bir PIN belirle.',busy:ui("Bir doğrulama sürüyor.","Verification in progress.")};
    throw Error(errors[String(e)]??ui("Kilit bilgisi okunamadı. Oturumunu kontrol et.","Cannot read lock details. Check your session."));
  }
}
type Control={policy:Policy|null;lock:()=>void;save:(remove:boolean,args:object)=>Promise<void>};
const LockContext=createContext<Control|null>(null);

export function DeviceGate({owner,restored,children}:{owner:TaskOwner;restored:boolean;children:ReactNode}){
 const [policy,setPolicy]=useState<Policy|null>();
 const [locked,setLocked]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [revision,retry]=useState(0);
 const seen=useRef(Date.now());
 const initial=useRef(restored);
 const modal=useRef<HTMLDialogElement>(null);
 const [opened,setOpened]=useState(false);
 useEffect(()=>{
   let live=true;
   if(!window.__TAURI__){setPolicy(null);setOpened(true);return}
   invoke(owner,'status').then(p=>{
      if(!live)return;
      const lock=!!p&&initial.current;
      setPolicy(p);setLocked(lock);setOpened(!lock);
   }).catch(()=>{if(live)setError(ui("Kilit ayarları alınamadı. Tekrar dene veya oturumu kapat.","Could not load lock settings. Try again or sign out."))});
   return()=>{live=false};
 },[owner.projectRef,owner.userId,revision]);
 function lock(){seen.current=Date.now();setError('');setLocked(true)}
 useLayoutEffect(()=>{
   if(!locked||!modal.current)return;
   const el=modal.current;
   el.showModal();
   return()=>el.close();
 },[locked]);
 useEffect(()=>{
   if(!policy||locked)return;
   const check=()=>{if(Date.now()-seen.current>=policy.minutes*60000){lock();return true}return false};
   const activity=(e:Event)=>{
      if(!e.isTrusted)return;
      if(check()||e instanceof KeyboardEvent&&e.ctrlKey&&e.shiftKey&&e.code==='KeyL'){
        e.preventDefault();e.stopImmediatePropagation();lock();return;
      }
      seen.current=Date.now();
   };
   const keys=['keydown','pointerdown','pointermove','wheel'];
   keys.forEach(k=>window.addEventListener(k,activity,true));
   const id=window.setInterval(check,1000);
   window.addEventListener('focus',check);
   document.addEventListener('visibilitychange',check);
   return()=>{clearInterval(id);keys.forEach(k=>window.removeEventListener(k,activity,true));window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check)};
 },[policy,locked]);
 async function unlock(pin?:string){
   if(busy)return;
   setBusy(true);setError('');
   try{
     await invoke(owner,pin===undefined?'hello':'unlock',{pin});
     seen.current=Date.now();setOpened(true);setLocked(false);
   }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 if(policy===undefined)return <main className="auth-screen"><section className="auth-panel"><h1>Metis</h1>
   {error?<><p role="alert">{error}</p><button className="text-button" onClick={()=>{setError('');retry(n=>n+1)}}>{ui("Tekrar dene","Try again")}</button>
   <button className="text-button" onClick={()=>void loginStore.signOut()}>{ui("Çıkış yap","Sign out")}</button></>:<p>{ui("Kilit kontrol ediliyor…","Checking lock…")}</p>}
 </section></main>;
 return <LockContext.Provider value={{policy,lock,save:async(remove,args)=>{
   const next=await invoke(owner,remove?'remove':'save',args);seen.current=Date.now();setPolicy(next);
 }}}>
   {opened&&<div style={{display:locked?'none':'contents'}} inert={locked}>{children}</div>}
   {locked&&<dialog ref={modal} className="metis-lock" onCancel={e=>e.preventDefault()} onKeyDown={e=>e.stopPropagation()}>
     <form className="auth-form" onSubmit={e=>{e.preventDefault();const pin=String(new FormData(e.currentTarget).get('pin'));e.currentTarget.reset();void unlock(pin)}}>
       <h1>{ui("Metis kilitli","Metis is locked")}</h1>
       <fieldset disabled={busy}>
        <label>{ui("Bu cihazdaki PIN","PIN for this device")}<span className="auth-input"><input autoFocus required name="pin" type="password" inputMode="numeric" pattern="[0-9]{6,12}" maxLength={12} autoComplete="off"/></span></label>
        {error&&<p role="alert">{error}</p>}
        <button className="auth-submit">{ui("Kilidi aç","Unlock")}</button>
        {policy?.hello&&<button className="auth-cancel" type="button" onClick={()=>void unlock()}>{ui("Windows Hello ile aç","Unlock with Windows Hello")}</button>}
        <button className="auth-cancel" type="button" onClick={()=>void loginStore.signOut()}>{ui("Oturumu kapat","Sign out")}</button>
       </fieldset>
     </form>
   </dialog>}
 </LockContext.Provider>
}

export function LockSettings(){
 const control=useContext(LockContext);
 const [busy,setBusy]=useState(false),[text,setText]=useState('');
 if(!control||!window.__TAURI__)return null;
 const {policy,lock,save}=control;
 return <details>
   <summary>{ui("Uygulama kilidi ·","App lock ·")} {policy?policy.minutes+' dk':ui("Kapalı","Off")}</summary>
   <p>{ui("Bu Windows hesabında kayıtlı oturumu ve açık ekranı korur. Yerel dosyaları şifrelemez. Kısayol Ctrl + Shift + L.","Protects your saved session and screen for this Windows account. Local files remain unchanged. Press Ctrl + Shift + L to lock.")}</p>
   {policy&&<button className="secondary-button" onClick={lock}>{ui("Şimdi kilitle","Lock now")}</button>}
   <form key={JSON.stringify(policy)} onSubmit={async e=>{
     e.preventDefault();
     const form=e.currentTarget,data=new FormData(form),remove=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='remove';
     if(!remove&&data.get('newPin')!==data.get('again')){setText(ui("PIN alanları eşleşmiyor.","PINs do not match."));return}
     setBusy(true);setText('');
     try{
       await save(remove,{pin:data.get('pin'),newPin:data.get('newPin'),minutes:Number(data.get('minutes')),hello:data.has('hello')});
       form.reset();setText(remove?ui("Kilit kaldırıldı.","Lock removed."):ui("Kilit ayarları kaydedildi.","Lock settings saved."));
     }catch(e){setText((e as Error).message)}finally{setBusy(false)}
   }}>
    <fieldset disabled={busy}>
     {policy&&<label>{ui("Geçerli PIN","Current PIN")}<input name="pin" required type="password" autoComplete="off" inputMode="numeric" pattern="[0-9]{6,12}"/></label>}
     <label>{ui("Yeni PIN · 6–12 rakam","New PIN · 6–12 digits")} {policy&&ui("(değişmeyecekse boş bırak)","(leave blank to keep)")}<input type="password" name="newPin" required={!policy} autoComplete="off" inputMode="numeric" pattern="[0-9]{6,12}" maxLength={12}/></label>
     <label>{ui("PIN tekrarı","Confirm PIN")}<input type="password" name="again" required={!policy} autoComplete="off" inputMode="numeric" maxLength={12}/></label>
     <label>{ui("Hareketsiz kalınca kilitle","Lock after inactivity")}<select name="minutes" defaultValue={policy?.minutes??5}>{[1,5,10,15,30,60].map(n=><option key={n} value={n}>{n} {ui("dakika","minutes")}</option>)}</select></label>
     <label className="workspace-check"><input type="checkbox" name="hello" defaultChecked={policy?.hello}/>{ui("Windows Hello ile de aç","Allow Windows Hello")}</label>
     <div className="work-actions"><button className="primary-button">{ui("Kilidi kaydet","Save lock settings")}</button>
     {policy&&<button className="text-button" value="remove" formNoValidate>{ui("Kilidi kaldır","Remove lock")}</button>}</div>
    </fieldset>
   </form>
   {text&&<p role="status">{text}</p>}
 </details>
}
