import {invokeLocal} from '../storage/localCommit';
import type {TaskOwner} from '../tasks/client';
import {loginStore} from '../identity/login';
export type Ref={kind:'task'|'note'|'project'|'goal'|'event';id:string};
export type Context=Ref&{title:string;text:string};
export type Turn={id:string;day:string;prompt:string;context:Context[];history:{role:string;content:string}[];provider:'demo'|'openai';state:'pending'|'done';reply:string;model:string;inputTokens:number;outputTokens:number;truncated:boolean;at:string};
export type Action={turnId:string;kind:'task'|'note';targetId:string;title:string;body:string;at:string};
export type Thread={id:string;digest:string;shared:boolean;payload:{title:string;archived:boolean;turns:Turn[];actions:Action[]}};
export type Page={items:{id:string;title:string;turns:number;at:string|null}[];hasMore:boolean};
export type Status={configured:boolean;provider:string;model:string;requestsUsed:number;allowanceUsed:number;dailyRequests:number;dailyTokenAllowance:number;maxOutputTokens:number};
export const id=()=>crypto.randomUUID().replaceAll('-','');
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{
 if(!window.__TAURI__)throw new Error('Asistan geçmişi için Windows uygulamasını aç.');
 try{return await invokeLocal(command,{owner,...args}) as T;}catch(e){throw new Error(e==='conflict'?'Sohbet veya seçili kayıtlar değişti. Yenile ve bağlamı tekrar incele.':e==='notFound'?'Sohbet veya seçilen kayıt bulunamadı.':'Asistan kaydı tamamlanamadı. Metin uzunluğunu, seçimleri ve yerel veri alanını kontrol et.');}
}
export async function status(owner:TaskOwner,signal:AbortSignal):Promise<Status>{const s=await loginStore.assistantRequest(owner,null,signal) as Status;if(!s||typeof s.configured!=='boolean'||typeof s.model!=='string'||![s.requestsUsed,s.allowanceUsed,s.dailyRequests,s.dailyTokenAllowance,s.maxOutputTokens].every(Number.isSafeInteger))throw new Error('Sağlayıcı durumu doğrulanamadı.');return s;}
export function demo(turn:Turn):string{return `DEMO · Bu, yapay zekâ modeli yanıtı değildir. Hiçbir veri harici sağlayıcıya gönderilmedi.\n\n${turn.context.length?`Seçtiğin ${turn.context.length} kayıt:\n${turn.context.map((c,i)=>`${i+1}. ${c.title}`).join('\n')}`:'Çalışma alanından kayıt paylaşmadın.'}\n\nPlanlama önerisi: Önce bir öncelik seç, onu küçük bir göreve böl ve takvimde bir zaman ayır. Kayıtlarında hiçbir değişiklik yapılmadı. Gerçek sağlayıcı açıldığında yazdığın soruya özel yanıt alabilirsin.`;}
export async function answer(owner:TaskOwner,t:Turn,signal:AbortSignal){
 if(t.provider==='demo')return {text:demo(t),model:'local-demo',inputTokens:0,outputTokens:0,truncated:false};
 const r=await loginStore.assistantRequest(owner,{requestId:t.id,day:t.day,prompt:t.prompt,context:t.context,history:t.history,consent:true},signal) as {requestId:string;provider:string;model:string;text:string;inputTokens:number;outputTokens:number;truncated:boolean};
 if(!r||r.requestId!==t.id||r.provider!=='OpenAI'||typeof r.model!=='string'||r.model.length>100||typeof r.text!=='string'||!r.text.trim()||r.text.length>6000||typeof r.truncated!=='boolean'||![r.inputTokens,r.outputTokens].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000))throw new Error('Asistan yanıtı doğrulanamadı; aynı isteğin sonucunu tekrar kontrol et.');return r;
}
export const label=(kind:string)=>({task:'Görev',note:'Not',project:'Proje',goal:'Hedef',event:'Etkinlik'}[kind]??kind);
export const route=(r:Ref)=>({task:'Tasks',note:'Notes',project:'Projects',goal:'Goals',event:'Calendar'}[r.kind])+':record:'+r.id;
