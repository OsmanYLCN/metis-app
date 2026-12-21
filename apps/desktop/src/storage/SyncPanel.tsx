import {ui} from '../ui/language';
import {useEffect,useRef,useState} from 'react';
import type {TaskOwner} from '../tasks/client';
import {downloadCloud,native,syncEvent,getSyncActivity,type SyncStatus,type SyncActivity} from './sync';

import {FileSyncSettings} from '../files/FileSyncSettings';
import {centralApi} from '../api/health';
type Preview={digest:string;cloudRecords:number;different:number;localOnly:number};
export function SyncPanel({owner,onChange}:{owner:TaskOwner;onChange:()=>Promise<void>}){
 const [status,setStatus]=useState<SyncStatus|null>(null),[preview,setPreview]=useState<Preview|null>(null);
 const [activity,setActivity]=useState<SyncActivity|undefined>(getSyncActivity(owner));
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[confirm,setConfirm]=useState('');
 const mounted=useRef(true),lock=useRef(false),network=useRef<AbortController|null>(null);
 async function refresh(){const s=await native<SyncStatus>('sync_status',{owner});if(mounted.current){setStatus(s);setActivity(getSyncActivity(owner));}}
 useEffect(()=>{mounted.current=true;const update=()=>{void refresh().catch(()=>{});};update();window.addEventListener(syncEvent,update);return()=>{mounted.current=false;network.current?.abort();window.removeEventListener(syncEvent,update);};},[owner.projectRef,owner.userId]);
 async function run(fn:(signal:AbortSignal)=>Promise<void>){
  if(lock.current)return;lock.current=true;setBusy(true);setMessage('');network.current=new AbortController();
  try{await fn(network.current.signal);}
  catch(e){if(mounted.current)setMessage(e instanceof Error?e.message:e==='conflict'?ui("Veri değişti, indirme tamamlanmadı veya bekleyen işlem var. Bulutu yeniden alıp önizlemeyi yenile.","Data changed, download incomplete or operation pending. Fetch cloud data and refresh preview."):ui("İşlem tamamlanamadı; kayıtlar ve gönderim kilidi korunuyor.","Operation failed. Records and upload lock preserved."));}
  finally{network.current=null;lock.current=false;if(mounted.current){setBusy(false);try{await refresh();await onChange();}catch{setMessage(ui("Durum yenilenemedi. Yenile düğmesini kullan.","Could not update status. Select Refresh."));}}}
 }
 async function download(signal:AbortSignal){
  await downloadCloud(owner,signal,n=>{if(mounted.current)setMessage(n+ui(" bulut değişikliği alındı."," cloud changes received."));});
  const p=await native<Preview>('recovery_preview',{owner});if(mounted.current){setPreview(p);setConfirm('');setMessage(ui("Karşılaştırma hazır.","Comparison ready."));}
 }
 return <article className="panel" aria-busy={busy}>
  <h3>{ui("Otomatik eşitleme","Automatic sync")}</h3>
  <p>{ui("Değişiklikler önce bu cihaza kaydedilir. Bağlantı kurulduğunda kayıtlar ve silmeler hesabınla eşitlenir. Aynı alan iki yerde değiştiğinde hangi sürümün kalacağını sen seçersin.","Changes save locally first. When online, records and deletions sync to your account. If both copies change the same field, choose which version to keep.")}</p>
  <p>{ui("Bağlantı ·","Connection ·")} {centralApi?ui("Merkezi sunucu","Central server"):ui("Bu cihazdaki hizmet","Local service")}{ui(". Sohbetler ve finans planı için ayrıca izin vermen gerekir.",". Chats and financial plans require separate permission.")}</p>
  {status&&<p>{status.pending} {ui("bekleyen işlem ·","pending ·")} {status.rejected} {ui("reddedilen işlem ·","rejected ·")} {status.mergeConflicts} {ui("çakışma","conflicts")}</p>}
  <FileSyncSettings key={owner.projectRef+':'+owner.userId} owner={owner}/>
  {status?.paused&&<div>
   <h4>{ui("Yedekten dönüşü uzlaştır","Reconcile restored data")}</h4>
   <p>{ui("Gönderim kilitli. Önce mevcut durumun şifreli güvenlik yedeği alınır; eski görev gönderim geçmişi yeniden kurulmak üzere ayrılır. Sonra bulutun tamamı okunur. Bu işlem buluta yazmaz.","Uploads locked. An encrypted backup is created and the previous task upload history is set aside for rebuilding. All cloud data is then read without uploading anything.")}</p>
   {!status.recovering?<button className="secondary-button" disabled={busy} onClick={()=>void run(async signal=>{await native('recovery_begin',{owner});await download(signal);})}>{ui("Güvenlik yedeği al ve karşılaştırmayı başlat","Back up and compare")}</button>:<button className="secondary-button" disabled={busy} onClick={()=>void run(download)}>{ui("Bulutu al ve önizlemeyi yenile","Fetch cloud data and refresh preview")}</button>}
   {preview&&<>
    <p>{preview.cloudRecords} {ui("bulut kaydı ·","cloud records ·")} {preview.different} {ui("fark · yaklaşık","differences · about")} {preview.localOnly} {ui("yalnızca yerel kayıt.","local-only records.")}</p>
    <p>{ui("Bulutta bulunan kayıtlar için güncel bulut sürümü kullanılacak; bulutta silinenler cihazdan kaldırılacak. Yalnızca bu cihazdaki kayıtlar korunacak. Eski yerel içerik güvenlik yedeğinde kalır. Ayrıntıları aşağıdaki karşılaştırma alanından inceleyebilirsin.","Cloud versions replace matching records. Cloud deletions also remove local copies. Local-only records remain. Earlier data stays in the safety backup. Review details below.")}</p>
    <label>{ui("Onay için BULUTU ESAS AL yaz","Type BULUTU ESAS AL to confirm")}<input value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)} autoComplete="off"/></label>
    <div className="workspace-quick-links">
     <button className="secondary-button" disabled={busy||confirm!=='BULUTU ESAS AL'} onClick={()=>void run(async()=>{await native('recovery_apply',{owner,digest:preview.digest});const p=await native<Preview>('recovery_preview',{owner});if(mounted.current){setPreview(p);setConfirm('');setMessage(ui("Bulut sürümleri uygulandı; yerel kayıtların güvenlik yedeği korundu.","Cloud versions applied. Local safety backup kept."));}})}>{ui("Bulut sürümlerini uygula","Apply cloud versions")}</button>
     <button className="primary-button" disabled={busy||preview.different!==0} onClick={()=>void run(async signal=>{
      await downloadCloud(owner,signal);const fresh=await native<Preview>('recovery_preview',{owner});
      if(fresh.different!==0){if(mounted.current)setPreview(fresh);throw new Error(ui("Bulutta yeni farklar var; önce güncel önizlemeyi uygula.","Cloud changes detected. Apply the latest preview first."));}
      await native('recovery_finish',{owner,digest:fresh.digest});
      if(mounted.current){setPreview(null);setMessage(ui("Uzlaştırma tamamlandı. Eşitleme sürdürülecek.","Reconciliation complete. Sync will resume."));window.dispatchEvent(new Event('metis-sync-settings'));}
     })}>{ui("Uzlaştırmayı bitir ve gönderim kilidini aç","Finish reconciliation and unlock uploads")}</button>
    </div>
   </>}
  </div>}
  {busy&&<button className="text-button" onClick={()=>network.current?.abort()}>{ui("Ağ işlemini durdur","Stop network operation")}</button>}
  {activity&&<p className="section-description">{activity.message}</p>}
  {message&&<p role="status">{message}</p>}
 </article>;
}
