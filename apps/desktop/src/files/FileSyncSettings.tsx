import {ui} from '../ui/language';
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
  catch{show(ui("Tercih kaydedilemedi. Cihazın depolama ayarlarını kontrol et.","Could not save preference. Check device storage."))}
 }
 return <fieldset className="file-sync-settings">
  <legend>{ui("Dosya içerikleri","File contents")}</legend>
  <p>{ui("Bu hesaba ve cihaza özel. Açtığında mevcut dosyalar da aktarılır. Dosya başına sınır 20 MB.","Applies to this account and device. Enabling also transfers existing files. Limit 20 MB per file.")}</p>
  <label><input type="checkbox" checked={settings.up} onChange={e=>toggle({up:e.target.checked})}/> {ui("Dosyalarımı buluta otomatik yükle","Automatically upload files to the cloud")}</label>
  <label><input type="checkbox" checked={settings.down} onChange={e=>toggle({down:e.target.checked})}/> {ui("Buluttaki dosyaları bu cihaza otomatik indir","Automatically download cloud files to this device")}</label>
  {message&&<p role="status">{message}</p>}
 </fieldset>;
}
