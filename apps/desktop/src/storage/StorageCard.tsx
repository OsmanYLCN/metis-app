import {ui} from '../ui/language';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Database, RefreshCw } from 'lucide-react';
import { readLocalStorage, storageMessage, type StorageState } from './localStorage';

export function StorageCard() {
  const [state, setState] = useState<StorageState | { kind: 'loading' }>({ kind: 'loading' });
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    setState({ kind: 'loading' });
    const result = await readLocalStorage();
    if (generation.current === current) setState(result);
  }, []);
  useEffect(() => {
    void refresh();
    return () => { ++generation.current; };
  }, [refresh]);

  const title = {
    loading: ui("Yerel alan kontrol ediliyor","Checking local storage"),
    preview: ui("Masaüstünde kullanılabilir","Available on desktop"),
    ready: ui("Yerel alan hazır","Local storage ready"),
    failed: ui("Yerel alan kullanılamıyor","Local storage unavailable"),
  }[state.kind];
  const description = state.kind === 'ready'
    ? ui("Kayıtlar bu cihazda saklanıyor. Yedekleri Ayarlar → Veri ve yedekler bölümünde görebilirsin.","Records are stored here. Find backups under Settings → Data and backups.")
    : state.kind === 'preview'
      ? ui("Tarayıcı önizlemesinde SQLite çalışmaz. Yerel alan için Windows uygulamasını aç.","SQLite is unavailable in the browser preview. Open the Windows app for local storage.")
      : state.kind === 'failed' ? storageMessage(state.code) : ui("Bu cihazdaki veri alanı doğrulanıyor.","Verifying storage on this device.");

  return <article className="status-card" aria-label={ui("Yerel depolama","Local storage")}>
    <span className="card-icon lilac"><Database size={19} /></span>
    <span className="card-caption">{ui("Veri alanı","Storage")}</span>
    <h3 aria-live="polite">{title}</h3>
    <p>{description}</p>
    {state.kind === 'preview'
      ? <span className="small-tag">{ui("Bu önizlemede veri kaydedilmiyor","This preview does not save data")}</span>
      : <button className="text-button" onClick={() => void refresh()} disabled={state.kind === 'loading'}>
        <RefreshCw size={14} className={state.kind === 'loading' ? 'spin' : ''} /> {ui("Yerel alanı kontrol et","Check local storage")}
      </button>}
  </article>;
}
