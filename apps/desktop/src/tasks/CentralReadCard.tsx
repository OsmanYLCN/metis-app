import {ui} from '../ui/language';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import { loginStore } from '../identity/login';

export function CentralReadCard() {
  const session = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  return <section className="panel central-read-panel" aria-labelledby="central-read-title">
    <h2 id="central-read-title">{ui("Bulut bağlantısı","Cloud connection")}</h2>
    <p>{ui("Hesabının buluttaki görev alanına erişimini kontrol et. Bu işlem görevlerini yüklemez; eşitleme henüz açık değil.","Check access to cloud tasks without uploading tasks or enabling sync.")}</p>
    {session.phase === 'signedIn' && session.expiresAt > Date.now()
      ? <ReadCheck key={`${session.userId}:${session.expiresAt}`} />
      : <p>{ui("Kontrol etmek için hesabına giriş yap.","Sign in to check.")}</p>}
  </section>;
}

function ReadCheck() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(ui("Henüz kontrol edilmedi.","Not checked yet."));
  const [writeMessage, setWriteMessage] = useState(ui("Henüz kontrol edilmedi.","Not checked yet."));
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function check() {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setMessage(ui("Hesabınla bulut okuması kontrol ediliyor…","Checking cloud read access…"));
    try {
      const result = await loginStore.checkCentralTasks(controller.signal);
      if (!controller.signal.aborted) setMessage(result.empty
        ? ui("Bulut okuması doğrulandı. Buluttaki görev alanın şu an boş; cihazındaki görevler korunuyor.","Read access verified. Cloud task list empty. Local tasks kept.")
        : ui("Bulut okuması doğrulandı. Hesabının buluttaki görev alanına erişilebiliyor.","Read access verified. Cloud tasks available."));
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : ui("Kontrol tamamlanamadı. Tekrar dene.","Check failed. Try again."));
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }
  async function checkWriter() {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setWriteMessage(ui("Bulutta kontrollü test görevi oluşturuluyor…","Creating a cloud test task…"));
    try {
      await loginStore.checkCentralTaskWriter(controller.signal);
      if (!controller.signal.aborted) setWriteMessage(ui("Bulut yazması doğrulandı. Tek test görevi oluşturuldu, güvenli tekrar ve başlık düzenleme kontrolleri geçti.","Write access verified. One test task created. Retry and title edit checks passed."));
    } catch (error) {
      if (!controller.signal.aborted) setWriteMessage(error instanceof Error ? error.message : ui("Yazma kontrolü tamamlanamadı. Tekrar dene.","Write check failed. Try again."));
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }
  return <><p role="status">{message}</p>
    <button className="text-button" onClick={() => void check()} disabled={busy}>
      <RefreshCw size={14} className={busy ? 'spin' : ''} /> {ui("Bulut okumasını kontrol et","Check cloud access")}
    </button>
    <div className="central-write-check">
      <p>{ui("İstersen bulutta tek bir “Metis bağlantı kontrolü” görevi oluşturarak writer bağlantısını doğrula. Yerel görevlerin yüklenmez ve eşitleme açılmaz.","Verify write access by creating one “Metis bağlantı kontrolü” task in the cloud. Local tasks stay private and sync stays off.")}</p>
      <p role="status">{writeMessage}</p>
      <button className="text-button" onClick={() => void checkWriter()} disabled={busy}>
        <RefreshCw size={14} className={busy ? 'spin' : ''} /> {ui("Bulut yazmasını doğrula","Verify cloud write")}
      </button>
    </div></>;
}
