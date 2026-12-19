import {useEffect,useState} from 'react';
import type {TaskOwner} from '../tasks/client';
import {fileActivity,fileStatus,preferences,savePreferences,type FilePreferences} from './fileSync';

export function FileSyncSettings({owner}:{owner:TaskOwner}){
 const [settings,set]=useState(()=>preferences(owner));
 const [message,show]=useState(()=>fileStatus(owner));
 useEffect(()=>{
  const refresh=()=>show(fileStatus(owner));
  window.addEventListener(fileActivity,refresh);
  return ()=>window.removeEventListener(fileActivity,refresh);
 },[owner]);
 function toggle(change:Partial<FilePreferences>){
  const next={...settings,...change};
  try{savePreferences(owner,next);set(next)}
  catch{show('Tercih kaydedilemedi. Cihazın depolama ayarlarını kontrol et.')}
 }
 return <fieldset className="file-sync-settings">
  <legend>Dosya içerikleri</legend>
  <p>Bu hesaba ve cihaza özel. Açtığında mevcut dosyalar da aktarılır. Dosya başına sınır 20 MB.</p>
  <label><input type="checkbox" checked={settings.up} onChange={e=>toggle({up:e.target.checked})}/> Dosyalarımı buluta otomatik yükle</label>
  <label><input type="checkbox" checked={settings.down} onChange={e=>toggle({down:e.target.checked})}/> Buluttaki dosyaları bu cihaza otomatik indir</label>
  {message&&<p role="status">{message}</p>}
 </fieldset>;
}
