import {ui} from '../ui/language';
import {useState,type ReactNode,type FormEvent} from 'react';
import {Eye,EyeOff,LockKeyhole} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {financeKey,useCloudStatus} from './planCloud';
import {confirmAction} from '../ui/Interactions';

async function verifier(pin:string,salt:string){
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(pin),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),hash:'SHA-256',iterations:600000},key,256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
export function FinanceGate({owner,children,settings}:{owner:TaskOwner;children:ReactNode;settings:boolean}){
  const key=financeKey(owner);
  const [lock,setLock]=useState(()=>localStorage.getItem(key+'.pin'));
  const [locked,setLocked]=useState(!!lock),[hidden,hide]=useState(()=>localStorage.getItem(key+'.mask')==='on');
  const [busy,setBusy]=useState(false),[error,fail]=useState('');
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return;
    const form=e.currentTarget,data=new FormData(form),pin=String(data.get('pin'));
    setBusy(true);fail('');
    try{
      if(lock){
        const [salt,hash]=lock.split(':');
        if(await verifier(pin,salt)!==hash)throw Error(ui("PIN yanlış.","Incorrect PIN."));
        if(locked)setLocked(false);
        else{localStorage.removeItem(key+'.pin');setLock(null)}
      }else{
        if(pin!==data.get('repeat'))throw Error('PIN tekrarını kontrol et.');
        const salt=crypto.randomUUID(),v=salt+':'+await verifier(pin,salt);
        localStorage.setItem(key+'.pin',v);setLock(v);
      }
      form.reset();
    }catch(e){fail((e as Error).message)}finally{setBusy(false)}
  }
  const form=<form className="fp-tools" onSubmit={submit}>
    <label>{lock?'Finans PIN’i':'Yeni PIN'} <input name="pin" type="password" inputMode="numeric" pattern="[0-9]{6,12}" placeholder="6–12 rakam" required autoComplete="off"/></label>
    {!lock&&<label>{ui("Tekrar","Repeat")} <input name="repeat" type="password" inputMode="numeric" required autoComplete="off"/></label>}
    <button disabled={busy} className="secondary-button">{locked?ui("Kilidi aç","Unlock"):lock?'PIN’i kaldır':'PIN belirle'}</button>
    {error&&<span role="alert">{error}</span>}</form>;
  if(locked)return <section><h2>Finans kilitli</h2>{form}</section>;
  return <>
    <div className="fp-tools finance-privacy">
      <button className="text-button" onClick={()=>{localStorage.setItem(key+'.mask',hidden?'off':'on');hide(!hidden)}}>
        {hidden?<Eye size={16}/>:<EyeOff size={16}/>}{hidden?'Tutarları göster':'Tutarları gizle'}</button>
      {lock&&<button className="text-button" onClick={()=>setLocked(true)}><LockKeyhole size={16}/>Kilitle</button>}
    </div>
    {settings&&<details className="finance-security"><summary>Gizlilik ve plan eşitleme</summary>
      <p>PIN bu cihazda Finans ekranını korur. Dosyaları şifrelemez. Finans bölümünden ayrıldığında yeniden kilitlenir.</p>
      {form}<CloudSettings owner={owner}/></details>}
    <div hidden={hidden}>{children}</div>
    {hidden&&<p>Finans içeriği gizlendi.</p>}
  </>
}
function CloudSettings({owner}:{owner:TaskOwner}){
  const {enabled,status,toggle,resolve}=useCloudStatus(owner);
  async function choose(action:'push'|'pull'){
    if(await confirmAction('Diğer kopya değiştirilecek. Önce yerel yedek alman önerilir. Devam edilsin mi?','Kopyayı kullan'))resolve(action);
  }
  return <section><label><input type="checkbox" checked={enabled} onChange={e=>toggle(e.target.checked)}/> Finans planımı hesabımla eşitle</label>
    <p>Gelir, borç, kişi, hedef, yatırım ve günlük sınırlar buluta gönderilir. Kapatınca mevcut bulut kopyası korunur.</p>
    {enabled&&<p role="status">{status.text}</p>}
    {enabled&&status.conflict&&<div className="fp-tools"><button className="secondary-button" onClick={()=>choose('push')}>Bu cihazı kullan</button>
      <button className="secondary-button" onClick={()=>choose('pull')}>Bulutu kullan</button></div>}
  </section>
}
