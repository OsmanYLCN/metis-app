import {useState,type FormEvent} from 'react';
import {loginStore} from './login';
import {auth,configured,resetPassword} from './security';
import './security.css';

export function CodePrompt(){
 return <form className="auth-form" onSubmit={e=>{
    e.preventDefault();loginStore.submitCode(String(new FormData(e.currentTarget).get('code')));
 }}>
   <label>Doğrulayıcı uygulamadaki 6 haneli kod
     <span className="auth-input"><input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus/></span>
   </label>
   <button className="auth-submit">Girişi doğrula</button>
   <button type="button" className="auth-cancel" onClick={()=>loginStore.cancel()}>İptal et</button>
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
        setNote('Doğrulama bekleyen bir hesap varsa e-postanı kontrol et.');
      }else if(stage==='start'||op==='again'){
        await auth(configured(),'recover',{email});
        setStage('reset');setNote('Bu adres kayıtlıysa gönderilen kodu aşağıya gir.');
      }else{
        if(value('password')!==value('confirm'))throw Error('Parolalar eşleşmiyor.');
        await resetPassword(email,value('otp'),value('password'),value('totp'));
        form.reset();setStage('done');setNote('Parolan değişti. Yeni parolanla giriş yap.');
      }
    }catch(e){setNote(e instanceof Error&&!(e instanceof TypeError)?e.message:'Bağlantını kontrol edip tekrar dene.')}
    finally{setBusy(false)}
 }
 return <form className="auth-form" onSubmit={submit}>
   <fieldset disabled={busy}>
     <label>E-posta<span className="auth-input"><input type="email" required readOnly={stage!=='start'} value={address} onChange={e=>setAddress(e.target.value)}/></span></label>
     {stage==='reset'&&<>
       <label>E-posta kodu<span className="auth-input"><input name="otp" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}"/></span></label>
       <label>Doğrulayıcı kodu (iki aşamalı giriş açıksa)<span className="auth-input"><input name="totp" inputMode="numeric" pattern="[0-9]{6}"/></span></label>
       {['password','confirm'].map((k,i)=><label key={k}>{i?'Yeni parola tekrarı':'Yeni parola'}<span className="auth-input"><input name={k} type="password" autoComplete="new-password" minLength={8} maxLength={1024} required/></span></label>)}
     </>}
     {note&&<p role="status">{note}</p>}
     {stage!=='done'&&<button className="auth-submit">{stage==='start'?'Parola sıfırlama kodu gönder':'Parolayı kaydet'}</button>}
     {stage==='start'&&<button className="auth-cancel" value="resend">Hesap doğrulama e-postasını yeniden gönder</button>}
     {stage==='reset'&&<button className="auth-cancel" value="again" formNoValidate>Kodu tekrar gönder</button>}
     <button type="button" className="auth-cancel" onClick={()=>back(address)}>Girişe dön</button>
   </fieldset>
 </form>
}
