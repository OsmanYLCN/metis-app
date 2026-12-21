import {ui} from '../ui/language';
import {desktopSessionReady} from '../desktop/session';
import { useRef, useState } from 'react';

import type {TaskOwner} from '../tasks/client';
import type {RestorePreview} from './DataSafetyView';
type Preview = { damaged:boolean;local: RestorePreview|null; ticket: string; accounts: number; records: number; pending: number };
const confirmation = 'YEDEĞİ AÇ';

export function PortableBackup({owner,inspect}:{owner:TaskOwner;inspect:(value:RestorePreview)=>void}) {
  const [password, setPassword] = useState(''), [repeat, setRepeat] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null), [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const lock = useRef(false);
  if (!window.__TAURI__) return null;
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setMessage('');
    try { await action(); }
    catch (e) { setError(e==='recoveryRequired'?ui("Yedekte sonucu belirsiz gönderimler var. Gönderim geçmişini korumak için boş bir profilde aç.","Backup includes unconfirmed uploads. Open in an empty profile to preserve history."):e === 'invalidInput' ? ui("Hesap veya parola uyuşmuyor ya da yedek okunamıyor.","Account or password mismatch, or unreadable backup.") : e === 'conflict' ? ui("Dosya zaten var veya önizlemeden sonra değişmiş. Yeni bir dosya adı seç ya da yedeği yeniden incele.","File exists or changed since preview. Choose another name or review again.") : ui("İşlem tamamlanamadı. Dosya erişimini ve boş disk alanını kontrol et; mevcut veriler korunuyor.","Check file access and available disk space. Existing data is safe.")); }
    finally { lock.current = false; setBusy(false); setPassword(''); setRepeat(''); }
  }
  const call = async <T,>(cmd: string, args: Record<string, unknown>) => {
    await desktopSessionReady();
    return window.__TAURI__!.core.invoke(cmd, {owner,...args}) as Promise<T>;
  };
  return <article className="panel" aria-busy={busy} data-workspace-dirty={busy || Boolean(password) || Boolean(preview)}>
    <h3>{ui("Taşınabilir şifreli yedek","Portable encrypted backup")}</h3>
    <p>{ui("Yalnızca açık hesabının yerel kayıtlarını, bulut sürümlerini ve bekleyen gönderimlerini saklar. Oturum anahtarları ve servis parolaları dahil değildir. Başka bir Windows profilinde veya yeni bilgisayarda açılabilir.","Includes only the current account’s local records, cloud versions and pending uploads. Excludes session keys and service passwords. Can be opened under another Windows profile or on a new PC.")}</p>
    <p>{ui("En az 12 karakterlik, yalnızca bu yedek için kullandığın bir parola belirle. Parolanı kaybedersen yedek açılamaz. Dosyayı başka bir diske kopyala; parola ile aynı yerde tutma.","Use a unique password of at least 12 characters. Losing it makes recovery impossible. Copy the file to a different drive and keep the password separately.")}</p>
    <div className="workspace-quick-links">
      <label>{ui("Yedek parolası","Backup password")}<input type="password" autoComplete="new-password" maxLength={256} disabled={busy} value={password} onChange={e => setPassword(e.target.value)} /></label>
      <label>{ui("Yeni yedek için parolayı tekrarla","Confirm new backup password")}<input type="password" autoComplete="new-password" maxLength={256} disabled={busy} value={repeat} onChange={e => setRepeat(e.target.value)} /></label>
    </div>
    <div className="workspace-quick-links">
      <button className="primary-button" disabled={busy || password.length < 12 || password !== repeat} onClick={() => void run(async () => {
        const file = await call<string | null>('portable_export', { password });
        if (file) setMessage(ui("Şifreli yedek kaydedildi: ","Encrypted backup saved ") + file);
      })}>{ui("Dosyaya yedekle","Back up to file")}</button>
      <button className="secondary-button" disabled={busy || password.length < 12} onClick={() => void run(async () => {
        setPreview(null); setConfirm('');
        const result=await call<Preview | null>('portable_inspect', { password });
        if(result?.local){inspect(result.local);setMessage(ui("Bu hesap için şifreli bir yerel kopya eklendi. Aşağıdaki geri yükleme önizlemesini incele.","Encrypted local copy added for this account. Check the restore preview below."))}
        else setPreview(result);
      })}>{ui("Mevcut yedeği seç ve incele","Choose and review backup")}</button>
    </div>
    {busy && <p role="status">{ui("Yedek güvenli biçimde işleniyor…","Processing backup securely…")}</p>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {message && <p className="workspace-notice" role="status" style={{ overflowWrap: 'anywhere' }}>{message}</p>}
    {preview && <div>
      <h4>{ui("Yeni veri alanı hazır","New storage ready")}</h4>
      <p>{preview.accounts} {ui("hesap ·","accounts ·")} {preview.records} {ui("kayıt ve geçmiş satırı ·","records and history rows ·")} {preview.pending} {ui("gönderim günlüğü kaydı.","upload log entries.")}</p>
      <p>{preview.damaged?ui("Mevcut veri alanı okunamıyor. Eski alan ayrı klasörde kalacak. Bu yedekle açarsan önceki alandaki diğer hesaplar yeni alanda görünmez.","Current storage unreadable. It will remain in a separate folder. Restoring here hides other accounts from the previous storage."):ui("Bu cihazın veri alanı boş.","This device has no local data.")} {ui("Onayladığında Metis yeniden başlayacak ve bu hesabın kayıtları ile bekleyen işlemleri açılacak.","Confirm to restart Metis and open this account’s records and pending operations.")}</p>
      <p>{ui("İnternet varsa eşitleme otomatik sürer. Aynı kayıtları iki cihazda eşzamanlı düzenlemek çakışma oluşturabilir.","Sync resumes automatically when online. Editing the same record on two devices at once may cause conflicts.")}</p>
      <label>{ui("Onay için","To confirm, type")} {confirmation} {ui("yaz","below")}<input autoComplete="off" disabled={busy} value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
      <div className="workspace-quick-links"><button className="secondary-button" disabled={busy} onClick={() => { setPreview(null); setConfirm(''); }}>{ui("Vazgeç","Cancel")}</button>
        <button className="primary-button" disabled={busy || confirm !== confirmation} onClick={() => void run(async () => { await call('portable_activate', { ticket: preview.ticket,damaged:preview.damaged }); })}>{ui("Geri yükle ve yeniden başlat","Restore and restart")}</button></div>
    </div>}
  </article>;
}
