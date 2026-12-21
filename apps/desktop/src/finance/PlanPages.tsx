import {ui} from '../ui/language';
import {display} from './tracking';
import {useState} from 'react';
import {ArrowUpRight,ChevronLeft,ChevronRight,Pencil} from 'lucide-react';
import {adjacentMonth} from './MonthComparison';
import {money} from './money';
import {monthTitle,debtKinds,debtStart,ruleKinds,occurs,type Month,type Plan,type Projection,type Rule} from './forecast';
import {Breakdown,Daily,Trend} from './PlanCharts';
import type {Edit} from './PlanEditor';

type Page={data:Projection;plan:Plan;row:Month;edit:(v:Edit)=>void;select:(m:string)=>void};
const signed=(n:number)=>n<0?'fp-debt':'';
const day=(date:string)=>date.slice(8)+'.'+date.slice(5,7)+'.'+date.slice(0,4);
function Metrics({items}:{items:[string,number|null,string][]}){
  return <div className="finance-metrics fp-metrics">{items.map(([name,v,info])=><div key={name}>
    <span>{name}</span><strong className={v===null?'':signed(v)}>{v===null?'—':money(v)}</strong><small>{info}</small>
  </div>)}</div>
}

export function Summary({row:r,data,select,edit}:Page){
  const current=data.present;
  const [expanded,setExpanded]=useState(false);
  const events=r.events.filter(e=>e.kind!=='bill'&&e.amount!==0);
  const source={ledger:ui("Kayıt","Record"),auto:ui("Kart devri","Card carryover"),plan:'Plan'};
  return <>
    <Metrics items={[
      [ui("Ay sonu banka","Closing bank balance"),r.bank,current?ui("Bugün ","Today ")+money(current.bankNow):ui("Nakit dahil","Including cash")],
      [ui("Ay sonu borç","Closing debt"),r.debt,current?ui("Bugün ","Today ")+money(current.debtNow):ui("Faiz dahil","Including interest")],
      [ui("Net durum","Net position"),r.net,r.credit?ui("Kart alacağı dahil","Including card credit"):ui("Banka − borç","Bank − debt")],
      [ui("Günlük limit","Daily limit"),r.left?r.limit:null,r.left?r.left+ui(" gün kaldı"," days left"):ui("Dönem bitti","Period ended")]]}/>
    <div className="fp-charts"><Trend history={data.history.slice(-12)} future={data.rows} selected={r} select={select}/><Daily key={r.month} row={r}/></div>
    <div className="fp-charts"><Breakdown row={r}/>
      <section><h3>{ui("Ayın hareketleri","Monthly transactions")}</h3><dl>{([
        [ui("Gelir","Income"),r.income],[ui("Borç ödemesi","Debt payment"),r.paid],[ui("Kart alışverişi","Card purchase"),r.added],
        [ui("Günlük giderler öncesi","Before daily spending"),r.remaining+r.daily],[ui("Aydan kalan","Remaining this month"),r.remaining],
      ] as const).map(([k,v])=><div key={k}><dt>{k}</dt><dd className={signed(v)}>{money(v)}</dd></div>)}</dl></section>
    </div>
    <section><header><h3>{ui("Hareket takvimi","Transaction calendar")}</h3><small>{events.length} {ui("hareket","transactions")}</small></header>
      {!events.length&&<p>{ui("Bu ay için kayıt veya plan yok. Maaşlar sekmesinden düzenli gelirini ekleyebilirsin.","No entries or plans this month. Add regular income under Salaries.")}</p>}
      {events.slice(0,expanded?undefined:6).map((e,i)=><div className="fp-event" key={i}>
        <small>{day(e.date)}</small><span>{e.title}<small>{source[e.source]} · {data.debts.find(d=>d.id===e.target)?.title??'Banka / nakit'}</small></span>
        <b className={['salary','income','refund'].includes(e.kind)?'fp-bank':''}>{money(e.amount)}</b></div>)}
      {events.length>6&&<button className="text-button" onClick={()=>setExpanded(!expanded)}>{expanded?ui("Daha az göster","Show less"):ui("Tümünü göster","Show all")}</button>}
    </section>
    <button className="text-button" onClick={()=>edit({type:'settings'})}>{ui("Plan ayarlarını düzenle","Edit plan settings")} <ArrowUpRight size={15}/></button>
  </>
}

export function Timeline({data,row,select}:Page){
  const [past,setPast]=useState(false);
  const period=past?data.history:data.rows;
  return <><header><h3>{monthTitle(period[0].month)} – {monthTitle(period[35].month)}</h3>
    <button className="text-button" onClick={()=>setPast(!past)}>{past?ui("İleriye bak","Look ahead"):ui("Geçmişe bak","Look back")}</button></header>
    <div className="fp-scroll"><table><thead><tr>
    {[ui("Ay","Month"),ui("Gelir","Income"),ui("Sabit gider","Fixed expense"),ui("Borç ödemesi","Debt payment"),ui("Günlük öncesi","Before daily spending"),ui("Günlük gider","Daily expenses"),ui("Kalan","Remaining"),ui("Kart alışverişi","Card purchase"),ui("Banka","Bank"),ui("Borç","Debt"),'Net'].map(k=><th key={k}>{k}</th>)}
  </tr></thead><tbody>{period.map(r=><tr key={r.month} aria-current={r===row?'date':undefined}>
    <th><button className="text-button" onClick={()=>select(r.month)}>{monthTitle(r.month)} <ArrowUpRight size={13}/></button></th>
    {[r.income,r.fixed,r.paid,r.remaining+r.daily,r.daily,r.remaining,r.added,r.bank,r.debt,r.net].map((n,i)=>
      <td className={signed(n)} key={i}>{money(n)}</td>)}
  </tr>)}</tbody></table></div></>
}

export function Salaries({plan,row,data,select,edit}:Page){
  const year=data.year;
  return <>
    <Metrics items={[[ui("Seçili ay","Selected month"),row.expectedSalary,row.actualSalary?ui("Maaş kaydı kullanıldı","Salary entry used"):ui("Planlanan net","Planned net")],
      [ui("Bugüne kadar","To date"),row.salaryReceived,ui("Seçili ay içinde","Within selected month")],[ui("12 aylık gelir","12-month income"),year.reduce((s,r)=>s+r.expectedSalary,0),ui("Yalnızca maaş","Salary only")],
      [ui("36 aylık gelir","36-month income"),data.rows.reduce((s,r)=>s+r.expectedSalary,0),ui("Yalnızca maaş","Salary only")]]}/>
    <header><div className="fp-tools">
      <button aria-label={ui("Önceki dönem","Previous period")} className="text-button" disabled={row.month<'1901-01'} onClick={()=>select(adjacentMonth(row.month,-12))}><ChevronLeft size={16}/></button>
      <h3>{monthTitle(year[0].month)} – {monthTitle(year[11].month)}</h3>
      <button aria-label={ui("Sonraki dönem","Next period")} className="text-button" disabled={row.month>='9996-01'} onClick={()=>select(adjacentMonth(row.month,12))}><ChevronRight size={16}/></button>
    </div><button className="text-button" onClick={()=>edit({type:'settings'})}>{ui("Maaş günü ·","Payday ·")} {plan.payday} <Pencil size={13}/></button></header>
    <p>{ui("Yalnızca değiştiği ayı gir. “Maaş” kategorisindeki gelirler o ayın planının yerini alır.","Enter changes only. Income categorized as “Salary” or “Maaş” replaces that month’s salary plan.")}</p>
    <div className="fp-scroll"><table><thead><tr><th>{ui("Ay","Month")}</th><th>{ui("Girilen net","Net entered")}</th><th>{ui("Geçerli maaş","Effective salary")}</th><th>{ui("Kaynak","Source")}</th><th></th></tr></thead>
      <tbody>{year.map(r=><tr key={r.month} aria-current={r===row?'date':undefined}><th>{monthTitle(r.month)}</th>
        <td>{plan.salaries[r.month]!=null?money(plan.salaries[r.month]):'—'}</td><td>{money(r.expectedSalary)}</td>
        <td>{r.actualSalary?ui("Kayıt","Record"):plan.salaries[r.month]!=null?'Plan':r.salary?ui("Devreden","Carried over"):'—'}</td>
        <td><button className="text-button" onClick={()=>edit({type:'salary',month:r.month})}>{plan.salaries[r.month]!=null?ui("Değiştir","Change"):ui("Maaş gir","Enter salary")}</button></td>
      </tr>)}</tbody></table></div>
  </>
}

export function Debts({data,row,edit,plan,select}:Page){
  const now=data.present;
  const [history,setHistory]=useState<string>();
  return <>
    <Metrics items={[[ui("Bugünkü borç","Debt today"),now?.debtNow??null,ui("Plan dahil","Including plan")],[ui("Ödemeler","Payments"),row.paid,ui("Seçili ay","Selected month")],
      [ui("Aylık faiz","Monthly interest"),Object.values(row.interest).reduce((a,b)=>a+b,0),ui("Seçili ay","Selected month")],[ui("Kalan borç","Outstanding debt"),row.debt,ui("Ay sonunda","At month-end")]]}/>
    {!data.debts.length&&<p>{ui("Kredi, kredi kartı, ek hesap, vergi veya diğer borçlarını ekleyerek geri ödeme planı oluştur.","Add loans, credit cards, overdrafts, tax or other debts to plan repayment.")}</p>}
    {data.debts.map(d=>{
      const id=d.id,linked=id.startsWith('card:'),balance=row.balances[id];
      const start=linked?undefined:debtStart(d,plan);
      const startMonth=start?.slice(0,7);
      const series=plan.rules.filter(rule=>rule.kind==='payment'&&rule.target===id);
      if(startMonth&&startMonth>row.month)return <section className="fp-debt-row" key={id}><header>
        <h3>{d.title}</h3><button className="text-button" onClick={()=>select(startMonth)}>{ui("Başlangıca git ·","Go to start ·")} {day(start!)}</button>
      </header></section>;
      const past=data.history.slice(0,-1).filter(r=>!startMonth||r.month>=startMonth);
      const schedule=history===id&&past.length>12?[...past,row]:[...past.slice(-12),...data.rows].slice(0,36);
      const limit=d.limit,available=limit===null?null:limit-balance;
      return <section className="fp-debt-row" key={id}>
        <header><div><h3>{d.title}</h3><small>{debtKinds[d.kind]} · {start&&<><button className="text-button" onClick={()=>select(start.slice(0,7))}>{day(start)}</button> · </>}{linked?ui("Hesaplardan geldi","From accounts"):ui("Aylık %","Monthly %")+(d.rate/100).toLocaleString('tr-TR')}</small></div>
          <div className="fp-tools"><button className="text-button" onClick={()=>edit({type:'rule',target:id})}>{ui("Ödeme planla","Plan payment")}</button>
          {d.kind==='loan'&&<button className="text-button" onClick={()=>edit({type:'rule',target:id,early:true})}>{ui("Erken ödeme","Early payment")}</button>}
          {!linked&&<button className="text-button" onClick={()=>edit({type:'debt',debt:d})}><Pencil size={14}/> {ui("Düzenle","Edit")}</button>}</div>
        </header>
        <dl>{now&&<div><dt>{ui("Bugün","Today")}</dt><dd>{money(now.now[id])}</dd></div>}
          <div><dt>{ui("Ay başı","Opening")}</dt><dd>{money(row.opening[id])}</dd></div>
          <div><dt>{ui("Ödeme","Payment")}</dt><dd>{money(row.payments[id])}</dd></div>
          <div><dt>{ui("Ay sonu","Closing")}</dt><dd>{money(balance)}</dd></div>
          {available!==null&&<div><dt>{ui("Kullanılabilir limit","Available credit")}</dt><dd className={signed(available)}>{money(available)}</dd></div>}
        </dl>
        {limit!==null&&limit>0&&<progress max={limit} value={Math.max(0,balance)} aria-label={ui("Limit kullanımı","Limit usage")}/>}
        {series.map(r=><button className="text-button" key={r.id} onClick={()=>edit({type:'rule',rule:r})}>
          {day(r.date)} · {r.count?r.count+' × ':ui("Her ay ","Every month ")}{money(r.amount)} <Pencil size={13}/>
        </button>)}
        <details><summary>{ui("36 aylık borç dökümü","36-month debt breakdown")}</summary>
          <header><small>{monthTitle(schedule[0].month)} – {monthTitle(schedule[schedule.length-1].month)}</small>
            {past.length>12&&<button className="text-button" onClick={()=>setHistory(history===id?undefined:id)}>{history===id?ui("Ödeme planına dön","Back to payment plan"):ui("Önceki ayları göster","Show earlier months")}</button>}
          </header>
          <div className="fp-scroll"><table><thead><tr><th>{ui("Ay","Month")}</th><th>{ui("Başlangıç","Start")}</th><th>{ui("Net hareket","Net change")}</th><th>{ui("Faiz","Interest")}</th><th>{ui("Ödeme","Payment")}</th><th>{ui("Kalan","Remaining")}</th><th>{ui("Boş limit","Available credit")}</th></tr></thead>
          <tbody>{schedule.map(r=><tr key={r.month} aria-current={row===r?'date':undefined}><th><button className="text-button" onClick={()=>select(r.month)}>{monthTitle(r.month)}</button></th>
            {[r.opening[id],r.balances[id]-r.opening[id]-r.interest[id]+r.payments[id],r.interest[id],r.payments[id],r.balances[id],limit===null?null:limit-r.balances[id]]
              .map((v,i)=><td key={i}>{v===null?'—':money(v)}</td>)}</tr>)}</tbody></table></div>
        </details>
      </section>
    })}
    <p>{ui("Bağlı kartları Hesaplar sekmesinden düzenleyebilirsin. Negatif kart borcu alacak anlamına gelir.","Edit linked cards in Accounts. Negative card debt indicates credit.")}</p>
  </>
}

export function Rules({plan,data,row,edit,toggle,busy,incomeOnly}:Page&{incomeOnly:boolean;toggle:(r:Rule)=>void;busy:boolean}){
  const [query,setQuery]=useState(''),[kind,setKind]=useState(''),[all,setAll]=useState(true);
  const targets=new Map(data.debts.map(d=>[d.id,d.title]));
  const rules=plan.rules.filter(r=>(!incomeOnly||r.kind==='income')&&(all||occurs(r,row.month))&&(!kind||kind===r.kind)&&
    [r.title,r.memo,targets.get(r.target)].join(' ').toLocaleLowerCase('tr-TR').includes(query.trim().toLocaleLowerCase('tr-TR')))
    .sort((a,b)=>a.date.localeCompare(b.date));
  return <>
    <div className="fp-tools"><input type="search" aria-label={ui("Planlarda ara","Search plans")} placeholder={ui("Planlarda ara","Search plans")} value={query} onChange={e=>setQuery(e.target.value)}/>
      {!incomeOnly&&<select aria-label={ui("Hareket türü","Transaction type")} value={kind} onChange={e=>setKind(e.target.value)}><option value="">{ui("Tüm türler","All types")}</option>
        {Object.entries(ruleKinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>}
      <label><input type="checkbox" checked={!all} onChange={()=>setAll(!all)}/> {ui("Yalnızca seçili ay","Selected month only")}</label>
    </div>
    {incomeOnly&&<p>{ui("Maaş dışındaki gelirlerini buraya ekle. Net maaşını Maaş değişimleri bölümünden yönet.","Add other income here. Manage net pay under Salary changes.")}</p>}
    <p>{ui("Hesaba ayrıca kaydettiğin hareket için o ayı atla. Diğer aylardaki tekrarlar devam eder.","Skip months already recorded in your account. Other repeats continue.")}</p>
    {!rules.length&&<p>{plan.rules.length?ui("Eşleşen plan yok.","No matching plans."):ui("Kira, fatura veya düzenli gelir gibi hareketleri planlayabilirsin.","Plan rent, bills or recurring income.")}</p>}
    {rules.map(r=>{
      const active=occurs(r,row.month),skip=r.skip.includes(row.month);
      return <section className="fp-rule" key={r.id}>
        <div><strong>{r.title}</strong><small>{ruleKinds[r.kind]} · {r.target?targets.get(r.target)??ui("Hesap bulunamadı","Account missing"):ui("Banka / nakit","Bank / cash")}</small>
        <small>{day(r.date)} · {r.count===0?ui("Her ay","Every month"):r.count===1?ui("Bir kez","Once"):r.count+' ay'}{skip?ui(" · Bu ay atlandı"," · Skipped this month"):''}</small>
        {r.fx&&<small>{display(r.fx.units,r.fx.currency)} {ui("· kur","· rate")} {r.fx.rate/10000}</small>}
        {r.memo&&<p>{r.memo}</p>}</div><b>{money(r.amount)}</b>
        <div className="fp-tools">{active&&<button className="text-button" disabled={busy} onClick={()=>toggle(r)}>{skip?ui("Bu aya geri al","Restore this month"):ui("Bu ayı atla","Skip this month")}</button>}
          <button className="text-button" disabled={busy} onClick={()=>edit({type:'rule',rule:r})}><Pencil size={14}/> {ui("Düzenle","Edit")}</button></div>
      </section>
    })}
  </>
}
