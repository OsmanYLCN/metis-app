import {apiOrigin,localApi} from './origin.mjs';
import {isPreview} from '../distribution';
import { requestOnline } from './network';
export type Health = {
  status: 'Healthy';
  service: 'personal-os-api';
  scope: 'process-only';
};

export const API_URL = apiOrigin(import.meta.env.VITE_METIS_API_URL,isPreview);
export const centralApi = API_URL !== localApi;

export async function checkHealth(signal?: AbortSignal): Promise<Health> {
  const response = await requestOnline(`${API_URL}/health`, {
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(4000)])
      : AbortSignal.timeout(4000),
    cache: 'no-store', redirect: 'error',
    credentials: 'omit',
  });
  if (!response.ok) throw new Error('Bağlantı hizmetine ulaşılamıyor.');
  const body: unknown = await response.json();
  if (
    typeof body !== 'object' || body === null ||
    !('status' in body) || body.status !== 'Healthy' ||
    !('service' in body) || body.service !== 'personal-os-api' ||
    !('scope' in body) || body.scope !== 'process-only'
  ) throw new Error('Beklenmeyen health yanıtı.');
  return body as Health;
}
