import { isPreview } from '../distribution';
import { loginSettings } from '../identity/config';

export const offline = () => globalThis.navigator?.onLine === false;

export function requestOnline(input: RequestInfo | URL, init?: RequestInit) {
  if (offline()) return Promise.reject(new Error('Çevrimdışısın.'));
  if (isPreview) {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (loginSettings.kind !== 'ready' || url.origin !== loginSettings.config.url ||
        !url.pathname.startsWith('/auth/v1/')) {
      return Promise.reject(new Error('Ön izleme sürümünde yalnızca hesap hizmeti kullanılabilir.'));
    }
  }
  return fetch(input, init);
}
