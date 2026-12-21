import {ui} from '../ui/language';
import {invokeLocal} from '../storage/localCommit';
import type {TaskOwner} from '../tasks/client';
export type Rule={title:string;enabled:boolean;trigger:Trigger;threshold?:number;endDate?:string;at:string;timeZone:string;startDate:string;weekdays:number[];projectId:string|null;action:'notify'|'task'|'note';actionTitle:string;body:string;lifecycle:'active'|'trashed'};
export type RecordRule={id:string;digest:string;payload:Rule};
export type History={id:string;ruleId:string;status:string;outputKind:string;outputId:string;title:string;message:string;at:string;event:string};
export type Page={rules:RecordRule[];projects:{id:string;title:string}[];history:History[];automatic:boolean;hasMore:boolean};
export type Report={ticket?:string;simulation?:boolean;reason?:string;created:number;blocked:number;existing:number;candidates:{id:string;title:string;action:string;event:string;problem:string;body?:string}[]};
export const changed=()=>window.dispatchEvent(new Event('metis-automations-changed'));
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{try{return await invokeLocal(command,{owner,...args}) as T}catch(e){throw new Error(e==='conflict'?ui("Kural veya kaynak kayıtlar değişti. Kuralı yeniden açıp önizle.","Rule or sources changed. Reopen and preview."):e==='recoveryRequired'?ui("Yedekten dönüş sonrası önce Ayarlar → Veri ve yedekler ekranındaki uzlaştırmayı tamamla.","Complete reconciliation in Settings → Data and backups after restoring."):e==='notFound'?ui("Kural veya bağlı aktif proje bulunamadı.","Rule or active project missing."):ui("Otomasyon işlemi tamamlanamadı. Alanları, saat dilimini ve yerel veri alanını kontrol et.","Check fields, time zone and storage."))}}
export const triggers={
  daily:ui("Seçili her gün","Each selected day"),weekly:ui("Haftalık plan","Weekly plan"),taskDue:ui("Tarihi gelen açık görevler","Open tasks due"),goalDue:ui("Hedef tarihi yaklaşıyor","Upcoming goal deadline"),
  projectProgress:ui("Proje ilerlemesi","Project progress"),budget:ui("Bütçe eşiği","Budget threshold"),billDue:ui("Fatura vadesi yaklaşıyor","Bill due soon")
};
export type Trigger=keyof typeof triggers;
export const templates=[ui("Günlük görev","Daily task"),ui("Günlük not","Daily note"),ui("Tarihi gelen görev bildirimi","Task due alert"),ui("Haftalık plan","Weekly plan"),ui("Hedef takibi","Goal tracker"),ui("Proje ilerlemesi","Project progress"),ui("Bütçe uyarısı","Budget alert"),ui("Fatura hatırlatması","Bill reminder")];
export const needsProject=(t:Trigger)=>['daily','weekly','taskDue','projectProgress'].includes(t);
export const notifyOnly=(t:Trigger)=>['taskDue','budget','billDue'].includes(t);
export const thresholdFor=(t:Trigger)=>t==='billDue'||t==='goalDue'?3:t==='budget'?80:t==='projectProgress'?100:undefined;
export function template(n:number):Rule{
 const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
 const trigger:Trigger=(['daily','daily','taskDue','weekly','goalDue','projectProgress','budget','billDue'] as const)[n];
 const actionTitle=[ui('Günümü planla · {date}',"Plan my day · {date}"),ui('Günlük · {date}',"Journal · {date}"),ui('{source} için zamanı geldi',"{source} is due"),ui('Haftalık plan · {date}',"Weekly plan · {date}"),
   ui('Hedefi gözden geçir · {source}',"Review goal · {source}"),ui('Proje ilerledi · {source}',"Project progress · {source}"),ui("Aylık bütçeni kontrol et","Check monthly budget"),ui('Fatura kontrolü · {due}',"Check bill · {due}")][n];
 const body=['',ui("# Bugün\n\n- Öncelikler\n- Öğrendiklerim","# Today\n\n- Priorities\n- Lessons learned"),ui('Son gün · {due}',"Due · {due}"),
   ui('# Haftanın öncelikleri\n\n- \n\n# Tarihli görevler\n\n{plan}\n\n# Haftanın değerlendirmesi\n',"# Weekly priorities\n\n- \n\n# Scheduled tasks\n\n{plan}\n\n# Weekly review\n"),
   ui('Hedef tarihi · {due}',"Target date · {due}"),ui("Sıradaki adımları planla.","Plan next steps."),ui("Bir kategoride belirlediğin sınıra ulaştın.","Category spending limit reached."),ui("Finans planında bu tarihe ait fatura var.","Your plan includes a bill for this date.")][n];
 return {title:templates[n],enabled:false,trigger,threshold:thresholdFor(trigger),at:'09:00',
   timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Istanbul',startDate:day,
   weekdays:[1,2,3,4,5,6,7],projectId:null,action:n===0?'task':n===1||n===3?'note':'notify',actionTitle,body,lifecycle:'active'};
}
export function switchTrigger(draft:Rule,trigger:Trigger):Rule{
  const old=template(templateIndex(draft.trigger,draft.action)),next=template(templateIndex(trigger,draft.action));
  return {...draft,trigger,threshold:thresholdFor(trigger),projectId:needsProject(trigger)?draft.projectId:null,
    action:notifyOnly(trigger)?'notify':draft.action,title:draft.title===old.title?next.title:draft.title,
    actionTitle:draft.actionTitle===old.actionTitle?next.actionTitle:draft.actionTitle,body:draft.body===old.body?next.body:draft.body};
}
const templateIndex=(t:Trigger,a:Rule['action'])=>({daily:a==='note'?1:0,taskDue:2,weekly:3,goalDue:4,projectProgress:5,budget:6,billDue:7})[t];
export const actionName=(a:string)=>({notify:ui("Bildirim","Notification"),notification:ui("Bildirim","Notification"),task:ui("Görev","Task"),note:ui("Not","Note")}[a]??a);
export const outputRoute=(kind:string,id:string)=>kind==='goal'?'Goals:record:'+id:kind==='project'?'Projects:record:'+id:kind==='task'?`Tasks:record:${id}`:kind==='note'?`Notes:record:${id}`:kind==='automation'?`Automations:record:${id}`:'Notifications';
