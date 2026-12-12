export const offline = () => globalThis.navigator?.onLine === false;

export function requestOnline(input: RequestInfo | URL, init?: RequestInit) {
  if (offline()) return Promise.reject(new Error('Çevrimdışısın.'));
  return fetch(input, init);
}
