import {ui} from '../ui/language';
import {useEffect,useRef,useState} from 'react';
import {KeyRound,Cpu} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {device} from './device';
import type {Preferences} from './preferences';
import {confirmAction} from '../ui/Interactions';

export function DeviceSettings({owner,options,update}:{owner:TaskOwner;options:Preferences;update:(p:Partial<Preferences>)=>void}){
  const [models,list]=useState<string[]>([]),[saved,set]=useState(false);
  const [busy,lock]=useState(false),[error,fail]=useState(''),[reload,refresh]=useState(0);
  const input=useRef<HTMLInputElement>(null);
  const local=options.provider==='ollama';
  useEffect(()=>{
    let live=true;
    lock(true);fail('');
    const read=local?device<string[]>(owner,'models').then(v=>{if(live)list(v)}):
      device<boolean>(owner,'status').then(v=>{if(live)set(v)});
    read.catch(e=>{if(live)fail(e.message)}).finally(()=>{if(live)lock(false)});
    return ()=>{live=false};
  },[owner.projectRef,owner.userId,local,reload]);
  async function change(clear:boolean){
    if(busy||clear&&!await confirmAction(ui("Bu hesabın kişisel anahtarı cihazdan kaldırılsın mı?","Remove this account’s personal key from this device?"),ui("Kaldır","Remove")))return;
    lock(true);fail('');
    try{
      const key=input.current?.value.trim();
      if(input.current)input.current.value='';
      set(await device<boolean>(owner,clear?'remove':'save',clear?{}:{key}));
    }catch(e){fail((e as Error).message)}finally{lock(false)}
  }
  return <>
    {local?<div className="pref-row"><Cpu size={18}/><div><strong>{ui("Bu bilgisayardaki modeller","Models on this computer")}</strong>
      <p>{ui("Ollama’yı açıp bir yerel model kur. Metis yalnızca 127.0.0.1 üzerindeki Ollama servisine bağlanır.","Start Ollama and install a local model. Metis only connects to Ollama on 127.0.0.1.")}</p>
      {!busy&&!error&&!models.length&&<small>{ui("Kurulu yerel model bulunamadı.","No installed local model found.")}</small>}
      <button className="text-button" disabled={busy} onClick={()=>refresh(reload+1)}>{ui("Listeyi yenile","Refresh list")}</button></div>
      <select aria-label={ui("Ollama modeli","Ollama model")} value={options.ollama} disabled={busy} onChange={e=>update({ollama:e.target.value})}>
        <option value="">{ui("Model seç","Choose model")}</option>{models.map(m=><option key={m}>{m}</option>)}
      </select>
    </div>:<>
      <div className="pref-row"><Cpu size={18}/><div><strong>{ui("OpenAI model adı","OpenAI model name")}</strong><p>{ui("Hesabında erişimin olan sohbet modelinin kimliğini yaz. Kullanım kişisel hesabına yansır.","Enter a chat model ID you can access. Usage is billed to your personal account.")}</p></div>
        <input aria-label={ui("OpenAI model adı","OpenAI model name")} maxLength={100} value={options.personal} onChange={e=>update({personal:e.target.value.trim()})}/></div>
      <div className="pref-row"><KeyRound size={18}/><div><strong>{saved?ui("Anahtar cihazda kayıtlı","Key saved on device"):ui("Kişisel API anahtarı","Personal API key")}</strong>
        <p>{ui("Windows kullanıcı hesabınla şifrelenir. Yedeğe ve eşitlemeye girmez. Kaydederken API isteği yapılmaz.","Encrypted for your Windows account and excluded from backups and sync. Saving makes no API request.")}</p>
        <form className="ai-key" onSubmit={e=>{e.preventDefault();void change(false)}}>
          <input aria-label={ui("Kişisel API anahtarı","Personal API key")} ref={input} disabled={busy} maxLength={512} type="password" required autoComplete="off" spellCheck={false}/>
          <button disabled={busy} className="secondary-button">{saved?ui("Değiştir","Change"):ui("Kaydet","Save")}</button>
          {saved&&<button disabled={busy} type="button" className="text-button" onClick={()=>change(true)}>{ui("Kaldır","Remove")}</button>}
        </form></div></div>
    </>}
    {error&&<p role="alert">{error}</p>}
  </>
}
