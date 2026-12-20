import {ui} from '../ui/language';
import {useState,type FormEvent} from 'react';
import {loginStore} from './login';
import {auth,configured,resetPassword} from './security';
import './security.css';

export function CodePrompt(){
 return <form className="auth-form" onSubmit={e=>{
    e.preventDefault();loginStore.submitCode(String(new FormData(e.currentTarget).get('code')));
 }}>
   <label>{ui("Doğrulayıcı uygulamadaki 6 haneli kod","6-digit authenticator code")}
     <span className="auth-input"><input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus/></span>
   </label>
   <button className="auth-submit">{ui("Girişi doğrula","Verify sign-in")}</button>
   <button type="button" className="auth-cancel" onClick={()=>loginStore.cancel()}>{ui("İptal et","Cancel")}</button>
 </form>
}

export function Recovery({email,back}:{email:string;back:(value:string)=>void}){
 const [address,setAddress]=useState(email);
 const [stage,setStage]=useState<'start'|'reset'|'done'>('start');
 const [note,setNote]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=e.currentTarget;
    const data=new FormData(form);
    const value=(k:string)=>String(data.get(k)??'');
    const op=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    setBusy(true);setNote('');
    try{
      const email=address.trim();
      if(op==='resend'){
        await auth(configured(),'resend',{type:'signup',email});
        setNote(ui("Doğrulama bekleyen bir hesap varsa e-postanı kontrol et.","Check your email if your account is awaiting confirmation."));
      }else if(stage==='start'||op==='again'){
        await auth(configured(),'recover',{email});
        setStage('reset');setNote(ui("Bu adres kayıtlıysa gönderilen kodu aşağıya gir.","If this address is registered, enter the code you received below."));
      }else{
        if(value('password')!==value('confirm'))throw Error(ui("Parolalar eşleşmiyor.","Passwords do not match."));
        await resetPassword(email,value('otp'),value('password'),value('totp'));
        form.reset();setStage('done');setNote(ui("Parolan değişti. Yeni parolanla giriş yap.","Password changed. Sign in with your new password."));
      }
    }catch(e){setNote(e instanceof Error&&!(e instanceof TypeError)?e.message:ui("Bağlantını kontrol edip tekrar dene.","Check your connection and try again."))}
    finally{setBusy(false)}
 }
 return <form className="auth-form" onSubmit={submit}>
   <fieldset disabled={busy}>
     <label>{ui("E-posta","Email")}<span className="auth-input"><input type="email" required readOnly={stage!=='start'} value={address} onChange={e=>setAddress(e.target.value)}/></span></label>
     {stage==='reset'&&<>
       <label>{ui("E-posta kodu","Email code")}<span className="auth-input"><input name="otp" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}"/></span></label>
       <label>{ui("Doğrulayıcı kodu (iki aşamalı giriş açıksa)","Authenticator code (if two-factor authentication is on)")}<span className="auth-input"><input name="totp" inputMode="numeric" pattern="[0-9]{6}"/></span></label>
       {['password','confirm'].map((k,i)=><label key={k}>{i?ui("Yeni parola tekrarı","Confirm new password"):ui("Yeni parola","New password")}<span className="auth-input"><input name={k} type="password" autoComplete="new-password" minLength={8} maxLength={1024} required/></span></label>)}
     </>}
     {note&&<p role="status">{note}</p>}
     {stage!=='done'&&<button className="auth-submit">{stage==='start'?ui("Parola sıfırlama kodu gönder","Send password reset code"):ui("Parolayı kaydet","Save password")}</button>}
     {stage==='start'&&<button className="auth-cancel" value="resend">{ui("Hesap doğrulama e-postasını yeniden gönder","Resend verification email")}</button>}
     {stage==='reset'&&<button className="auth-cancel" value="again" formNoValidate>{ui("Kodu tekrar gönder","Resend code")}</button>}
     <button type="button" className="auth-cancel" onClick={()=>back(address)}>{ui("Girişe dön","Back to sign-in")}</button>
   </fieldset>
 </form>
}
