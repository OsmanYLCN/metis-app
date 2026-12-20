import {dateLocale,ui} from '../ui/language';
import {useEffect,useState} from 'react';
import {ArrowUpRight, ChevronRight, RefreshCw, Search} from 'lucide-react';
import {TemporalField} from '../ui/TemporalField';
import {call as notes,type NotePage} from '../notes/client';
import {call as finance,money,type MoneyPage} from '../finance/money';
import type {TaskOwner} from '../tasks/client';
import type {Recurrence} from '../planning/client';
import {inboxName} from './captureStore';

export function CaptureInbox({owner,open,view}:{owner:TaskOwner;open:(id:string,at:string)=>void;view:(id:string)=>void}){
  const [query,setQuery]=useState(''),[offset,setOffset]=useState(0),[refresh,reload]=useState(0);
  const [page,setPage]=useState<NotePage>(),[error,setError]=useState('');
  useEffect(()=>{
    let alive=true;
    setError('');setPage(undefined);
    const timer=setTimeout(()=>{
      void notes<NotePage>('notes_list',owner,{query:query.trim(),collection:inboxName,tag:'',lifecycle:'active',pinned:false,sort:'created',offset})
        .then(data=>{if(alive)setPage(data)})
        .catch(()=>{if(alive)setError(ui("Gelen kutusu açılamadı. Kayıtlarını Notlar’da da bulabilirsin.","Could not open inbox. You can also find these items in Notes."))});
    },140);
    return ()=>{alive=false;clearTimeout(timer)};
  },[owner.projectRef,owner.userId,query,offset,refresh]);
  return <section className="capture-inbox" aria-label={ui("Bekleyen kayıtlar","Pending items")}>
    <header><strong>{ui("Bekleyenler","Pending")} {page&&' · '+page.total}</strong>
      <label><Search size={15}/><input type="search" maxLength={100} aria-label={ui("Gelen kutusunda ara","Search inbox")} placeholder={ui("Ara","Search")} value={query}
        onChange={e=>{setQuery(e.target.value);setOffset(0)}}/></label>
      <button type="button" className="icon-button" aria-label={ui("Gelen kutusunu yenile","Refresh inbox")} onClick={()=>reload(n=>n+1)}><RefreshCw size={15}/></button>
    </header>
    {error?<p role="alert">{error}</p>:!page?<small>{ui("Yükleniyor…","Loading…")}</small>:<>
      {!page.items.length&&<p>{query?ui("Eşleşen kayıt yok.","No matches."):ui("Kutun boş. Buraya bıraktığın fikirleri daha sonra düzenleyebilirsin.","Inbox empty. Save ideas here to organize later.")}</p>}
      {page.items.map(item=><div key={item.id} className="capture-row">
        <button type="button" title={ui("Dönüştür","Convert")} onClick={()=>open(item.id,item.updatedAt)}>
          <span><strong>{item.title}</strong>{item.excerpt&&<small>{item.excerpt}</small>}</span>
          <time>{new Date(item.updatedAt).toLocaleDateString(dateLocale,{day:'numeric',month:'short'})}</time>
          <span>{ui("Dönüştür","Convert")}</span><ChevronRight size={14}/>
        </button>
        <button type="button" className="icon-button" title={ui("Notlarda aç","Open in Notes")} aria-label={item.title+ui(" · Notlarda aç"," · Open in Notes")} onClick={()=>view(item.id)}><ArrowUpRight size={16}/></button>
      </div>)}
      {(!!offset||page.hasMore)&&<div className="quick-buttons">
        <button type="button" className="text-button" disabled={!offset} onClick={()=>setOffset(offset-50)}>{ui("Önceki","Previous")}</button>
        <button type="button" className="text-button" disabled={!page.hasMore} onClick={()=>setOffset(offset+50)}>{ui("Sonraki","Next")}</button>
      </div>}
    </>}
  </section>;
}

export function SpendingAccount({owner,date,value,change}:{owner:TaskOwner;date:string;value:string;change:(v:string)=>void}){
  const [data,setData]=useState<MoneyPage>(),[failed,setFailed]=useState(false);
  const month=date.slice(0,7);
  useEffect(()=>{
    let alive=true;
    if(!month)return;
    setFailed(false);
    void finance<MoneyPage>('money_page',owner,{month,query:'',account:'',offset:0,showVoid:false})
      .then(d=>{if(alive)setData(d)}).catch(()=>{if(alive)setFailed(true)});
    return ()=>{alive=false};
  },[month,owner.projectRef,owner.userId]);
  return <label>{ui("Hesap","Account")}<select value={value} onChange={e=>change(e.target.value)}>
    <option value="">{ui("Hesapsız","No account")}</option>
    {data?.accounts.filter(a=>!a.payload.archived).map(a=><option key={a.id} value={a.id}>{a.payload.title} · {money(a.balanceCents)}</option>)}
  </select>{failed&&<small>{ui("Hesaplar yüklenemedi. Harcamayı hesapsız kaydedebilirsin.","Could not load accounts. You can save without one.")}</small>}</label>;
}

export const frequencies={none:ui("Tek sefer","Once"),daily:ui("Günlük","Daily"),weekly:ui("Haftalık","Weekly"),monthly:ui("Aylık","Monthly"),yearly:ui("Yıllık","Yearly")};
export function RepeatFields({rule,date,change}:{rule:Recurrence;date:string;change:(rule:Recurrence)=>void}){
  return <>
    <div className="quick-fields">
      <label>{ui("Tekrar","Repeat")}<select value={rule.frequency} onChange={e=>change({frequency:e.target.value as Recurrence['frequency'],weekdays:[],interval:1,until:null,count:null})}>
        {Object.entries(frequencies).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      {rule.frequency!=='none'&&<>
        <label>{ui("Kaç","How many")} {({daily:ui("günde","days"),weekly:'haftada',monthly:'ayda',yearly:ui("yılda","years")})[rule.frequency]} {ui("bir?","interval?")}
          <input type="number" min="1" max="99" required value={rule.interval||''} onChange={e=>change({...rule,interval:Number(e.target.value)})}/>
        </label>
        <label>{ui("Son tekrar günü","Last occurrence")}<TemporalField type="date" min={date} max="9999-12-31" value={rule.until??''} onChange={e=>change({...rule,until:e.target.value||null})}/></label>
      </>}
    </div>
    {rule.frequency==='weekly'&&<div className="search-kinds capture-week" role="group" aria-label={ui("Tekrar günleri","Repeat on")}>
      {[ui("Pzt","Mon"),ui("Sal","Tue"),ui("Çar","Wed"),ui("Per","Thu"),ui("Cum","Fri"),ui("Cmt","Sat"),ui("Paz","Sun")].map((day,i)=>{
        const selected=rule.weekdays.length?rule.weekdays:[new Date(date+'T12:00:00').getDay()||7];
        const active=selected.includes(i+1);
        return <button key={day} type="button" aria-pressed={active} disabled={active&&selected.length===1}
          onClick={()=>change({...rule,weekdays:active?selected.filter(d=>d!==i+1):[...selected,i+1].sort()})}>{day}</button>;
      })}
    </div>}
  </>;
}
