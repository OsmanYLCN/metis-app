import {ui} from '../ui/language';
import {DeviceSettings} from './DeviceSettings';
import {providers,type Provider} from './device';
import {permissions,type Access} from './preferences';
import './assistant.css';
import {confirmAction} from '../ui/Interactions';
import {isPreview} from '../distribution';
import {useState,useEffect} from 'react';
import {Cloud,History,MessageCircle,Settings2} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {call,status,type Thread,type Status} from './client';
import {historyIndex,preferences,preferencesKey,readSegment,type Preferences} from './preferences';

export function AssistantSettings({owner,navigate}:{owner:TaskOwner;navigate:(s:string)=>void}){
  const [options,setOptions]=useState(()=>preferences(owner));
  const [info,setInfo]=useState<Status|null>(null);
  const [error,setError]=useState(''),[apiError,setApiError]=useState('');
  const [reload,setReload]=useState(0);
  const [latest,setLatest]=useState<Thread|null>(null);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let live=true;
    historyIndex(owner).then(ids=>ids.length?readSegment(owner,ids[0]):null)
      .then(t=>{if(live)setLatest(t)}).catch(e=>{if(live)setError(e.message)});
    const changed=()=>setReload(n=>n+1);
    window.addEventListener('metis-assistant-saved',changed);
    return ()=>{live=false;window.removeEventListener('metis-assistant-saved',changed)};
  },[owner.projectRef,owner.userId,reload]);
  useEffect(()=>{
    const controller=new AbortController();
    setInfo(null);setApiError('');
    if(options.provider==='openai'){
      status(owner,controller.signal).then(s=>{if(!controller.signal.aborted)setInfo(s)})
        .catch(e=>{if(!controller.signal.aborted)setApiError(e.message)});
    }
    return ()=>controller.abort();
  },[owner.projectRef,owner.userId,reload,options.provider]);
  function update(patch:Partial<Preferences>){
    const next={...options,...patch};
    try{localStorage.setItem(preferencesKey(owner),JSON.stringify(next));setOptions(next);setError('')}
    catch{setError('Asistan tercihleri kaydedilemedi.')}
  }
  async function share(){
    if(!latest||busy||latest.shared)return;
    if(!await confirmAction(ui("Son ","Last ")+latest.payload.turns.length+' mesajlaşma, eklediğin metinler ve bu kayda eklenecek yanıtlar buluta aktarılacak. Onaylıyor musun?','Eşitlemeyi aç'))return;
    setBusy(true);setError('');
    try{setLatest(await call<Thread>('assistant_share',owner,{id:latest.id,digest:latest.digest,consent:true}))}
    catch(e){setError(e instanceof Error?e.message:'Paylaşım açılamadı.')}
    finally{setBusy(false)}
  }
  return <>
    <h2>{ui("Asistan ayarları","Assistant settings")}</h2>
    <p>Bu tercihler bu cihazdaki hesabın için kaydedilir.</p>
    <div className="pref-row"><Settings2 size={18}/><div><strong>{ui("Yanıt kaynağı","Response source")}</strong>
      <p>{options.provider==='demo'?'Ücretsiz örnek yanıtlar verir. Bir yapay zekâ modeli kullanmaz.':options.provider==='ollama'?'Onayladığın metinleri yerel modele iletir.':'Yalnızca onayladığın metinler gönderilir. API kullanımı ücretli olabilir.'}</p></div>
      <select disabled={isPreview} aria-label={ui("Yanıt kaynağı","Response source")} value={options.provider} onChange={e=>update({provider:e.target.value as Provider})}>
        {Object.entries(providers).filter(([p])=>!isPreview||p==='demo').map(([p,title])=><option key={p} value={p}>{title}</option>)}
      </select>
    </div>
    {(options.provider==='personal'||options.provider==='ollama')&&<DeviceSettings key={options.provider} {...{options,owner,update}}/>}
    {options.provider==='openai'&&<div className="pref-row"><MessageCircle size={18}/><div>
      <strong>Model · {info?.configured?info.model:apiError||info?'Bağlı değil':ui("Kontrol ediliyor…","Checking…")}</strong>
      <p>Modeli ve kullanım sınırlarını Metis sunucusu belirler.</p>
      {info?.configured&&<p>{ui("Bugün","Today")} {info.requestsUsed} / {info.dailyRequests} istek · {info.allowanceUsed.toLocaleString('tr-TR')} / {info.dailyTokenAllowance.toLocaleString('tr-TR')} token ayrıldı.</p>}
      {apiError&&<p role="alert">{apiError}</p>}
    </div><button className="text-button" onClick={()=>setReload(n=>n+1)}>{ui("Yenile","Refresh")}</button></div>}
    <details className="ai-access"><summary>Kayıt erişimi · {options.allow.length} izin</summary>
      <p>Seçtiğin alanlarda yalnızca sen arama veya inceleme istediğinde kayıt okunur. İzinleri kapatmak geçmiş mesajları silmez.</p>
      <div>{(Object.keys(permissions) as Access[]).map(k=><label key={k}><input type="checkbox" checked={options.allow.includes(k)}
        onChange={()=>update({allow:options.allow.includes(k)?options.allow.filter(a=>a!==k):[...options.allow,k]})}/>{permissions[k]}</label>)}</div>
    </details>
    <div className="pref-row"><History size={18}/><div><strong>{ui("Geçmişi kapalı başlat","Start without history")}</strong>
      <p>Asistanı her açtığında önceki mesajları gizler. Kayıtlar silinmez. Bu seçenek açıkken eski mesajlar yeni isteklere eklenmez.</p></div>
      <button role="switch" className="pref-toggle" aria-label={ui("Geçmişi kapalı başlat","Start without history")} aria-checked={options.hideHistory}
        onClick={()=>update({hideHistory:!options.hideHistory,withHistory:false})}><span/></button>
    </div>
    <div className="pref-row"><History size={18}/><div><strong>{ui("Önceki mesajları kullan","Use previous messages")}</strong>
      <p>Yanıt için son üç tamamlanmış soru ve yanıtı gönderime ekler. Metinleri göndermeden önce inceleyebilirsin.</p></div>
      <button role="switch" className="pref-toggle" disabled={options.hideHistory} aria-label={ui("Önceki mesajları kullan","Use previous messages")} aria-checked={options.withHistory}
        onClick={()=>update({withHistory:!options.withHistory})}><span/></button>
    </div>
    <div className="pref-row"><History size={18}/><div><strong>{ui("Arşivdeki mesajları göster","Show archived messages")}</strong>
      <p>Daha önce arşivlediğin mesajları da aynı akışta görebilirsin. Bu mesajlar modele gönderilmez.</p></div>
      <button role="switch" className="pref-toggle" aria-label={ui("Arşivdeki mesajları göster","Show archived messages")} aria-checked={options.includeArchived}
        onClick={()=>update({includeArchived:!options.includeArchived})}><span/></button>
    </div>
    <div className="pref-row"><Cloud size={18}/><div><strong>Sohbet geçmişi</strong>
      <p>Mesajların bu cihazda saklanır ve yerel yedeğe girer.</p>
      {!isPreview&&latest&&<p>{latest.shared?'Son kayıt eşitlemeye açık.':'Son kayıt yalnızca bu cihazda.'} İzin son {latest.payload.turns.length} mesajlaşmayı ve aynı kayda eklenecek mesajları kapsar. Yeni kayıtlar en geç 50 mesajlaşmada bir başlar ve ayrıca izin gerektirir.</p>}
    </div>{!isPreview&&latest&&!latest.shared?<button className="text-button" disabled={busy} onClick={()=>void share()}>Eşitlemeye aç</button>:
      <button className="text-button" onClick={()=>navigate('Settings:data')}>{ui("Veri ve yedekler","Data and backups")}</button>}</div>
    {error&&<p role="alert">{error}</p>}
    <button className="text-button assistant-open" onClick={()=>navigate('Assistant')}>Asistanı aç →</button>
  </>;
}
