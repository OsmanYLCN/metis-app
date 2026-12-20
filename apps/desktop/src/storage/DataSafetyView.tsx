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
const names: Record<string, string> = { assistant_threads:'Asistan sohbetleri',assistant_permissions:'Sohbet eşitleme izinleri',assistant_receipts:'Asistan işlem kayıtları',automation_rules:'Otomasyon kuralları',automation_runs:'Otomasyon çalışma geçmişi',automation_messages:ui("Otomasyon bildirimleri","Automation notifications"), file_records:ui("Dosyalar ve klasörler","Files and folders"),file_chunks:'Yerel dosya parçaları',file_jobs:'Dosya aktarım ilerlemesi',note_details:'Not koleksiyonları ve etiketleri',note_history:'Not sürüm geçmişi', money_records:'Finans hesapları ve transferler',money_details:'Finans hesap bağlantıları',money_history:'Finans düzeltme geçmişi',cadence_records: 'Alışkanlıklar, rutinler ve günlük geçmiş', cadence_generated: 'Tekrarlayan görev üretim geçmişi', planning_details: 'Takvim tekrarları ve hedef kaynakları', work_details: 'Görev ve proje ayrıntıları', work_history: 'Görev ve proje geçmişi', workspace_entries: 'Notlar ve projeler', tasks: ui("Görevler","Tasks"), task_attributes: 'Görev planları', goals: ui("Hedefler","Goals"), finance_entries: 'Finans kayıtları', calendar_events: ui("Etkinlikler","Events"), finance_budgets: ui("Bütçeler","Budgets"), notification_state: 'Hatırlatma tercihleri', task_outbox: 'Görev gönderim geçmişi', task_action_outbox: 'Görev işlem geçmişi', cloud_bindings: 'Bulut sürüm bağlantıları' };
function errorText(e: unknown) {
  return e === 'conflict' ? 'Veri önizlemeden sonra değişti veya sonucu belirsiz bir bulut işlemi var. Listeyi yenile; sürmekte olan gönderimi tamamlamadan geri yükleme yapma.'
    : e === 'invalidInput' ? 'Yedek bu hesap veya uygulama sürümüyle uyumlu değil.'
      : 'İşlem tamamlanamadı. Yedek dosyasını, disk alanını ve Windows profilini kontrol et.';
}
async function call<T>(command: string, args: Record<string, unknown>): Promise<T> { await desktopSessionReady(); return await window.__TAURI__!.core.invoke(command, args) as T; }
const when = (s: string) => new Date(s).toLocaleString('tr-TR');

export function DataSafetyView({ onAccount }: { onAccount: () => void }) {
  const session = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  if (!window.__TAURI__ || session.phase !== 'signedIn' || session.expiresAt <= Date.now() || loginSettings.kind !== 'ready')
    return <><section className="empty-state"><Database size={32} /><h2>Veri alanın için giriş yap.</h2><p>Yedekler yalnızca seçili Metis hesabının yerel kayıtlarını içerir.</p><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section></>;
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
    if (mounted.current) { setNotice('Şifreli yerel yedek oluşturuldu.'); setPreview(null); }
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
    if (mounted.current) { setPreview(null); setConfirmation(''); setNotice(isPreview?'Yerel kayıtlar geri yüklendi. Önceki durumun güvenlik yedeği alındı.':'Yerel kayıtlar geri yüklendi. Önceki durumun güvenlik yedeği alındı. Buluta gönderim duraklatıldı.'); }
    await refresh();
  }
  return <section className="data-safety" aria-busy={busy} data-workspace-dirty={busy && lock.current}>
    {isPreview ? <p>Ön izleme sürümünde yalnızca hesap işlemleri internet kullanır. Çalışma alanın bu bilgisayarda saklanır. Bulut eşitlemesi kapalıdır.</p> : <>
    <SyncPanel owner={owner} onChange={refresh}/>
    {delivery&&!!(delivery.pending||delivery.conflicts||delivery.uncertain)&&<p role="status">Görevler · {delivery.pending} bekleyen · {delivery.conflicts} çakışan · {delivery.uncertain} yanıt bekleyen işlem</p>}
    <ConflictPanel owner={owner}/>
    </>}
    <ProtectionPanel owner={owner} refresh={refresh}/>
    <PortableBackup owner={owner} inspect={v=>{setPreview(v);setConfirmation('');setNotice('')}}/>
    <div className="workspace-toolbar"><h2>Bu cihazdaki yedekler</h2><button className="secondary-button" disabled={busy} onClick={() => void run(refresh)}><RefreshCw size={16}/> {ui("Yenile","Refresh")}</button></div>
    <article className="panel"><h3>Şifreli yerel yedekler</h3><p>Yedek yalnızca bu Metis hesabının kayıtlarını ve gönderim geçmişini içerir; parola ve oturum anahtarlarını içermez. Windows profilinle şifrelenir. Aynı Windows profili ve desteklenen şema sürümüyle geri yüklenebilir; başka cihaza taşınabilir bir yedek değildir.</p><p>Dosyalar bu diskte tutulur. Disk arızasına karşı ayrıca güvenli bir konuma kopyalanmalıdır; Windows profilinin kaybında çözülemeyebilir.</p><button className="primary-button" disabled={busy} onClick={() => void run(create)}><Download size={16} /> Şimdi yerel yedek al</button>{data && <p className="section-description">Yedek klasörü: <code style={{ overflowWrap: 'anywhere' }}>{data.directory}</code></p>}</article>
    {error && <p className="workspace-error" role="alert">{error}</p>}{notice && <p className="workspace-notice" role="status">{notice}</p>}
    {data?.unreadable ? <p role="alert">{data.unreadable} yedek okunamadı. Dosyalar korunuyor.</p> : null}
    <article className="panel"><h3>Son 30 yedek</h3>{!data?.items.length ? <p>{ui("Henüz okunabilir yedek yok.","No readable backup yet.")}</p> : <ul className="overview-list">{data.items.map(b => <li key={b.id}><div><strong>{when(b.createdAt)}</strong><small> · {Math.ceil(b.bytes / 1024)} KB</small></div><button className="text-button" disabled={busy} onClick={() => void run(() => inspect(b.id))}>Geri yüklemeyi incele</button></li>)}</ul>}</article>
    {preview && <article className="panel"><h3>Geri yükleme önizlemesi</h3><p>{when(preview.backup.createdAt)} tarihli yedek, bu hesabın mevcut yerel kayıtlarının yerini alacak. Diğer hesaplar ve bulut verisi değişmez. İşlemden önce mevcut durumun güvenlik yedeği alınır.</p><table><thead><tr><th>Veri</th><th>{ui("Şimdi","Now")}</th><th>Yedekte</th></tr></thead><tbody>{preview.backup.counts.map(c => <tr key={c.name}><td>{names[c.name] ?? c.name}</td><td>{preview.currentCounts.find(v => v.name === c.name)?.count ?? 0}</td><td>{c.count}</td></tr>)}</tbody></table>{!isPreview&&<p>Eşitleme duraklatılır. Bulutla karşılaştırmayı tamamladığında yeniden başlar.</p>}<label>Onay için GERİ YÜKLE yaz<input disabled={busy} value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="off" /></label><div className="workspace-quick-links"><button className="secondary-button" disabled={busy} onClick={() => setPreview(null)}>{ui("Vazgeç","Cancel")}</button><button className="primary-button" disabled={busy || confirmation !== 'GERİ YÜKLE'} onClick={() => void run(restore)}>Yerel veriyi geri yükle</button></div></article>}
    {!isPreview&&<details className="panel data-advanced" onToggle={e=>setAdvanced(e.currentTarget.open)}><summary>Gelişmiş · Reddedilen işlemler ve bulut karşılaştırması</summary>
      {advanced&&<><CloudUpload owner={owner}/><CloudInbox owner={owner}/></>}
    </details>}
  </section>;
}
