import {ui} from '../ui/language';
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

// Share only concurrent public health probes. Never reuse a completed response.
type Probe={controller:AbortController;request:Promise<Health>;listeners:number};
let inFlight:Probe|undefined;
export async function checkHealth(signal?:AbortSignal):Promise<Health>{
  if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  if(!inFlight){
    const controller=new AbortController();
    const request=probeHealth(controller.signal).finally(()=>{
      if(inFlight?.controller===controller)inFlight=undefined;
    });
    inFlight={controller,request,listeners:0};
  }
  const probe=inFlight;
  probe.listeners++;
  let stop: (()=>void)|undefined;
  try{
    if(!signal)return await probe.request;
    const cancelled=new Promise<never>((_,reject)=>{
      stop=()=>reject(new DOMException('Aborted','AbortError'));
      signal.addEventListener('abort',stop,{once:true});
    });
    return await Promise.race([probe.request,cancelled]);
  }finally{
    if(stop)signal?.removeEventListener('abort',stop);
    if(--probe.listeners===0&&inFlight===probe){
      inFlight=undefined;
      probe.controller.abort();
    }
  }
}

async function probeHealth(signal:AbortSignal): Promise<Health> {
  const response = await requestOnline(`${API_URL}/health`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
    cache: 'no-store', redirect: 'error',
    credentials: 'omit',
  });
  if (!response.ok) throw new Error(ui("Bağlantı hizmetine ulaşılamıyor.","Connection service unavailable."));
  const body: unknown = await response.json();
  if (
    typeof body !== 'object' || body === null ||
    !('status' in body) || body.status !== 'Healthy' ||
    !('service' in body) || body.service !== 'personal-os-api' ||
    !('scope' in body) || body.scope !== 'process-only'
  ) throw new Error(ui("Beklenmeyen health yanıtı.","Unexpected service status."));
  return body as Health;
}
