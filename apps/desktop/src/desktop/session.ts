import {ui} from '../ui/language';
import type {LoginConfig} from '../identity/config';
import type {LoginView} from '../identity/login';
let sequence=0;
let pending:Promise<unknown>=Promise.resolve();
let failure='';
// Only the local account identity and lease cross this boundary, never tokens.
export function bindDesktopSession(config:LoginConfig|undefined,view:LoginView){
 if(typeof window==='undefined'||!window.__TAURI__)return;
 const signed=!!config&&view.phase==='signedIn'&&view.expiresAt>Date.now();
 sequence=Math.max(sequence+1,Date.now());
 const attempt=sequence;failure='';
 pending=window.__TAURI__.core.invoke('desktop_session',{
  owner:signed?{projectRef:new URL(config!.url).hostname.split('.')[0],userId:view.userId.toLowerCase()}:null,
  expires:signed?view.expiresAt:0,sequence,
 }).catch(()=>{if(attempt===sequence)failure=ui("Arka plan oturumu başlatılamadı. Uygulamayı yeniden aç.","Could not start background session. Reopen Metis.");});
}
export async function desktopSessionReady(){await pending;if(failure)throw new Error(failure);}
