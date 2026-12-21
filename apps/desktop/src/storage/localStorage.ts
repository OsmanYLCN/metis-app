import {ui} from '../ui/language';
export type StorageInfo = {
  engine: 'sqlite';
  schemaVersion: number;
  migrationCount: number;
  storageId: string;
  createdAt: string;
};

export type StorageState =
  | { kind: 'preview' }
  | { kind: 'ready'; info: StorageInfo }
  | { kind: 'failed'; code: string };

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;
declare global {
  interface Window {
    __TAURI__?: { core: { invoke: Invoke } };
  }
}

function validInfo(value: unknown): value is StorageInfo {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Partial<StorageInfo>;
  return item.engine === 'sqlite'
    && Number.isInteger(item.schemaVersion) && item.schemaVersion === 30
    && item.migrationCount === 30
    && typeof item.storageId === 'string' && /^[a-f0-9]{32}$/.test(item.storageId)
    && typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt));
}

export async function readLocalStorage(
  invoke: Invoke | undefined = globalThis.window?.__TAURI__?.core.invoke,
): Promise<StorageState> {
  // Browser preview has no SQLite substitute, IndexedDB fallback or fake success state.
  if (!invoke) return { kind: 'preview' };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject('timeout'), 6000);
    });
    const value = await Promise.race([invoke('local_storage_status'), deadline]);
    if (!validInfo(value)) return { kind: 'failed', code: 'invalidSchema' };
    return { kind: 'ready', info: value };
  } catch (error) {
    const known = ['unavailable', 'busy', 'corrupt', 'newerSchema', 'invalidSchema', 'migrationFailed', 'timeout'];
    return { kind: 'failed', code: typeof error === 'string' && known.includes(error) ? error : 'unavailable' };
  } finally {
    clearTimeout(timer);
  }
}

export function storageMessage(code: string): string {
  switch (code) {
    case 'busy': return ui("Kayıtlar şu anda başka bir işlemde kullanılıyor. Birkaç saniye sonra tekrar dene.","Records busy. Try in a few seconds.");
    case 'newerSchema': return ui("Bu veri alanı daha yeni bir sürüme ait. Uygulamayı güncelle.","Newer storage format. Update Metis.");
    case 'corrupt': return ui("Kayıt dosyası okunamadı. Dosyayı silme. Ayarlar → Veri ve yedekler bölümünden son yedeğini kontrol et.","Cannot read data file. Keep the file and check your latest backup in Settings → Data and backups.");
    case 'invalidSchema': return ui("Bu sürüm kayıt dosyasını tanıyamadı. Dosya korunuyor. Metis’in güncel sürümüyle tekrar dene.","Unrecognized file preserved. Retry with the latest Metis.");
    case 'migrationFailed': return ui("Kayıtlar yeni sürüme hazırlanamadı. Değişiklikler geri alındı. Diskte boş yer olduğunu kontrol edip Metis’i yeniden aç.","Upgrade failed and changes were rolled back. Check disk space and reopen Metis.");
    case 'timeout': return ui("Yerel alan henüz yanıt vermedi. Tekrar kontrol edebilirsin.","Storage not responding yet. Check again.");
    default: return ui("Bu cihazdaki kayıtlara ulaşılamadı. Diskte boş yer olduğunu ve veri klasörüne erişebildiğini kontrol et.","Local data unavailable. Check disk space and folder permissions.");
  }
}
