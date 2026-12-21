import {ui} from '../ui/language';
import {device,type DeviceReply,type Provider} from './device';
import {invokeLocal} from '../storage/localCommit';
import type {TaskOwner} from '../tasks/client';
import {loginStore} from '../identity/login';
export type Ref={kind:'task'|'note'|'project'|'goal'|'event'|'file';id:string};
export type Context=Ref&{title:string;text:string};
export type Turn={id:string;day:string;prompt:string;context:Context[];history:{role:string;content:string}[];provider:Provider;state:'pending'|'done';reply:string;model:string;inputTokens:number;outputTokens:number;truncated:boolean;at:string};
export type Action={turnId:string;kind:'task'|'note';targetId:string;title:string;body:string;at:string};
export type Thread={id:string;digest:string;shared:boolean;payload:{title:string;archived:boolean;turns:Turn[];actions:Action[]}};
export type Page={items:{id:string;title:string;turns:number;at:string|null}[];hasMore:boolean};
export type Status={configured:boolean;provider:string;model:string;requestsUsed:number;allowanceUsed:number;dailyRequests:number;dailyTokenAllowance:number;maxOutputTokens:number};
export const id=()=>crypto.randomUUID().replaceAll('-','');
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{
 if(!window.__TAURI__)throw new Error(ui("Asistan geçmişi için Windows uygulamasını aç.","Open the Windows app for assistant history."));
 try{return await invokeLocal(command,{owner,...args}) as T;}catch(e){throw new Error(e==='conflict'?ui("Sohbet veya seçili kayıtlar değişti. Yenile ve bağlamı tekrar incele.","Chat or selection changed. Refresh and review context."):e==='notFound'?ui("Sohbet veya seçilen kayıt bulunamadı.","Chat or selection missing."):ui("Asistan kaydı tamamlanamadı. Metin uzunluğunu, seçimleri ve yerel veri alanını kontrol et.","Could not save. Check text length, selection and local storage."));}
}
export async function status(owner:TaskOwner,signal:AbortSignal):Promise<Status>{const s=await loginStore.assistantRequest(owner,null,signal) as Status;if(!s||typeof s.configured!=='boolean'||typeof s.model!=='string'||![s.requestsUsed,s.allowanceUsed,s.dailyRequests,s.dailyTokenAllowance,s.maxOutputTokens].every(Number.isSafeInteger))throw new Error(ui("Sağlayıcı durumu doğrulanamadı.","Could not verify provider status."));return s;}
export function demo(turn:Turn):string{
 if(turn.context.length&&/özetle|incele/i.test(turn.prompt)){
   const excerpts=turn.context.map(c=>c.title+'\n'+(c.text.split(/(?<=[.!?])\s+/).slice(0,2).join(' ').slice(0,600)||ui("Metin yok.","No text."))).join('\n\n');
   return ui("Yerel demo · Seçilen metinlerin başlangıcı\n\n","Local demo · Selected excerpts\n\n")+excerpts+ui("\n\nYapay zekâ özeti için ayarlardan bir model seç.","\n\nChoose a model in settings for an AI summary.");
 }
 if(turn.context.length&&/plan/i.test(turn.prompt))return ui("Yerel demo · Taslak sıra\n","Local demo · Suggested order\n")+turn.context.map((c,i)=>(i+1)+'. '+c.title).join('\n');
 const items=turn.context.map(c=>'• '+c.title).join('\n');
 return (items?ui("Seçtiğin kayıtlar\n","Your selection\n")+items+'\n\n':'')+
   ui("Örnek plan\nÖnce bugünün en önemli işini seç. İlk adımı küçük bir göreve dönüştür ve takviminde ona zaman ayır.\n\nBu bir yerel demo yanıtıdır. Mesajın dışarı gönderilmedi.","Sample plan\nChoose today’s most important task. Schedule a small first step on your calendar.\n\nLocal demo reply. Your message stayed on this device.");
}
export async function answer(owner:TaskOwner,t:Turn,signal:AbortSignal,segment:string){
 if(t.provider==='personal'||t.provider==='ollama'){
   const reply=await device<DeviceReply>(owner,'reply',{segment,request:t.id,consent:true});
   if(!reply?.text?.trim()||reply.model!==t.model)throw Error(ui("Model yanıtı doğrulanamadı.","Could not verify model response."));
   return reply;
 }
 if(t.provider==='demo')return {text:demo(t),model:'local-demo',inputTokens:0,outputTokens:0,truncated:false};
 const r=await loginStore.assistantRequest(owner,{requestId:t.id,day:t.day,prompt:t.prompt,context:t.context,history:t.history,consent:true},signal) as {requestId:string;provider:string;model:string;text:string;inputTokens:number;outputTokens:number;truncated:boolean};
 if(!r||r.requestId!==t.id||r.provider!=='OpenAI'||typeof r.model!=='string'||r.model.length>100||typeof r.text!=='string'||!r.text.trim()||r.text.length>6000||typeof r.truncated!=='boolean'||![r.inputTokens,r.outputTokens].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000))throw new Error(ui("Asistan yanıtı doğrulanamadı; aynı isteğin sonucunu tekrar kontrol et.","Could not verify response. Check this request again."));return r;
}
export const label=(kind:string)=>({task:ui("Görev","Task"),note:ui("Not","Note"),project:ui("Proje","Project"),goal:ui("Hedef","Goal"),event:ui("Etkinlik","Event"),file:ui("Belge","Document")}[kind]??kind);
export const route=(r:Ref)=>({task:'Tasks',note:'Notes',project:'Projects',goal:'Goals',event:'Calendar',file:'Files'}[r.kind])+':record:'+r.id;
