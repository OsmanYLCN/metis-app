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
    catch{setError(ui("Asistan tercihleri kaydedilemedi.","Could not save assistant preferences."))}
  }
  async function share(){
    if(!latest||busy||latest.shared)return;
    if(!await confirmAction(ui("Son ","Last ")+latest.payload.turns.length+ui(" mesajlaşma, eklediğin metinler ve bu kayda eklenecek yanıtlar buluta aktarılacak. Onaylıyor musun?"," exchanges, attached text and future replies in this record will be uploaded. Continue?"),ui("Eşitlemeyi aç","Enable sync")))return;
    setBusy(true);setError('');
    try{setLatest(await call<Thread>('assistant_share',owner,{id:latest.id,digest:latest.digest,consent:true}))}
    catch(e){setError(e instanceof Error?e.message:ui("Paylaşım açılamadı.","Could not enable sharing."))}
    finally{setBusy(false)}
  }
  return <>
    <h2>{ui("Asistan ayarları","Assistant settings")}</h2>
    <p>{ui("Bu tercihler bu cihazdaki hesabın için kaydedilir.","These preferences apply to your account on this device.")}</p>
    <div className="pref-row"><Settings2 size={18}/><div><strong>{ui("Yanıt kaynağı","Response source")}</strong>
      <p>{options.provider==='demo'?ui("Ücretsiz örnek yanıtlar verir. Bir yapay zekâ modeli kullanmaz.","Free sample responses without an AI model."):options.provider==='ollama'?ui("Onayladığın metinleri yerel modele iletir.","Sends approved text to the local model."):ui("Yalnızca onayladığın metinler gönderilir. API kullanımı ücretli olabilir.","Only approved text is sent. API fees may apply.")}</p></div>
      <select disabled={isPreview} aria-label={ui("Yanıt kaynağı","Response source")} value={options.provider} onChange={e=>update({provider:e.target.value as Provider})}>
        {Object.entries(providers).filter(([p])=>!isPreview||p==='demo').map(([p,title])=><option key={p} value={p}>{title}</option>)}
      </select>
    </div>
    {(options.provider==='personal'||options.provider==='ollama')&&<DeviceSettings key={options.provider} {...{options,owner,update}}/>}
    {options.provider==='openai'&&<div className="pref-row"><MessageCircle size={18}/><div>
      <strong>{ui("Model ·","Model ·")} {info?.configured?info.model:apiError||info?ui("Bağlı değil","Disconnected"):ui("Kontrol ediliyor…","Checking…")}</strong>
      <p>{ui("Modeli ve kullanım sınırlarını Metis sunucusu belirler.","The Metis server sets the model and usage limits.")}</p>
      {info?.configured&&<p>{ui("Bugün","Today")} {info.requestsUsed} / {info.dailyRequests} {ui("istek ·","requests ·")} {info.allowanceUsed.toLocaleString('tr-TR')} / {info.dailyTokenAllowance.toLocaleString('tr-TR')} {ui("token ayrıldı.","tokens reserved.")}</p>}
      {apiError&&<p role="alert">{apiError}</p>}
    </div><button className="text-button" onClick={()=>setReload(n=>n+1)}>{ui("Yenile","Refresh")}</button></div>}
    <details className="ai-access"><summary>{ui("Kayıt erişimi ·","Record access ·")} {options.allow.length} {ui("izin","permissions")}</summary>
      <p>{ui("Seçtiğin alanlarda yalnızca sen arama veya inceleme istediğinde kayıt okunur. İzinleri kapatmak geçmiş mesajları silmez.","Records in selected areas are read only when you request a search or review. Turning off access keeps past messages.")}</p>
      <div>{(Object.keys(permissions) as Access[]).map(k=><label key={k}><input type="checkbox" checked={options.allow.includes(k)}
        onChange={()=>update({allow:options.allow.includes(k)?options.allow.filter(a=>a!==k):[...options.allow,k]})}/>{permissions[k]}</label>)}</div>
    </details>
    <div className="pref-row"><History size={18}/><div><strong>{ui("Geçmişi kapalı başlat","Start without history")}</strong>
      <p>{ui("Asistanı her açtığında önceki mesajları gizler. Kayıtlar silinmez. Bu seçenek açıkken eski mesajlar yeni isteklere eklenmez.","Hide earlier messages when opening the assistant. They remain saved and are excluded from new requests.")}</p></div>
      <button role="switch" className="pref-toggle" aria-label={ui("Geçmişi kapalı başlat","Start without history")} aria-checked={options.hideHistory}
        onClick={()=>update({hideHistory:!options.hideHistory,withHistory:false})}><span/></button>
    </div>
    <div className="pref-row"><History size={18}/><div><strong>{ui("Önceki mesajları kullan","Use previous messages")}</strong>
      <p>{ui("Yanıt için son üç tamamlanmış soru ve yanıtı gönderime ekler. Metinleri göndermeden önce inceleyebilirsin.","Include the last three completed exchanges. Review them before sending.")}</p></div>
      <button role="switch" className="pref-toggle" disabled={options.hideHistory} aria-label={ui("Önceki mesajları kullan","Use previous messages")} aria-checked={options.withHistory}
        onClick={()=>update({withHistory:!options.withHistory})}><span/></button>
    </div>
    <div className="pref-row"><History size={18}/><div><strong>{ui("Arşivdeki mesajları göster","Show archived messages")}</strong>
      <p>{ui("Daha önce arşivlediğin mesajları da aynı akışta görebilirsin. Bu mesajlar modele gönderilmez.","Include archived messages in this feed. They stay out of model requests.")}</p></div>
      <button role="switch" className="pref-toggle" aria-label={ui("Arşivdeki mesajları göster","Show archived messages")} aria-checked={options.includeArchived}
        onClick={()=>update({includeArchived:!options.includeArchived})}><span/></button>
    </div>
    <div className="pref-row"><Cloud size={18}/><div><strong>{ui("Sohbet geçmişi","Chat history")}</strong>
      <p>{ui("Mesajların bu cihazda saklanır ve yerel yedeğe girer.","Messages are stored on this device and included in local backups.")}</p>
      {!isPreview&&latest&&<p>{latest.shared?ui("Son kayıt eşitlemeye açık.","Latest record syncs."):ui("Son kayıt yalnızca bu cihazda.","Latest record is local only.")} {ui("İzin son","Permission covers the last")} {latest.payload.turns.length} {ui("mesajlaşmayı ve aynı kayda eklenecek mesajları kapsar. Yeni kayıtlar en geç 50 mesajlaşmada bir başlar ve ayrıca izin gerektirir.","exchanges and future messages in this record. A new record begins at least every 50 exchanges and needs separate permission.")}</p>}
    </div>{!isPreview&&latest&&!latest.shared?<button className="text-button" disabled={busy} onClick={()=>void share()}>{ui("Eşitlemeye aç","Enable sync")}</button>:
      <button className="text-button" onClick={()=>navigate('Settings:data')}>{ui("Veri ve yedekler","Data and backups")}</button>}</div>
    {error&&<p role="alert">{error}</p>}
    <button className="text-button assistant-open" onClick={()=>navigate('Assistant')}>{ui("Asistanı aç →","Open assistant →")}</button>
  </>;
}
