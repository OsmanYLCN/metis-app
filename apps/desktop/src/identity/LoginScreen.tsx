import {ui} from '../ui/language';
import {LanguagePicker} from '../ui/LanguagePicker';
import {Recovery,CodePrompt} from './Recovery';
import {isPreview} from '../distribution';
import {cleanName} from './profile';
import { memo, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from 'lucide-react';
import { loginStore, type LoginView } from './login';
import { loginSettings } from './config';
import './login.css';

const Landscape = memo(function Landscape() {
  return <div className="auth-landscape" aria-hidden="true">
    <svg viewBox="0 0 1440 840" preserveAspectRatio="none" fill="none" stroke="currentColor">
      {Array.from({length: 35}, (_,i) =>
        <path key={i} d={`M-40 ${410+i*13} C250 ${410-i*4}, 275 ${825+i*5}, 705 ${760+i*6} S1160 ${345+i*16}, 1510 ${460+i*7}`}/>)}
    </svg>
  </div>;
});

function Emblem() {
  return <svg className="auth-emblem" width="70" height="70" viewBox="0 0 72 72" fill="none" aria-hidden="true">
    <defs><linearGradient id="metis-silver" x1="12" y1="8" x2="49" y2="39" gradientUnits="userSpaceOnUse">
      <stop stopColor="currentColor"/><stop offset="1" stopColor="currentColor" stopOpacity=".73"/>
    </linearGradient></defs>
    <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="4.4">
      <path d="M9 46 32 58Q36 60 40 58L63 46" stroke="currentColor" opacity=".52"/>
      <path d="M9 35 32 47Q36 49 40 47L63 35" stroke="currentColor" opacity=".81"/>
      <path d="M11 21 32 10Q36 8 40 10L61 21Q66 24 61 27L40 38Q36 40 32 38L11 27Q6 24 11 21Z" fill="url(#metis-silver)"/>
    </g>
  </svg>;
}

export function LoginScreen({session}:{session:LoginView}) {
  const [help,setHelp]=useState(false);
  const [register, setRegister] = useState(false);
  const [email,setEmail] = useState('');
  const [visible,setVisible] = useState(false);
  const [dismissed,setDismissed] = useState<LoginView|null>(null);
  const [error,setError] = useState('');
  const submittedForm = useRef<HTMLFormElement | null>(null);
  const busy = session.phase !== 'signedOut';
  const restoring = session.phase === 'signingIn' && session.restoring;
  const leaving = session.phase === 'signingOut';
  const configured = loginSettings.kind === 'ready';
  const notice = session.phase === 'signedOut' && dismissed !== session ? session : null;
  const signup = register && !notice?.confirmation;
  const message = !configured ? ui("Metis hesap bağlantısı yapılandırılmamış. Uygulamanın bağlantı ayarlarını kontrol et.","Account connection is not configured. Check the app connection settings.")
    : error || notice?.message;
  useEffect(() => {
    document.title = (signup ? ui("Hesap oluştur","Create account") : ui("Giriş yap","Sign in")) + ' · Metis';
  }, [signup]);
  useEffect(() => {
    if (session.phase === 'signedOut' && session.confirmation) setRegister(false);
  }, [session]);
  // Success unmounts the form. On rejection or cancellation, clear only the submitted fields.
  useLayoutEffect(() => {
    if (session.phase !== 'signedOut' || !submittedForm.current) return;
    submittedForm.current.querySelectorAll<HTMLInputElement>('input[name="password"], input[name="confirm"]')
      .forEach(field => { field.value = ''; });
    submittedForm.current = null;
  }, [session]);

  function switchMode() {
    setRegister(!signup);
    setVisible(false);
    setDismissed(session);
    setError('');
  }
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !configured) return;
    const data = new FormData(event.currentTarget);
    const secret = String(data.get('password') ?? '');
    const profile={firstName:cleanName(data.get('firstName')),lastName:cleanName(data.get('lastName'))};
    if(signup&&(!profile.firstName||!profile.lastName)){
      setError(ui("Adını ve soyadını gir.","Enter your first and last names."));
      event.currentTarget.querySelector<HTMLInputElement>(profile.firstName?'#account-lastName':'#account-firstName')?.focus();
      return;
    }
    if (signup && data.get('confirm') !== secret) {
      setError(ui("Parolalar eşleşmiyor. İkinci parolayı kontrol et.","Passwords do not match. Check the second password."));
      event.currentTarget.querySelector<HTMLInputElement>('#account-confirm')?.focus();
      return;
    }
    setError('');
    setVisible(false);
    submittedForm.current = event.currentTarget;
    if (signup) void loginStore.signUp(email, secret,profile);
    else void loginStore.signIn(email, secret, data.get('remember') === 'on');
  }

  return <main className="auth-screen" aria-labelledby="auth-title">
    <Landscape/>
    {!busy&&!help&&<LanguagePicker login/>}
    <section className={signup?"auth-panel auth-signup":"auth-panel"}>
      <header className="auth-brand">
        <Emblem/>
        <h1 id="auth-title">Metis</h1>
        <p>{restoring ? ui("Oturumun doğrulanıyor…","Verifying your session…") : leaving ? ui("Çıkış yapılıyor…","Signing out…") :
          isPreview ? ui("Ön izleme · Kayıtların yalnızca bu cihazda saklanır.","Preview · Records are stored only on this device.") :
          signup ? ui("Kişisel çalışma alanını oluştur.","Create your personal workspace.") : ui("Kişisel çalışma alanına giriş yap.","Sign in to your personal workspace.")}</p>
      </header>
      {session.phase==='signingIn'&&session.challenge?<CodePrompt/>:
       help&&!busy?<Recovery email={email} back={value=>{setEmail(value);setHelp(false);setDismissed(session);setError('')}}/>:
       restoring || leaving ? <div className="auth-wait" role="status">
        <LoaderCircle className="spin" size={22} aria-hidden="true"/>
        {restoring && <button type="button" onClick={() => loginStore.cancel()}>{ui("Girişi iptal et","Cancel sign-in")}</button>}
      </div> :
      <form key={signup ? 'signup' : 'login'} className="auth-form" onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={busy || !configured}>
          {signup&&<div className="auth-names">
            {[['firstName',ui("Ad","First name"),'given-name'],['lastName',ui("Soyad","Last name"),'family-name']].map(([name,label,complete])=>
              <div className="auth-field" key={name}>
                <label htmlFor={'account-'+name}>{label}</label>
                <div className="auth-input"><input id={'account-'+name} name={name} autoComplete={complete}
                  maxLength={60} required onChange={()=>setError('')}/></div>
              </div>)}
          </div>}
          <div className="auth-field">
            <label htmlFor="account-email">{ui("E-posta","Email")}</label>
            <div className="auth-input"><Mail size={18}/>
              <input id="account-email" name="email" type="email" value={email} onChange={e=>setEmail(e.target.value)}
                autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={254} required/>
            </div>
          </div>
          <div className="auth-field">
            <label htmlFor="account-password">{ui("Parola","Password")}</label>
            <div className="auth-input"><LockKeyhole size={18}/>
              <input id="account-password" name="password" type={visible&&!busy?'text':'password'}
                autoComplete={signup?'new-password':'current-password'} maxLength={1024} required/>
              <button type="button" aria-label={visible?ui("Parolayı gizle","Hide password"):ui("Parolayı göster","Show password")} aria-pressed={visible}
                onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>
            </div>
          </div>
          {signup ? <div className="auth-field">
            <label htmlFor="account-confirm">{ui("Parola tekrarı","Confirm password")}</label>
            <div className="auth-input"><LockKeyhole size={18}/>
              <input id="account-confirm" name="confirm" type={visible&&!busy?'text':'password'} autoComplete="new-password"
                maxLength={1024} required onChange={()=>setError('')}/>
            </div>
          </div> : loginStore.canRemember() && <label className="auth-remember">
            <input name="remember" type="checkbox" title={ui("Bu cihazda son doğrulamadan sonra 7 gün çevrimdışı açabilirsin.","You can open Metis offline for 7 days after verification on this device.")}/> {ui("Beni hatırla","Remember me")}
          </label>}
          {message && <div role={notice?.confirmation||notice?.retryClear===false&&!error?'status':'alert'} className="auth-message">
            {message}
            {notice?.retrySaved && <button type="button" onClick={()=>void loginStore.restore()}>{ui("Kayıtlı oturumu tekrar dene","Retry saved session")}</button>}
            {notice?.retryClear && <button type="button" onClick={()=>void loginStore.signOut()}>{ui("Cihazdaki oturumu sil","Remove session on this device")}</button>}
          </div>}
          <button className="auth-submit" type="submit">
            {busy ? <><LoaderCircle className="spin" size={18}/>{signup?ui("Hesap oluşturuluyor…","Creating account…"):ui("Giriş yapılıyor…","Signing in…")}</> :
              <>{signup?ui("Hesap oluştur","Create account"):ui("Giriş yap","Sign in")}<ArrowRight size={18}/></>}
          </button>
        </fieldset>
        {!busy&&!signup&&configured&&<button type="button" className="auth-cancel" onClick={()=>setHelp(true)}>{ui("Parolamı unuttum · Doğrulama e-postası","Forgot password · Verification email")}</button>}
        {busy ? <button type="button" className="auth-cancel" onClick={()=>loginStore.cancel()}>{ui("İptal et","Cancel")}</button> :
          <p className="auth-switch">{signup?ui("Zaten hesabın var mı?","Already have an account?"):ui("Hesabın yok mu?","New to Metis?")} <button type="button" onClick={switchMode}>{signup?ui("Giriş yap","Sign in"):ui("Hesap oluştur","Create account")}</button></p>}
      </form>}
    </section>
  </main>;
}
