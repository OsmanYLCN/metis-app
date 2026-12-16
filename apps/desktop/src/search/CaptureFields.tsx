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
        .catch(()=>{if(alive)setError('Gelen kutusu açılamadı. Kayıtlarını Notlar’da da bulabilirsin.')});
    },140);
    return ()=>{alive=false;clearTimeout(timer)};
  },[owner.projectRef,owner.userId,query,offset,refresh]);
  return <section className="capture-inbox" aria-label="Bekleyen kayıtlar">
    <header><strong>Bekleyenler {page&&' · '+page.total}</strong>
      <label><Search size={15}/><input type="search" maxLength={100} aria-label="Gelen kutusunda ara" placeholder="Ara" value={query}
        onChange={e=>{setQuery(e.target.value);setOffset(0)}}/></label>
      <button type="button" className="icon-button" aria-label="Gelen kutusunu yenile" onClick={()=>reload(n=>n+1)}><RefreshCw size={15}/></button>
    </header>
    {error?<p role="alert">{error}</p>:!page?<small>Yükleniyor…</small>:<>
      {!page.items.length&&<p>{query?'Eşleşen kayıt yok.':'Kutun boş. Buraya bıraktığın fikirleri daha sonra düzenleyebilirsin.'}</p>}
      {page.items.map(item=><div key={item.id} className="capture-row">
        <button type="button" title="Dönüştür" onClick={()=>open(item.id,item.updatedAt)}>
          <span><strong>{item.title}</strong>{item.excerpt&&<small>{item.excerpt}</small>}</span>
          <time>{new Date(item.updatedAt).toLocaleDateString('tr-TR',{day:'numeric',month:'short'})}</time>
          <span>Dönüştür</span><ChevronRight size={14}/>
        </button>
        <button type="button" className="icon-button" title="Notlarda aç" aria-label={item.title+' · Notlarda aç'} onClick={()=>view(item.id)}><ArrowUpRight size={16}/></button>
      </div>)}
      {(!!offset||page.hasMore)&&<div className="quick-buttons">
        <button type="button" className="text-button" disabled={!offset} onClick={()=>setOffset(offset-50)}>Önceki</button>
        <button type="button" className="text-button" disabled={!page.hasMore} onClick={()=>setOffset(offset+50)}>Sonraki</button>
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
  return <label>Hesap<select value={value} onChange={e=>change(e.target.value)}>
    <option value="">Hesapsız</option>
    {data?.accounts.filter(a=>!a.payload.archived).map(a=><option key={a.id} value={a.id}>{a.payload.title} · {money(a.balanceCents)}</option>)}
  </select>{failed&&<small>Hesaplar yüklenemedi. Harcamayı hesapsız kaydedebilirsin.</small>}</label>;
}

export const frequencies={none:'Tek sefer',daily:'Günlük',weekly:'Haftalık',monthly:'Aylık',yearly:'Yıllık'};
export function RepeatFields({rule,date,change}:{rule:Recurrence;date:string;change:(rule:Recurrence)=>void}){
  return <>
    <div className="quick-fields">
      <label>Tekrar<select value={rule.frequency} onChange={e=>change({frequency:e.target.value as Recurrence['frequency'],weekdays:[],interval:1,until:null,count:null})}>
        {Object.entries(frequencies).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      {rule.frequency!=='none'&&<>
        <label>Kaç {({daily:'günde',weekly:'haftada',monthly:'ayda',yearly:'yılda'})[rule.frequency]} bir?
          <input type="number" min="1" max="99" required value={rule.interval||''} onChange={e=>change({...rule,interval:Number(e.target.value)})}/>
        </label>
        <label>Son tekrar günü<TemporalField type="date" min={date} max="9999-12-31" value={rule.until??''} onChange={e=>change({...rule,until:e.target.value||null})}/></label>
      </>}
    </div>
    {rule.frequency==='weekly'&&<div className="search-kinds capture-week" role="group" aria-label="Tekrar günleri">
      {['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map((day,i)=>{
        const selected=rule.weekdays.length?rule.weekdays:[new Date(date+'T12:00:00').getDay()||7];
        const active=selected.includes(i+1);
        return <button key={day} type="button" aria-pressed={active} disabled={active&&selected.length===1}
          onClick={()=>change({...rule,weekdays:active?selected.filter(d=>d!==i+1):[...selected,i+1].sort()})}>{day}</button>;
      })}
    </div>}
  </>;
}
