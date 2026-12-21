import {ui} from '../ui/language';
import {createTask,type TaskOwner,type TaskPriority} from '../tasks/client';
import {createEntry} from '../workspace/client';
import {createGoal} from '../goals/client';
import {createEvent} from '../calendar/client';
import {defaultPlan,type Recurrence} from '../planning/client';
import {call as notes,blank,type NoteRecord} from '../notes/client';
import {call as money,cents,type Entry,type RecordItem} from '../finance/money';
import type {CaptureKind} from '../dashboard/preferences';
import {normalizeAmount,safeLink} from './captureText';

export const inboxName='Gelen kutusu';
export const linksName='Bağlantılar';
export const newId=()=>crypto.randomUUID().replaceAll('-','');
export type CaptureDraft={
  kind:CaptureKind;title:string;body:string;date:string;start:string;end:string;priority:TaskPriority;pinned:boolean;
  recurrence:Recurrence;amount:string;category:string;accountId:string;url:string;
};
export type Receipt={label:string;route:string;pending?:NoteRecord};

export async function readSource(owner:TaskOwner,id:string){
  const source=await notes<NoteRecord>('notes_get',owner,{id});
  if(!source.digest||source.id!==id||source.payload.library.collection!==inboxName||source.payload.library.lifecycle!=='active')
    throw new Error(ui("Bu kayıt artık gelen kutusunda yok. Listeyi yenile.","Item no longer in inbox. Refresh."));
  return source;
}

export async function archiveSource(owner:TaskOwner,source:NoteRecord){
  const {id,digest,payload}=source;
  const saved=await notes<NoteRecord>('notes_save',owner,{id,digest,payload:{
    ...payload,library:{...payload.library,lifecycle:'archived'}
  }});
  if(saved?.id!==id||saved.payload.library.lifecycle!=='archived')throw new Error(ui("Arşivleme doğrulanamadı. Notlar’ı kontrol et.","Could not confirm archiving. Check Notes."));
}

// Reuse the same destination key on retry, even after the window was closed.
async function conversionId(source:NoteRecord){
  const bytes=new TextEncoder().encode('metis-capture-v1/'+source.id);
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash,0,16),n=>n.toString(16).padStart(2,'0')).join('');
}

export async function commitCapture(owner:TaskOwner,requestId:string,d:CaptureDraft,source?:NoteRecord):Promise<Receipt>{
  const {kind,date,start,end,body}=d;
  const title=d.title.trim();
  if(!title||Array.from(title).length>200||/[\r\n\t]/.test(title))throw new Error(ui("Başlık tek satırda 1–200 karakter olmalı.","Use a single-line title of 1–200 characters."));
  const limit=kind==='expense'?2000:kind==='goal'?10000:kind==='event'||kind==='reminder'?5000:20000;
  if([...body].length>limit)throw new Error(ui("İçeriği bu kayıt türü için ","Shorten the content to ")+limit+ui(" karaktere kısalt. Kaynak not değişmez."," characters. Source note stays unchanged."));
  if(kind==='note'||kind==='inbox'||kind==='link'){
    const payload=source?structuredClone(source.payload):blank();
    payload.title=title;
    payload.pinned=d.pinned;
    payload.library.collection=kind==='inbox'?inboxName:kind==='link'?linksName:'';
    payload.body=body;
    if(kind==='link'){
      const url=safeLink(d.url.trim());
      if(!url||url.length>4096)throw new Error(ui("http:// veya https:// ile başlayan, kullanıcı bilgisi içermeyen bir adres yaz.","Enter an http:// or https:// URL without credentials."));
      payload.body=url+(body?'\n\n'+body:'');
    }
    if(payload.body.length>20000)throw new Error(ui("İçerik bağlantıyla birlikte en fazla 20.000 karakter olabilir.","Content including link must fit 20,000 characters."));
    const id=source?.id??requestId;
    const stored=await notes<NoteRecord>('notes_save',owner,{id,digest:source?.digest??'',payload});
    if(stored?.id!==id||!stored.digest)throw new Error(ui("Notun kaydedildiği doğrulanamadı. Notlar’ı kontrol et.","Could not confirm save. Check Notes."));
    return {label:title,route:'Notes:record:'+id};
  }
  if(source&&(await readSource(owner,source.id)).digest!==source.digest)
    throw new Error(ui("Gelen kutusundaki metin değişmiş. Kaydı yeniden aç.","Inbox text changed. Reopen item."));
  const id=source?await conversionId(source):requestId;
  let route:string;
  switch(kind){
    case 'task':
      await createTask(owner,id,title,{dueDate:date||null,priority:d.priority});
      route='Tasks';break;
    case 'project':
      await createEntry(owner,'project',id,{title,body,state:'active',pinned:false});
      route='Projects';break;
    case 'goal':
      await createGoal(owner,id,{title,description:body,state:'active',progress:0,targetDate:date||null});
      route='Goals';break;
    case 'expense':{
      const category=d.category.trim();
      if(!category||!date)throw new Error(ui("Harcama için bir kategori ve tarih seç.","Choose a category and date."));
      const payload:Entry={title,category,direction:'expense',entryDate:date,currency:'TRY',amountCents:cents(normalizeAmount(d.amount)),
        book:{accountId:d.accountId||null,memo:body,reason:'',voided:false}};
      const record=await money<RecordItem>('money_save',owner,{id,kind:'finance',digest:'',payload});
      if(record?.id!==id||record.kind!=='finance')throw new Error(ui("Harcama doğrulanamadı. Finans’tan işlemlerini kontrol et.","Could not confirm expense. Check Finance."));
      route='Finance';break;
    }
    case 'event':
    case 'reminder':{
      if(!date||kind==='reminder'&&!start)throw new Error(ui("Bir tarih ve hatırlatma saati seç.","Choose reminder date and time."));
      if(end&&(!start||end<=start))throw new Error(ui("Bitiş saati başlangıçtan sonra olmalı.","End time must follow start."));
      const r=d.recurrence;
      if(r.until&&r.until<date)throw new Error(ui("Tekrar bitişi başlangıçtan önce olamaz.","Repeat end cannot precede start."));
      if(r.frequency==='weekly'&&r.weekdays.length&&!r.weekdays.includes(new Date(date+'T12:00:00').getDay()||7))
        throw new Error(ui("Başlangıç tarihinin haftanın seçili günlerinden biri olması gerekiyor.","Start must fall on a selected weekday."));
      await createEvent(owner,id,{title,details:body,eventDate:date,startTime:start||null,endTime:end||null,
        plan:{...defaultPlan(),category:kind,recurrence:r}});
      route='Calendar';break;
    }
  }
  const receipt={label:title,route:route+':record:'+id};
  // The destination and source use different storage commands. Never archive before a confirmed save.
  if(source){
    try{await archiveSource(owner,source)}
    catch{return {...receipt,pending:source}}
  }
  return receipt;
}
