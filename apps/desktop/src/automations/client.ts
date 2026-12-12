import {invokeLocal} from '../storage/localCommit';
import type {TaskOwner} from '../tasks/client';
export type Rule={title:string;enabled:boolean;trigger:'daily'|'taskDue';at:string;timeZone:string;startDate:string;weekdays:number[];projectId:string|null;action:'notify'|'task'|'note';actionTitle:string;body:string;lifecycle:'active'|'trashed'};
export type RecordRule={id:string;digest:string;payload:Rule};
export type History={id:string;ruleId:string;status:string;outputKind:string;outputId:string;title:string;message:string;at:string;event:string};
export type Page={rules:RecordRule[];projects:{id:string;title:string}[];history:History[];automatic:boolean;hasMore:boolean};
export type Report={created:number;blocked:number;existing:number;candidates:{id:string;title:string;action:string;event:string;problem:string}[]};
export const changed=()=>window.dispatchEvent(new Event('metis-automations-changed'));
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{try{return await invokeLocal(command,{owner,...args}) as T}catch(e){throw new Error(e==='conflict'?'Kural başka bir işlemle değişti. Yeniden açıp kontrol et.':e==='recoveryRequired'?'Yedekten dönüş sonrası önce Ayarlar → Veri ve yedekler ekranındaki uzlaştırmayı tamamla.':e==='notFound'?'Kural veya bağlı aktif proje bulunamadı.':'Otomasyon işlemi tamamlanamadı. Alanları, saat dilimini ve yerel veri alanını kontrol et.')}}
export function template(n:number):Rule{const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');return {title:['Günlük plan','Günlük not','Görev tarihi hatırlatması'][n],enabled:false,trigger:n===2?'taskDue':'daily',at:'09:00',timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Istanbul',startDate:day,weekdays:[1,2,3,4,5,6,7],projectId:null,action:n===0?'task':n===1?'note':'notify',actionTitle:n===2?'{source} için zamanı geldi':n===1?'Günlük · {date}':'Günümü planla · {date}',body:n===1?'# Bugün\n\n- Öncelikler\n- Öğrendiklerim':'',lifecycle:'active'}}
export const actionName=(a:string)=>({notify:'Bildirim',notification:'Bildirim',task:'Görev',note:'Not'}[a]??a);
export const outputRoute=(kind:string,id:string)=>kind==='task'?`Tasks:record:${id}`:kind==='note'?`Notes:record:${id}`:kind==='automation'?`Automations:record:${id}`:'Notifications';
