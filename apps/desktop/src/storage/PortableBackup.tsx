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
    catch (e) { setError(e==='recoveryRequired'?'Yedekte sonucu belirsiz gönderimler var. Gönderim geçmişini korumak için boş bir profilde aç.':e === 'invalidInput' ? 'Hesap veya parola uyuşmuyor ya da yedek okunamıyor.' : e === 'conflict' ? 'Dosya zaten var veya önizlemeden sonra değişmiş. Yeni bir dosya adı seç ya da yedeği yeniden incele.' : 'İşlem tamamlanamadı. Dosya erişimini ve boş disk alanını kontrol et; mevcut veriler korunuyor.'); }
    finally { lock.current = false; setBusy(false); setPassword(''); setRepeat(''); }
  }
  const call = async <T,>(cmd: string, args: Record<string, unknown>) => {
    await desktopSessionReady();
    return window.__TAURI__!.core.invoke(cmd, {owner,...args}) as Promise<T>;
  };
  return <article className="panel" aria-busy={busy} data-workspace-dirty={busy || Boolean(password) || Boolean(preview)}>
    <h3>Taşınabilir şifreli yedek</h3>
    <p>Yalnızca açık hesabının yerel kayıtlarını, bulut sürümlerini ve bekleyen gönderimlerini saklar. Oturum anahtarları ve servis parolaları dahil değildir. Başka bir Windows profilinde veya yeni bilgisayarda açılabilir.</p>
    <p>En az 12 karakterlik, yalnızca bu yedek için kullandığın bir parola belirle. Parolanı kaybedersen yedek açılamaz. Dosyayı başka bir diske kopyala; parola ile aynı yerde tutma.</p>
    <div className="workspace-quick-links">
      <label>Yedek parolası<input type="password" autoComplete="new-password" maxLength={256} disabled={busy} value={password} onChange={e => setPassword(e.target.value)} /></label>
      <label>Yeni yedek için parolayı tekrarla<input type="password" autoComplete="new-password" maxLength={256} disabled={busy} value={repeat} onChange={e => setRepeat(e.target.value)} /></label>
    </div>
    <div className="workspace-quick-links">
      <button className="primary-button" disabled={busy || password.length < 12 || password !== repeat} onClick={() => void run(async () => {
        const file = await call<string | null>('portable_export', { password });
        if (file) setMessage('Şifreli yedek kaydedildi: ' + file);
      })}>Dosyaya yedekle</button>
      <button className="secondary-button" disabled={busy || password.length < 12} onClick={() => void run(async () => {
        setPreview(null); setConfirm('');
        const result=await call<Preview | null>('portable_inspect', { password });
        if(result?.local){inspect(result.local);setMessage('Bu hesap için şifreli bir yerel kopya eklendi. Aşağıdaki geri yükleme önizlemesini incele.')}
        else setPreview(result);
      })}>Mevcut yedeği seç ve incele</button>
    </div>
    {busy && <p role="status">Yedek güvenli biçimde işleniyor…</p>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {message && <p className="workspace-notice" role="status" style={{ overflowWrap: 'anywhere' }}>{message}</p>}
    {preview && <div>
      <h4>Yeni veri alanı hazır</h4>
      <p>{preview.accounts} hesap · {preview.records} kayıt ve geçmiş satırı · {preview.pending} gönderim günlüğü kaydı.</p>
      <p>{preview.damaged?'Mevcut veri alanı okunamıyor. Eski alan ayrı klasörde kalacak. Bu yedekle açarsan önceki alandaki diğer hesaplar yeni alanda görünmez.':ui("Bu cihazın veri alanı boş.","This device has no local data.")} Onayladığında Metis yeniden başlayacak ve bu hesabın kayıtları ile bekleyen işlemleri açılacak.</p>
      <p>İnternet varsa eşitleme otomatik sürer. Aynı kayıtları iki cihazda eşzamanlı düzenlemek çakışma oluşturabilir.</p>
      <label>Onay için {confirmation} yaz<input autoComplete="off" disabled={busy} value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
      <div className="workspace-quick-links"><button className="secondary-button" disabled={busy} onClick={() => { setPreview(null); setConfirm(''); }}>{ui("Vazgeç","Cancel")}</button>
        <button className="primary-button" disabled={busy || confirm !== confirmation} onClick={() => void run(async () => { await call('portable_activate', { ticket: preview.ticket,damaged:preview.damaged }); })}>Geri yükle ve yeniden başlat</button></div>
    </div>}
  </article>;
}
