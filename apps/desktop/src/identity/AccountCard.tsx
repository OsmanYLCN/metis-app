import {SecuritySettings} from './AccountSecurity';
import { useSyncExternalStore,useState,useRef,useEffect,type FormEvent } from 'react';
import {cleanName,type Profile} from './profile';
import { ShieldCheck } from 'lucide-react';
import { loginStore } from './login';

export function AccountCard() {
  const login = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  if (login.phase !== 'signedIn') return null;
  return <><ProfileForm profile={login.profile} localOnly={!!login.localOnly}/><article className="status-card" aria-label="Hesap ve oturum">
    <span className="card-icon sand"><ShieldCheck size={19} /></span>
    <span className="card-caption">Hesap & oturum</span>
    <h3>Oturum açık</h3>
    <p>{login.localOnly ? 'Yerel oturum açık. Bağlantı kurulduğunda hesabın yeniden doğrulanacak.' : login.remembered ? 'Oturumun bu Windows hesabında şifreli saklanıyor.' : 'Uygulamayı tamamen kapattığında yeniden giriş yapman gerekir.'}</p>
    <button className="text-button" onClick={() => void loginStore.signOut()}>Bu cihazdan çıkış yap</button>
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
    if(!firstName||!lastName){setError('Adını ve soyadını kontrol et.');return}
    const c=new AbortController();pending.current=c;
    setSaving(true);setError('');setMessage('');
    try{
      const cached=await loginStore.updateProfile({firstName,lastName},c.signal);
      if(c.signal.aborted)return;
      setFirst(firstName);setLast(lastName);
      setMessage(cached?'Adın ve soyadın kaydedildi.':'Profil kaydedildi. Çevrimdışı görünüm bir sonraki girişte güncellenecek.');
    }catch{if(!c.signal.aborted)setError('Profil güncellenemedi. Bağlantını kontrol edip tekrar dene.')}
    finally{if(!c.signal.aborted)setSaving(false)}
  }
  return <form className="profile-form" onSubmit={save} data-workspace-dirty={dirty} aria-busy={saving}
      onChange={()=>{setMessage('');setError('')}}>
    <fieldset disabled={saving||localOnly}>
      <label>Ad<input required autoComplete="given-name" maxLength={60} value={first} onChange={e=>setFirst(e.target.value)}/></label>
      <label>Soyad<input required autoComplete="family-name" maxLength={60} value={last} onChange={e=>setLast(e.target.value)}/></label>
      <button type="submit" className="primary-button" disabled={!dirty}>{saving?'Kaydediliyor…':'Kaydet'}</button>
    </fieldset>
    {error?<p role="alert">{error}</p>:<p role="status">{localOnly?'Adını değiştirmek için internete bağlan.':message||'Görünen adı boş bırakırsan genel bakışta adın kullanılır.'}</p>}
  </form>;
}
