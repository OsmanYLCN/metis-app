import {dateLocale,ui} from '../ui/language';
import {useState} from 'react';
import {money,today} from './money';
import {monthTitle,type Month} from './forecast';

const short=(n:number)=>new Intl.NumberFormat('tr-TR',{notation:'compact',maximumFractionDigits:1}).format(n/100);
const monthLabel=(m:string)=>new Date(m+'-01T12:00:00').toLocaleDateString(dateLocale,{month:'short',year:'2-digit'});
export function Trend({history,future,selected,select}:{history:Month[];future:Month[];selected:Month;select:(m:string)=>void}){
  const [outlook,setOutlook]=useState(false);
  const rows=outlook?future:history;
  const [hover,setHover]=useState('');
  const [net,setNet]=useState(false);
  const values=rows.flatMap(r=>net?[r.net]:[r.bank,r.debt]);
  const low=Math.min(0,...values),high=Math.max(0,...values),range=high-low||100;
  const y=(v:number)=>6+88*(1-(v-low)/range);
  const x=(i:number)=>(i+.5)*100/rows.length;
  const active=rows.find(r=>r.month===hover)??selected;
  const line=(key:'bank'|'debt'|'net')=><polyline points={rows.map((r,i)=>x(i)+','+y(r[key])).join(' ')}
    className={'fp-'+key} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>;
  return <section className="fp-chart">
    <header><select aria-label={ui("Grafik dönemi","Chart period")} value={outlook?'future':'past'} onChange={e=>setOutlook(e.target.value==='future')}>
      <option value="past">{ui("Son 12 ay","Last 12 months")}</option><option value="future">{ui("36 aylık tahmin","36-month forecast")}</option></select><button className="text-button" onClick={()=>setNet(!net)}>{net?ui("Banka ve borç","Bank and debt"):ui("Net durumu gör","Show net position")}</button></header>
    <div className="fp-legend"><strong>{monthLabel(active.month)}</strong>{net?<span className="fp-net">Net {money(active.net)}</span>:<>
      <span className="fp-bank">{ui("Banka","Bank")} {money(active.bank)}</span><span className="fp-debt">{ui("Borç","Debt")} {money(active.debt)}</span></>}</div>
    <div className="fp-plot" onMouseLeave={()=>setHover('')}>
      {[0,.5,1].map(f=><div key={f} className="fp-axis" style={{top:y(low+f*range)+'%'}}><small>{short(low+f*range)}</small></div>)}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {low<0&&<line x1="0" x2="100" y1={y(0)} y2={y(0)} stroke="var(--muted)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke"/>}
        {net?line('net'):<>{line('bank')}{line('debt')}</>}
      </svg>
      {rows.map((r,i)=><button key={r.month} aria-current={active===r?'date':undefined} tabIndex={selected===r?0:-1}
        aria-label={monthTitle(r.month)+' banka '+money(r.bank)+ui(" borç "," debt ")+money(r.debt)+' net '+money(r.net)}
        onMouseEnter={()=>setHover(r.month)} onFocus={()=>setHover(r.month)} onBlur={()=>setHover('')}
        onKeyDown={e=>{const next=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:-1;
          if(rows[next]){e.preventDefault();e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()}}}
        onClick={()=>select(r.month)}>
        {active===r&&(net?['net'] as const:['bank','debt'] as const).map(key=><i key={key} className={'fp-'+key} style={{top:y(r[key])+'%'}}/>)}
      </button>)}
    </div>
    <div className="fp-labels">{(outlook?[0,12,24,35]:[0,4,8,11]).map(i=><span key={i}>{monthLabel(rows[i].month)}</span>)}</div>
  </section>
}

export function Daily({row}:{row:Month}){
  const [day,setDay]=useState(-1);
  const peak=Math.max(100,...row.dailyBars,row.limit);
  const current=row.month===today().slice(0,7)?+today().slice(8)-1:-1;
  const selected=day<0?current:day;
  return <section className="fp-chart">
    <header><h3>{ui("Günlük harcama","Daily spending")}</h3><small>{ui("Banka ve kart","Bank and card")}</small></header>
    <div className="fp-legend">{selected>=0?<strong>{selected===current?ui("Bugün","Today"):(selected+1)+ui(". gün"," days")} · {money(row.dailyBars[selected])}</strong>:<strong>{monthTitle(row.month)}</strong>}
      <span className="fp-net">Limit {row.left?money(row.limit):'—'}</span></div>
    <div className="fp-plot fp-bars" onMouseLeave={()=>setDay(-1)}>
      {!row.dailyBars.some(Boolean)&&<small className="fp-no-bars">{ui("Bu ay günlük harcama yok","No daily spending this month")}</small>}
      {[0,.5,1].map(f=><div key={f} className="fp-axis" style={{top:(94-f*88)+'%'}}><small>{short(peak*f)}</small></div>)}
      {row.dailyBars.map((v,i)=><span key={i} aria-label={(i+1)+ui(". gün "," days ")+money(v)} role="img" tabIndex={v||current===i?0:-1}
        onMouseEnter={()=>setDay(i)} onFocus={()=>setDay(i)} onBlur={()=>setDay(-1)}>
        <b style={{height:(v?Math.max(1,88*v/peak):0)+'%'}} className={selected===i?'fp-net':'fp-bank'}/></span>)}
      {row.limit>0&&<div className="fp-limit" style={{top:(94-row.limit/peak*88)+'%'}}/>}
    </div>
    <div className="fp-labels">{[1,8,15,22,row.dailyBars.length].map(i=><span key={i}>{i}</span>)}</div>
  </section>
}

export function Breakdown({row}:{row:Month}){
  const groups=[[ui("Sabit gider","Fixed expense"),row.fixed],[ui("Borç ödemesi","Debt payment"),row.paid],[ui("Günlük","Daily"),row.daily],[ui("Kalan","Remaining"),Math.max(0,row.remaining)]] as const;
  const total=groups.reduce((s,[,v])=>s+v,0);
  let offset=0;
  return <section className="fp-breakdown"><h3>{ui("Banka bütçesi","Bank budget")}</h3>
    <div><svg viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r="42" fill="none" stroke="var(--border)" strokeWidth="11"/>
      {total>0&&groups.map(([label,v],i)=>{
        const arc=100*v/total;
        const start=offset;offset+=arc;
        return <circle key={label} cx="50" cy="50" r="42" pathLength="100" transform="rotate(-90 50 50)" fill="none"
          stroke={'var(--part'+i+')'} strokeWidth="11" strokeDasharray={arc+' '+(100-arc)} strokeDashoffset={-start}/>;
      })}
      <text x="50" y="49" textAnchor="middle" fill="var(--text)" fontSize="14" fontWeight="600">{row.income?(row.income-row.remaining>9.99*row.income?'>999%':Math.round((row.income-row.remaining)*100/row.income)+'%'):'—'}</text>
      <text x="50" y="62" textAnchor="middle" fill="var(--muted)" fontSize="8">{ui("kullanım","used")}</text>
    </svg>
    <dl>{groups.map(([label,v],i)=><div key={label}><dt><i style={{background:'var(--part'+i+')'}}/>{label}</dt><dd>{money(i===3?row.remaining:v)}</dd></div>)}</dl></div>
  </section>
}
