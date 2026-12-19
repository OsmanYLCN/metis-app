import {invokeLocal} from '../storage/localCommit';
import type {TaskOwner} from '../tasks/client';
export type Rule={title:string;enabled:boolean;trigger:Trigger;threshold?:number;endDate?:string;at:string;timeZone:string;startDate:string;weekdays:number[];projectId:string|null;action:'notify'|'task'|'note';actionTitle:string;body:string;lifecycle:'active'|'trashed'};
export type RecordRule={id:string;digest:string;payload:Rule};
export type History={id:string;ruleId:string;status:string;outputKind:string;outputId:string;title:string;message:string;at:string;event:string};
export type Page={rules:RecordRule[];projects:{id:string;title:string}[];history:History[];automatic:boolean;hasMore:boolean};
export type Report={ticket?:string;simulation?:boolean;reason?:string;created:number;blocked:number;existing:number;candidates:{id:string;title:string;action:string;event:string;problem:string;body?:string}[]};
export const changed=()=>window.dispatchEvent(new Event('metis-automations-changed'));
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{try{return await invokeLocal(command,{owner,...args}) as T}catch(e){throw new Error(e==='conflict'?'Kural veya kaynak kayıtlar değişti. Kuralı yeniden açıp önizle.':e==='recoveryRequired'?'Yedekten dönüş sonrası önce Ayarlar → Veri ve yedekler ekranındaki uzlaştırmayı tamamla.':e==='notFound'?'Kural veya bağlı aktif proje bulunamadı.':'Otomasyon işlemi tamamlanamadı. Alanları, saat dilimini ve yerel veri alanını kontrol et.')}}
export const triggers={
  daily:'Seçili her gün',weekly:'Haftalık plan',taskDue:'Tarihi gelen açık görevler',goalDue:'Hedef tarihi yaklaşıyor',
  projectProgress:'Proje ilerlemesi',budget:'Bütçe eşiği',billDue:'Fatura vadesi yaklaşıyor'
};
export type Trigger=keyof typeof triggers;
export const templates=['Günlük görev','Günlük not','Tarihi gelen görev bildirimi','Haftalık plan','Hedef takibi','Proje ilerlemesi','Bütçe uyarısı','Fatura hatırlatması'];
export const needsProject=(t:Trigger)=>['daily','weekly','taskDue','projectProgress'].includes(t);
export const notifyOnly=(t:Trigger)=>['taskDue','budget','billDue'].includes(t);
export const thresholdFor=(t:Trigger)=>t==='billDue'||t==='goalDue'?3:t==='budget'?80:t==='projectProgress'?100:undefined;
export function template(n:number):Rule{
 const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
 const trigger:Trigger=(['daily','daily','taskDue','weekly','goalDue','projectProgress','budget','billDue'] as const)[n];
 const actionTitle=['Günümü planla · {date}','Günlük · {date}','{source} için zamanı geldi','Haftalık plan · {date}',
   'Hedefi gözden geçir · {source}','Proje ilerledi · {source}','Aylık bütçeni kontrol et','Fatura kontrolü · {due}'][n];
 const body=['','# Bugün\n\n- Öncelikler\n- Öğrendiklerim','Son gün · {due}',
   '# Haftanın öncelikleri\n\n- \n\n# Tarihli görevler\n\n{plan}\n\n# Haftanın değerlendirmesi\n',
   'Hedef tarihi · {due}','Sıradaki adımları planla.','Bir kategoride belirlediğin sınıra ulaştın.','Finans planında bu tarihe ait fatura var.'][n];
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
export const actionName=(a:string)=>({notify:'Bildirim',notification:'Bildirim',task:'Görev',note:'Not'}[a]??a);
export const outputRoute=(kind:string,id:string)=>kind==='goal'?'Goals:record:'+id:kind==='project'?'Projects:record:'+id:kind==='task'?`Tasks:record:${id}`:kind==='note'?`Notes:record:${id}`:kind==='automation'?`Automations:record:${id}`:'Notifications';
