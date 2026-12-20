import {ui} from '../ui/language';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import { loginStore } from '../identity/login';

export function CentralReadCard() {
  const session = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  return <section className="panel central-read-panel" aria-labelledby="central-read-title">
    <h2 id="central-read-title">{ui("Bulut bağlantısı","Cloud connection")}</h2>
    <p>Hesabının buluttaki görev alanına erişimini kontrol et. Bu işlem görevlerini yüklemez; eşitleme henüz açık değil.</p>
    {session.phase === 'signedIn' && session.expiresAt > Date.now()
      ? <ReadCheck key={`${session.userId}:${session.expiresAt}`} />
      : <p>Kontrol etmek için hesabına giriş yap.</p>}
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
    setBusy(true); setMessage('Hesabınla bulut okuması kontrol ediliyor…');
    try {
      const result = await loginStore.checkCentralTasks(controller.signal);
      if (!controller.signal.aborted) setMessage(result.empty
        ? 'Bulut okuması doğrulandı. Buluttaki görev alanın şu an boş; cihazındaki görevler korunuyor.'
        : 'Bulut okuması doğrulandı. Hesabının buluttaki görev alanına erişilebiliyor.');
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'Kontrol tamamlanamadı. Tekrar dene.');
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }
  async function checkWriter() {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setWriteMessage('Bulutta kontrollü test görevi oluşturuluyor…');
    try {
      await loginStore.checkCentralTaskWriter(controller.signal);
      if (!controller.signal.aborted) setWriteMessage('Bulut yazması doğrulandı. Tek test görevi oluşturuldu, güvenli tekrar ve başlık düzenleme kontrolleri geçti.');
    } catch (error) {
      if (!controller.signal.aborted) setWriteMessage(error instanceof Error ? error.message : 'Yazma kontrolü tamamlanamadı. Tekrar dene.');
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }
  return <><p role="status">{message}</p>
    <button className="text-button" onClick={() => void check()} disabled={busy}>
      <RefreshCw size={14} className={busy ? 'spin' : ''} /> {ui("Bulut okumasını kontrol et","Check cloud access")}
    </button>
    <div className="central-write-check">
      <p>İstersen bulutta tek bir “Metis bağlantı kontrolü” görevi oluşturarak writer bağlantısını doğrula. Yerel görevlerin yüklenmez ve eşitleme açılmaz.</p>
      <p role="status">{writeMessage}</p>
      <button className="text-button" onClick={() => void checkWriter()} disabled={busy}>
        <RefreshCw size={14} className={busy ? 'spin' : ''} /> {ui("Bulut yazmasını doğrula","Verify cloud write")}
      </button>
    </div></>;
}
