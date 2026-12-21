import {dateLocale,ui} from '../ui/language';
import {useState} from 'react';
import {dateOf,ruleKinds,type Month,type Plan,type LedgerRow} from './forecast';
import {money,today} from './money';
import {display,names,progress} from './tracking';
import type {Edit} from './PlanEditor';

const groups={ledger:ui("Hesap hareketi","Account transaction"),plan:'Plan',auto:ui("Kart ödemesi","Card payment"),closing:ui("Hesap kesimi","Statement closing"),track:ui("Vade ve hedef","Due dates and goals")};
export function FinanceAgenda({row,plan,ledger,edit}:{row:Month;plan:Plan;ledger:LedgerRow[];edit:(e:Edit)=>void}){
  const [filter,setFilter]=useState('');
  const events:{date:string;title:string;source:keyof typeof groups;value:string;detail?:string;open?:()=>void}[]=[];
  for(const e of row.events){
    if(!e.amount||e.kind==='bill')continue;
    const rule=plan.rules.find(r=>r.id===e.rule);
    events.push({date:e.date,title:e.title,source:e.source,value:money(e.amount),
      detail:rule?ruleKinds[rule.kind]:undefined,open:rule?()=>edit({type:'rule',rule}):undefined});
  }
  for(const {payload:p} of ledger){
    if(!('card' in p)||!p.card||p.archived)continue;
    const date=dateOf(row.month,p.card.closingDay);
    if(date<p.openingDate)continue;
    const due=new Date(date+'T12:00:00');
    due.setDate(due.getDate()+p.card.dueDays);
    events.push({date,title:p.title,source:'closing',value:ui("Son ödeme ","Due date ")+due.toLocaleDateString(dateLocale)});
  }
  for(const t of plan.tracks??[]){
    const left=t.amount-progress(t,row.month+'-31');
    if(t.due.startsWith(row.month))events.push({date:t.due,title:[t.person,t.title].filter(Boolean).join(' · '),
      source:'track',detail:names[t.kind],value:left?ui("Kalan ","Remaining ")+display(left,t.currency):ui("Tamamlandı","Completed")});
  }
  const visible=events.filter(e=>!filter||filter===e.source).sort((a,b)=>a.date.localeCompare(b.date));
  return <section>
    <header><h3>{ui("Finans takvimi","Finance calendar")}</h3><select aria-label={ui("Takvimde göster","Show on calendar")} value={filter} onChange={e=>setFilter(e.target.value)}>
      <option value="">{ui("Tümü","All")}</option>{Object.entries(groups).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></header>
    {!visible.length&&<p>{ui("Bu ay için gösterilecek hareket yok.","No transactions this month.")}</p>}
    {visible.map((e,i)=><div className="fp-event" key={i}>
      <time dateTime={e.date} className={e.date===today()?'fp-net':''}>{e.date===today()?ui("Bugün","Today"):new Date(e.date+'T12:00:00').toLocaleDateString(dateLocale,{day:'2-digit',weekday:'short'})}</time>
      <span>{e.open?<button className="text-button" onClick={e.open}>{e.title}</button>:e.title}
        <small>{e.detail?e.detail+' · ':''}{groups[e.source]}</small></span><b>{e.value}</b></div>)}
  </section>
}
