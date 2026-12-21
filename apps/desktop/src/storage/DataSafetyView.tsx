import {ui} from '../ui/language';
import {desktopSessionReady} from '../desktop/session';
import {isPreview} from '../distribution';
import { ProtectionPanel } from './Protection';
import { PortableBackup } from './PortableBackup';
import { ConflictPanel } from './ConflictPanel';
import { SyncPanel } from './SyncPanel';
import { CloudUpload } from './CloudUpload';
import { CloudInbox } from './CloudInbox';
import { syncEvent } from './sync';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Database, Download, RefreshCw } from 'lucide-react';
import { loginStore } from '../identity/login';
import { loginSettings } from '../identity/config';
import type { TaskOwner } from '../tasks/client';

type DeliveryStatus = { paused: boolean; pending: number; conflicts: number; uncertain: number };
type Count = { name: string; count: number };
type Backup = { id: string; createdAt: string; counts: Count[]; bytes: number };
type Listing = { directory: string; items: Backup[]; unreadable: number; paused: boolean };
export type RestorePreview = { backup: Backup; currentCounts: Count[]; currentDigest: string; backupDigest: string };
const names: Record<string, string> = { assistant_threads:ui("Asistan sohbetleri","Assistant chats"),assistant_permissions:ui("Sohbet eşitleme izinleri","Chat sync permissions"),assistant_receipts:ui("Asistan işlem kayıtları","Assistant activity"),automation_rules:ui("Otomasyon kuralları","Automation rules"),automation_runs:ui("Otomasyon çalışma geçmişi","Automation run history"),automation_messages:ui("Otomasyon bildirimleri","Automation notifications"), file_records:ui("Dosyalar ve klasörler","Files and folders"),file_chunks:ui("Yerel dosya parçaları","Local file parts"),file_jobs:ui("Dosya aktarım ilerlemesi","File transfer progress"),note_details:ui("Not koleksiyonları ve etiketleri","Note collections and tags"),note_history:ui("Not sürüm geçmişi","Note version history"), money_records:ui("Finans hesapları ve transferler","Accounts and transfers"),money_details:ui("Finans hesap bağlantıları","Financial account links"),money_history:ui("Finans düzeltme geçmişi","Transaction revision history"),cadence_records: ui("Alışkanlıklar, rutinler ve günlük geçmiş","Habits, routines and daily history"), cadence_generated: ui("Tekrarlayan görev üretim geçmişi","Recurring task generation history"), planning_details: ui("Takvim tekrarları ve hedef kaynakları","Recurring events and goal sources"), work_details: ui("Görev ve proje ayrıntıları","Task and project details"), work_history: ui("Görev ve proje geçmişi","Task and project history"), workspace_entries: ui("Notlar ve projeler","Notes and projects"), tasks: ui("Görevler","Tasks"), task_attributes: ui("Görev planları","Task plans"), goals: ui("Hedefler","Goals"), finance_entries: ui("Finans kayıtları","Financial records"), calendar_events: ui("Etkinlikler","Events"), finance_budgets: ui("Bütçeler","Budgets"), notification_state: ui("Hatırlatma tercihleri","Reminder preferences"), task_outbox: ui("Görev gönderim geçmişi","Task upload history"), task_action_outbox: ui("Görev işlem geçmişi","Task action history"), cloud_bindings: ui("Bulut sürüm bağlantıları","Cloud version links") };
function errorText(e: unknown) {
  return e === 'conflict' ? ui("Veri önizlemeden sonra değişti veya sonucu belirsiz bir bulut işlemi var. Listeyi yenile; sürmekte olan gönderimi tamamlamadan geri yükleme yapma.","Data changed after preview or a cloud operation is unconfirmed. Refresh and finish uploads before restoring.")
    : e === 'invalidInput' ? ui("Yedek bu hesap veya uygulama sürümüyle uyumlu değil.","Backup incompatible with this account or app version.")
      : ui("İşlem tamamlanamadı. Yedek dosyasını, disk alanını ve Windows profilini kontrol et.","Could not complete. Check the backup file, disk space and Windows profile.");
}
async function call<T>(command: string, args: Record<string, unknown>): Promise<T> { await desktopSessionReady(); return await window.__TAURI__!.core.invoke(command, args) as T; }
const when = (s: string) => new Date(s).toLocaleString('tr-TR');

export function DataSafetyView({ onAccount }: { onAccount: () => void }) {
  const session = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  if (!window.__TAURI__ || session.phase !== 'signedIn' || session.expiresAt <= Date.now() || loginSettings.kind !== 'ready')
    return <><section className="empty-state"><Database size={32} /><h2>{ui("Veri alanın için giriş yap.","Sign in to access your data.")}</h2><p>{ui("Yedekler yalnızca seçili Metis hesabının yerel kayıtlarını içerir.","Backups include only local data for the selected Metis account.")}</p><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section></>;
  const owner = { projectRef: new URL(loginSettings.config.url).hostname.split('.')[0], userId: session.userId.toLowerCase() };
  return <Board key={owner.projectRef + ':' + owner.userId} owner={owner} />;
}
function Board({ owner }: { owner: TaskOwner }) {
  const [data, setData] = useState<Listing | null>(null), [preview, setPreview] = useState<RestorePreview | null>(null), [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [advanced,setAdvanced]=useState(false);
  const [delivery,setDelivery]=useState<DeliveryStatus|null>(null);

  const lock = useRef(false), mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;let active=true;
    Promise.all([call<Listing>('backup_list',{owner}),call<DeliveryStatus>('delivery_status',{owner})]).then(([v,status])=>{if(active){setData(v);setDelivery(status)}}).catch(e=>{if(active)setError(errorText(e))}).finally(()=>{if(active)setBusy(false)});
    const update=()=>{if(!lock.current)void call<DeliveryStatus>('delivery_status',{owner}).then(v=>{if(active)setDelivery(v)}).catch(()=>{})};
    window.addEventListener(syncEvent,update);
    return () => { active=false;mounted.current = false;window.removeEventListener(syncEvent,update); };
  }, [owner.projectRef, owner.userId]);
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await action(); } catch (e) { if (mounted.current) setError(errorText(e)); }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  }
  async function refresh() { const [v,status] = await Promise.all([call<Listing>('backup_list', { owner }),call<DeliveryStatus>('delivery_status',{owner})]); if (mounted.current){setData(v);setDelivery(status)} }
  async function create() {
    await call<Backup>('backup_create', { owner });
    if (mounted.current) { setNotice(ui("Şifreli yerel yedek oluşturuldu.","Encrypted local backup created.")); setPreview(null); }
    await refresh();
  }
  async function inspect(id: string) {
    const v = await call<RestorePreview>('backup_preview', { owner, id });
    if (mounted.current) { setPreview(v); setConfirmation(''); setNotice(''); }
  }
  async function restore() {
    if (!preview || confirmation !== 'GERİ YÜKLE') return;
    await call('backup_restore', { owner, id: preview.backup.id, currentDigest: preview.currentDigest, backupDigest: preview.backupDigest });
    window.dispatchEvent(new Event('metis-sync-settings'));
    if (mounted.current) { setPreview(null); setConfirmation(''); setNotice(isPreview?ui("Yerel kayıtlar geri yüklendi. Önceki durumun güvenlik yedeği alındı.","Local records restored. Previous state backed up."):ui("Yerel kayıtlar geri yüklendi. Önceki durumun güvenlik yedeği alındı. Buluta gönderim duraklatıldı.","Local records restored. Previous state backed up. Cloud uploads paused.")); }
    await refresh();
  }
  return <section className="data-safety" aria-busy={busy} data-workspace-dirty={busy && lock.current}>
    {isPreview ? <p>{ui("Ön izleme sürümünde yalnızca hesap işlemleri internet kullanır. Çalışma alanın bu bilgisayarda saklanır. Bulut eşitlemesi kapalıdır.","Only account actions use the internet in this preview. Your workspace stays on this computer with cloud sync off.")}</p> : <>
    <SyncPanel owner={owner} onChange={refresh}/>
    {delivery&&!!(delivery.pending||delivery.conflicts||delivery.uncertain)&&<p role="status">{ui("Görevler ·","Tasks ·")} {delivery.pending} {ui("bekleyen ·","pending ·")} {delivery.conflicts} {ui("çakışan ·","conflicts ·")} {delivery.uncertain} {ui("yanıt bekleyen işlem","awaiting confirmation")}</p>}
    <ConflictPanel owner={owner}/>
    </>}
    <ProtectionPanel owner={owner} refresh={refresh}/>
    <PortableBackup owner={owner} inspect={v=>{setPreview(v);setConfirmation('');setNotice('')}}/>
    <div className="workspace-toolbar"><h2>{ui("Bu cihazdaki yedekler","Backups on this device")}</h2><button className="secondary-button" disabled={busy} onClick={() => void run(refresh)}><RefreshCw size={16}/> {ui("Yenile","Refresh")}</button></div>
    <article className="panel"><h3>{ui("Şifreli yerel yedekler","Encrypted local backups")}</h3><p>{ui("Yedek yalnızca bu Metis hesabının kayıtlarını ve gönderim geçmişini içerir; parola ve oturum anahtarlarını içermez. Windows profilinle şifrelenir. Aynı Windows profili ve desteklenen şema sürümüyle geri yüklenebilir; başka cihaza taşınabilir bir yedek değildir.","Includes only this account’s records and upload history. Passwords and session keys are excluded. Encrypted for this Windows profile. Restore requires the same profile and a supported schema. Use a portable backup for another device.")}</p><p>{ui("Dosyalar bu diskte tutulur. Disk arızasına karşı ayrıca güvenli bir konuma kopyalanmalıdır; Windows profilinin kaybında çözülemeyebilir.","Stored on this disk. Copy to a safe location in case of disk failure. Losing the Windows profile may make recovery impossible.")}</p><button className="primary-button" disabled={busy} onClick={() => void run(create)}><Download size={16} /> {ui("Şimdi yerel yedek al","Back up locally now")}</button>{data && <p className="section-description">{ui("Yedek klasörü:","Backup folder")} <code style={{ overflowWrap: 'anywhere' }}>{data.directory}</code></p>}</article>
    {error && <p className="workspace-error" role="alert">{error}</p>}{notice && <p className="workspace-notice" role="status">{notice}</p>}
    {data?.unreadable ? <p role="alert">{data.unreadable} {ui("yedek okunamadı. Dosyalar korunuyor.","unreadable backups. Files kept.")}</p> : null}
    <article className="panel"><h3>{ui("Son 30 yedek","Last 30 backups")}</h3>{!data?.items.length ? <p>{ui("Henüz okunabilir yedek yok.","No readable backup yet.")}</p> : <ul className="overview-list">{data.items.map(b => <li key={b.id}><div><strong>{when(b.createdAt)}</strong><small> · {Math.ceil(b.bytes / 1024)} KB</small></div><button className="text-button" disabled={busy} onClick={() => void run(() => inspect(b.id))}>{ui("Geri yüklemeyi incele","Review restore")}</button></li>)}</ul>}</article>
    {preview && <article className="panel"><h3>{ui("Geri yükleme önizlemesi","Restore preview")}</h3><p>{when(preview.backup.createdAt)} {ui("tarihli yedek, bu hesabın mevcut yerel kayıtlarının yerini alacak. Diğer hesaplar ve bulut verisi değişmez. İşlemden önce mevcut durumun güvenlik yedeği alınır.","backup will replace local data for this account. Other accounts and cloud records stay unchanged. Current data will be backed up first.")}</p><table><thead><tr><th>{ui("Veri","Data")}</th><th>{ui("Şimdi","Now")}</th><th>{ui("Yedekte","In backup")}</th></tr></thead><tbody>{preview.backup.counts.map(c => <tr key={c.name}><td>{names[c.name] ?? c.name}</td><td>{preview.currentCounts.find(v => v.name === c.name)?.count ?? 0}</td><td>{c.count}</td></tr>)}</tbody></table>{!isPreview&&<p>{ui("Eşitleme duraklatılır. Bulutla karşılaştırmayı tamamladığında yeniden başlar.","Sync pauses until the cloud comparison is complete.")}</p>}<label>{ui("Onay için GERİ YÜKLE yaz","Type GERİ YÜKLE to confirm")}<input disabled={busy} value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="off" /></label><div className="workspace-quick-links"><button className="secondary-button" disabled={busy} onClick={() => setPreview(null)}>{ui("Vazgeç","Cancel")}</button><button className="primary-button" disabled={busy || confirmation !== 'GERİ YÜKLE'} onClick={() => void run(restore)}>{ui("Yerel veriyi geri yükle","Restore local data")}</button></div></article>}
    {!isPreview&&<details className="panel data-advanced" onToggle={e=>setAdvanced(e.currentTarget.open)}><summary>{ui("Gelişmiş · Reddedilen işlemler ve bulut karşılaştırması","Advanced · Rejected operations and cloud comparison")}</summary>
      {advanced&&<><CloudUpload owner={owner}/><CloudInbox owner={owner}/></>}
    </details>}
  </section>;
}
