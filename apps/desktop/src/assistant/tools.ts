import {ui,language} from '../ui/language';
import {monday,shift,build,sum,names,dateLabel,show,type Data} from '../cadence/journal';
import {localDay} from '../cadence/client';
import {scheduledTasks,type TaskOwner} from '../tasks/client';
import {financeTotals} from '../finance/totals';
import {financeKey} from '../finance/planCloud';
import {call,type Ref,type Context} from './client';
import type {FilePage} from '../files/client';
import type {Access} from './preferences';

export const recipes={
  plan:ui("Seçtiğim kayıtları öncelik sırasına koy. Bugün için gerçekçi bir plan, ilk adım ve tahmini süre öner.","Prioritize the selected items. Suggest a realistic plan for today, the first step and estimated duration."),
  task:ui("Yapılacak işi kısa bir görev başlığı ve alt adımlar halinde taslak olarak hazırla.","Draft a short task title and subtasks."),
  note:ui("Seçili notların ana fikrini, kararları ve yapılacakları özetle. Belirsiz noktaları belirt.","Summarize the main ideas, decisions and actions in these notes. Flag uncertainties."),
  file:ui("Belgenin paylaşılan bölümünü özetle. Tarihleri, yükümlülükleri ve takip edilmesi gereken konuları listele.","Summarize the shared excerpt. List dates, obligations and follow-ups."),
};
export const categories:Ref['kind'][]=['task','note','project','goal','event','file'];
const english:Record<string,Ref['kind']>={task:'task',project:'project',note:'note',calendar:'event',event:'event',goal:'goal',file:'file',document:'file'};
const stems:Record<Ref['kind'],RegExp>={
  task:/^görev(ler)?(im|imi|imden|imde|imdeki|i|den|de|deki)?$/,
  project:/^proje(ler)?(im|imi|i|yi|imdeki|deki)?$/,
  note:/^not(lar)?(ım|ımı|um|umu|ımda|ımdaki|ı|ta|daki)?$/,
  event:/^(takvim|etkinlik)(ler)?(im|imde|imdeki|imi|de|i)?$/,
  goal:/^hedef(ler)?(im|imi|i|imdeki)?$/,
  file:/^(belge|dosya)(ler|lar)?(ım|ımı|im|imi|i|yi|ımda|imde)?$/,
};
export function interpret(raw:string,fallback:Ref['kind'],today=localDay()){
  const words=raw.toLocaleLowerCase(language==='en'?'en':'tr-TR').replace(/[?.,!]/g,' ').split(/\s+/).filter(Boolean);
  let kind=fallback,from='',to='';
  const rest:string[]=[];
  for(let i=0;i<words.length;i++){
    const w=words[i];
    const word=w.replaceAll('ı','i').replace(/s$/,'');
    const found=categories.find(k=>stems[k].test(w))??(Object.hasOwn(english,word)?english[word]:undefined);
    if(['today','tomorrow','yesterday'].includes(w)){
      from=to=shift(today,w==='today'?0:w==='tomorrow'?1:-1);continue;
    }
    if(['last','this','next'].includes(w)&&words[i+1]==='week'){
      from=shift(monday(today),w==='this'?0:w==='last'?-7:7);
      to=shift(from,6);i++;continue;
    }
    if(found){kind=found;continue}
    if(['bugün','bugünkü','yarın','yarınki','dün','dünkü'].includes(w)){
      from=to=shift(today,w.startsWith('yar')?1:w.startsWith('d')?-1:0);continue;
    }
    if(['geçen','bu','gelecek','önümüzdeki'].includes(w)&&/^hafta(ki|ya|nın)?$/.test(words[i+1]??'')){
      from=shift(monday(today),w==='bu'?0:w==='geçen'?-7:7);
      to=shift(from,6);i++;continue;
    }
    if(!['show','me','my','find','list','about','containing','all','ara','bul','göster','listele','bana','içeren','ile','ilgili','hakkında','başlıklı','ve','olan','tüm','adlı','yazdığım','eklediğim'].includes(w))rest.push(w);
  }
  return {kind,from,to,query:rest.join(' ')};
}
export async function search(owner:TaskOwner,raw:string,fallback:Ref['kind'],allow:Access[],offset:number){
  const {kind,from,to,query}=interpret(raw,fallback);
  if(!allow.includes(kind))throw Error(ui("Bu kayıt türü için Asistan ayarlarında izin ver.","Allow this record type in Assistant settings."));
  if(kind==='file'){
    if(from)throw Error(ui("Belgeleri ad veya metinle ara.","Search documents by name or text."));
    const page=await call<FilePage>('files_list',owner,{folder:'all',note:'',query,trashed:false,offset});
    return {items:page.items.filter(f=>f.kind==='file').map(f=>({kind,id:f.id,title:f.payload.title,text:''})),hasMore:page.hasMore};
  }
  if(kind==='task'&&from){
    const tasks=(await scheduledTasks(owner,from,to)).filter(t=>query.split(' ').every(w=>t.title.toLocaleLowerCase('tr-TR').includes(w)));
    return {items:tasks.slice(offset,offset+50).map(t=>({kind,id:t.id,title:t.title,text:t.dueDate??''})),hasMore:offset+50<tasks.length};
  }
  return call<{items:Context[];hasMore:boolean}>('workspace_search',owner,{query,kind,offset,filters:{from,to}});
}

export async function summary(owner:TaskOwner,kind:'week'|'finance',allow:Access[],day=localDay()){
  if(!allow.includes(kind))throw Error(ui("Asistan ayarlarından ilgili erişimi aç.","Enable access in Assistant settings."));
  if(kind==='week'){
    const start=monday(day);
    const data=await call<Data>('tracking_data',owner,{year:Number(day.slice(0,4)),id:'',digest:'',payload:null});
    const {days}=build(data);
    const keys=(['habits','routines','focus','steps','reviews'] as const);
    const lines=keys.map(k=>names[k]+' · '+show(sum(days[k],start,day)));
    if(allow.includes('task')){
      const tasks=await scheduledTasks(owner,start,day);
      lines.push(ui("Bu döneme planlanan görev · ","Tasks scheduled this period · ")+tasks.length+ui(' / Biten · ',' / Done · ')+tasks.filter(t=>t.completed).length);
    }
    return ui("Bu haftayı değerlendir ve gelecek hafta için üç uygulanabilir adım öner.\n\n","Review this week and suggest three practical steps for next week.\n\n")+dateLabel(start)+' – '+dateLabel(day)+'\n'+lines.join('\n');
  }
  const key=financeKey(owner);
  if(localStorage.getItem(key+'.pin')||localStorage.getItem(key+'.mask')==='on')throw Error(ui("Finans PIN’i veya tutar gizleme açıkken asistan finans verilerini okuyamaz.","The assistant cannot read financial data while a PIN or hidden amounts are enabled."));
  const month=day.slice(0,7);
  const rows=await financeTotals(owner,month);
  if(!rows.length)throw Error(ui("Bu ay için kayıtlı gelir veya gider bulunamadı.","No income or expenses this month."));
  const total=(type:string)=>rows.filter(r=>r.kind===type).reduce((s,v)=>s+v.amountCents,0);
  const fmt=(c:number)=>(c/100).toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
  const expense=total('expense'),income=total('income');
  const largest=rows.filter(r=>r.kind==='expense').sort((a,b)=>b.amountCents-a.amountCents).slice(0,5);
  return ui("Aylık gerçekleşen gelir ve giderleri özetle, en yüksek giderlerin payını açıkla. Yatırım önerisi verme.\n\n","Summarize monthly income and spending and the largest expense shares. Avoid investment advice.\n\n")+
    month+ui(' · Gelir ',' · Income ')+fmt(income)+ui(' · Gider ',' · Expenses ')+fmt(expense)+' · Net '+fmt(income-expense)+'\n'+
    largest.map(r=>r.category+' · '+fmt(r.amountCents)).join('\n');
}
