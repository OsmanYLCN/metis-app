import {useEffect,useSyncExternalStore} from 'react';
import {Download} from 'lucide-react';
import {check,type Update} from '@tauri-apps/plugin-updater';
import {version} from '../../src-tauri/tauri.conf.json';
import {ui} from '../ui/language';
import {confirmAction} from '../ui/Interactions';

const enabled=import.meta.env.VITE_METIS_UPDATER==='enabled'&&!!window.__TAURI__;
const preference='metis.updates.automatic';
function automatic(){
  try{return localStorage.getItem(preference)!=='off'}catch{return false}
}
type Phase='idle'|'checking'|'current'|'available'|'downloading'|'ready'|'installing'|'failed';
type State={phase:Phase;auto:boolean;progress?:number;update?:Update;error?:string};
let state:State={phase:'idle',auto:enabled&&automatic()};
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
function set(patch:Partial<State>){
  state={...state,...patch};
  listeners.forEach(fn=>fn());
}
function useUpdates(){return useSyncExternalStore(subscribe,()=>state)}
let lastAttempt=0;
export async function checkForUpdates(){
  if(!enabled||!navigator.onLine||!['idle','current','failed'].includes(state.phase))return;
  lastAttempt=Date.now();
  set({phase:'checking',error:undefined});
  try{
    const update=await check({timeout:15000});
    if(!update){set({phase:'current'});return}
    set({phase:'available',update});
    if(state.auto)await download();
  }catch{set({phase:'failed'})}
}
async function download(){
  const update=state.update;
  if(!update||state.phase!=='available')return;
  set({phase:'downloading',progress:undefined,error:undefined});
  try{
    let total=0,received=0;
    await update.download(e=>{
      if(e.event==='Started')total=e.data.contentLength??0;
      if(e.event==='Progress'&&total){
        received+=e.data.chunkLength;
        const progress=Math.min(99,Math.floor(received*100/total));
        if(progress!==state.progress)set({progress});
      }
    },{timeout:300000});
    set({phase:'ready'});
  }catch{
    await update.close().catch(()=>{});
    set({phase:'failed',update:undefined,error:ui('Paket indirilemedi veya imzası doğrulanamadı.','Download or signature verification failed.')});
  }
}
export async function installUpdate(){
  const update=state.update;
  if(!update||state.phase!=='ready')return;
  if(!await confirmAction(ui('Metis kapanacak. Çalışmalarını kaydettin mi?','Metis will close. Have you saved your work?'),ui('Kapat ve kur','Close and install')))return;
  if(state.phase!=='ready')return;
  if(document.querySelector('[data-workspace-dirty="true"]')){
    set({error:ui('Önce açık değişiklikleri kaydet.','Save pending changes first.')});return;
  }
  set({phase:'installing',error:undefined});
  try{await update.install()}catch{
    await update.close().catch(()=>{});
    set({phase:'failed',update:undefined,error:ui('Kurulum başlatılamadı.','Could not start installation.')});
  }
}

export function UpdateNotice({navigate}:{navigate:(name:string)=>void}){
  const {phase,auto}=useUpdates();
  useEffect(()=>{
    if(!enabled||!auto)return;
    const run=()=>{if(Date.now()-lastAttempt>=6*3600000)void checkForUpdates()};
    const timer=setInterval(run,6*3600000);
    const retry=()=>{if(state.phase==='failed')void checkForUpdates();else run()};
    window.addEventListener('online',retry);
    run();
    return ()=>{clearInterval(timer);window.removeEventListener('online',retry)};
  },[auto]);
  const label=ui('Yeni sürüm','New version');
  return phase==='ready'||phase==='available'?<button className="nav-item" title={label} aria-label={label}
    onClick={()=>navigate('Settings:updates')}><Download size={18}/><span>{label}</span></button>:null;
}

export function Updates(){
  const {phase,update,auto,progress,error}=useUpdates();
  const messages={
    idle:ui('Güncellemeleri denetleyebilirsin.','Check for new versions.'),
    checking:ui('Denetleniyor…','Checking…'),current:ui('Güncelsin.','You’re up to date.'),
    available:ui('Yeni sürüm var.','Update available.'),
    downloading:ui('İndiriliyor…','Downloading…')+(progress===undefined?'':' '+progress+'%'),
    ready:ui('İmza doğrulandı. Kuruluma hazır.','Signature verified. Ready to install.'),
    installing:ui('Kurulum başlatılıyor…','Starting installer…'),
    failed:ui('Güncelleme denetlenemedi.','Update check failed.')
  };
  return <>
    <h2>Metis · Pre {version}</h2>
    {!enabled?<p>{ui('Bu derlemede güncelleme kanalı kapalı.','Updates are disabled in this build.')}</p>:<>
      <label><input type="checkbox" checked={auto} onChange={e=>{
        const value=e.target.checked;
        try{localStorage.setItem(preference,value?'on':'off');set({auto:value,error:undefined})}
        catch{set({error:ui('Tercih kaydedilemedi.','Could not save preference.')})}
      }}/> {ui('Yeni sürümleri otomatik denetle ve indir','Automatically check for and download updates')}</label>
      <p>{ui('Metis açıkken altı saatte bir denetlenir. Kurulum için onayın istenir.','Checks every six hours while Metis is open. Installation requires your approval.')}</p>
      <p role="status">{error||messages[phase]}</p>
      {update&&<><h3>{ui('Sürüm notları','Release notes')} · {update.version}</h3>
        <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{update.body?.slice(0,6000)}</p></>}
      {phase==='ready'?<button className="primary-button" onClick={installUpdate}>{ui('Güncellemeyi kur','Install update')}</button>:
        phase==='available'?<button className="secondary-button" onClick={download}>{ui('İndir','Download')}</button>:
        <button className="secondary-button" disabled={phase==='checking'||phase==='downloading'||phase==='installing'}
          onClick={()=>navigator.onLine?void checkForUpdates():set({error:ui('İnternet bağlantını kontrol et.','Check your internet connection.')})}>
          {ui('Güncellemeleri denetle','Check for updates')}</button>}
    </>}
  </>;
}
