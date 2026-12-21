import {ui} from '../ui/language';
import { offline, requestOnline } from '../api/network';
import { API_URL } from '../api/health';

export type IdentityStatus = {
  status: 'notConfigured'; provider: null; signInAvailable: false; sessionPersistence: 'none'; issuer?: null;
} | {
  status: 'connectionPending' | 'verificationConfigured'; provider: 'supabase'; signInAvailable: false; sessionPersistence: 'none'; issuer?: string;
};

// This slice stores no access/refresh tokens, cookies or user identity in the browser or SQLite.
export async function readIdentityStatus(signal?: AbortSignal): Promise<IdentityStatus> {
  // On a cold launch the webview can be ready before Kestrel. Only retry the
  // anonymous status read, never a password exchange, token rotation or write.
  const deadline = signal ? AbortSignal.any([signal, AbortSignal.timeout(6500)]) : AbortSignal.timeout(6500);
  const read = () => requestOnline(`${API_URL}/api/v1/auth/status`, {
    credentials: 'omit', cache: 'no-store',
    redirect: 'error', signal: deadline,
  });
  let response: Response;
  for (let attempt=0;;attempt++) {
    if (attempt) deadline.throwIfAborted();
    try { response=await read(); break; }
    catch (error) {
      if (!(error instanceof TypeError) || offline() || !globalThis.window?.__TAURI__ ||
          deadline.aborted || attempt>=10) throw error;
      await new Promise(resolve=>setTimeout(resolve,Math.min(150*(attempt+1),700)));
    }
  }
  if (!response.ok) throw new Error(ui("Hesap durumuna erişilemiyor.","Account status unavailable."));
  const value: unknown = await response.json();
  if (typeof value !== 'object' || value === null) throw new Error(ui("Hesap durumu doğrulanamadı.","Could not verify account status."));
  const item = value as Partial<IdentityStatus>;
  if (item.signInAvailable !== false || item.sessionPersistence !== 'none'
    || !((item.status === 'notConfigured' && item.provider === null)
      || ((item.status === 'connectionPending' || item.status === 'verificationConfigured') && item.provider === 'supabase'))) {
    throw new Error(ui("Hesap durumu doğrulanamadı.","Could not verify account status."));
  }
  return item as IdentityStatus;
}
