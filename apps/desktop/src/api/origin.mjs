// Same strict build-time boundary in the desktop launcher and the webview.
export const localApi = 'http://127.0.0.1:5080';
export function apiOrigin(value,preview=false) {
  if(preview||value===undefined||value==='')return localApi;
  if(typeof value==='string'&&/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?::[0-9]{1,5})?\/?$/i.test(value)){
    const url=new URL(value);
    if(url.hostname.length<=253&&!url.hostname.endsWith('.localhost')&&url.port!=='0')return url.origin;
  }
  throw Error('VITE_METIS_API_URL must be an HTTPS origin without a path, credentials or query.');
}
