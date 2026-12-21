import {ui} from '../ui/language';
import {SecuritySettings} from './AccountSecurity';
import { useSyncExternalStore,useState,useRef,useEffect,type FormEvent } from 'react';
import {cleanName,type Profile} from './profile';
import { ShieldCheck } from 'lucide-react';
import { loginStore } from './login';

export function AccountCard() {
  const login = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  if (login.phase !== 'signedIn') return null;
  return <><ProfileForm profile={login.profile} localOnly={!!login.localOnly}/><article className="status-card" aria-label={ui("Hesap ve oturum","Account and session")}>
    <span className="card-icon sand"><ShieldCheck size={19} /></span>
    <span className="card-caption">{ui("Hesap & oturum","Account & session")}</span>
    <h3>{ui("Oturum açık","Signed in")}</h3>
    <p>{login.localOnly ? ui("Yerel oturum açık. Bağlantı kurulduğunda hesabın yeniden doğrulanacak.","Signed in locally. Your account will be verified when you reconnect.") : login.remembered ? ui("Oturumun bu Windows hesabında şifreli saklanıyor.","Your session is encrypted for this Windows account.") : ui("Uygulamayı tamamen kapattığında yeniden giriş yapman gerekir.","You will need to sign in again after quitting the app.")}</p>
    <button className="text-button" onClick={() => void loginStore.signOut()}>{ui("Bu cihazdan çıkış yap","Sign out on this device")}</button>
  </article><SecuritySettings/></>;
}

function ProfileForm({profile,localOnly}:{profile?:Profile;localOnly:boolean}){
  const [first,setFirst]=useState(profile?.firstName??'');
  const [last,setLast]=useState(profile?.lastName??'');
  const [message,setMessage]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false);
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  const dirty=first!==(profile?.firstName??'')||last!==(profile?.lastName??'');
  async function save(e:FormEvent){
    e.preventDefault();
    if(saving||localOnly||!dirty)return;
    const firstName=cleanName(first),lastName=cleanName(last);
    if(!firstName||!lastName){setError(ui("Adını ve soyadını kontrol et.","Check your first and last names."));return}
    const c=new AbortController();pending.current=c;
    setSaving(true);setError('');setMessage('');
    try{
      const cached=await loginStore.updateProfile({firstName,lastName},c.signal);
      if(c.signal.aborted)return;
      setFirst(firstName);setLast(lastName);
      setMessage(cached?ui("Adın ve soyadın kaydedildi.","Name saved."):ui('Profil kaydedildi. Çevrimdışı görünüm bir sonraki girişte güncellenecek.','Profile saved. Your offline profile will update at next sign-in.'));
    }catch{if(!c.signal.aborted)setError(ui("Profil güncellenemedi. Bağlantını kontrol edip tekrar dene.","Could not update your profile. Check your connection and try again."))}
    finally{if(!c.signal.aborted)setSaving(false)}
  }
  return <form className="profile-form" onSubmit={save} data-workspace-dirty={dirty} aria-busy={saving}
      onChange={()=>{setMessage('');setError('')}}>
    <fieldset disabled={saving||localOnly}>
      <label>{ui("Ad","First name")}<input required autoComplete="given-name" maxLength={60} value={first} onChange={e=>setFirst(e.target.value)}/></label>
      <label>{ui("Soyad","Last name")}<input required autoComplete="family-name" maxLength={60} value={last} onChange={e=>setLast(e.target.value)}/></label>
      <button type="submit" className="primary-button" disabled={!dirty}>{saving?'Kaydediliyor…':ui("Kaydet","Save")}</button>
    </fieldset>
    {error?<p role="alert">{error}</p>:<p role="status">{localOnly?ui("Adını değiştirmek için internete bağlan.","Connect to the internet to change your name."):message||ui("Görünen adı boş bırakırsan genel bakışta adın kullanılır.","Leave blank to use your first name on the overview.")}</p>}
  </form>;
}
