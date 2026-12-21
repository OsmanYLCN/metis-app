import {ui} from '../ui/language';
import {useState,type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction} from '../ui/Interactions';
import {monthTitle,type Plan,type Month,type LedgerRow,type Projection} from './forecast';
import {adjacentMonth} from './MonthComparison';
import {cents,money,today} from './money';
import {progress,display} from './tracking';
import {actual,holdings,simulate,dailyUsage} from './insights';

type Props={plan:Plan;row:Month;ledger:LedgerRow[];save:(next:Plan)=>Promise<void>;busy:boolean;data:Projection};
export function Reports({row,ledger,plan}:Props){
  const [annual,set]=useState(false),[printing,print]=useState(false);
  const period=annual?row.month.slice(0,4):row.month;
  const prior=annual?String(+period-1):adjacentMonth(period,-1);
  const a=actual(ledger,period),b=actual(ledger,prior);
  const max=Math.max(1,a.income,b.income,a.expense,b.expense);
  const title=(s:string)=>annual?s:monthTitle(s);
  const assets=holdings(plan.assets??[],row.month);
  const report=<article className="fp-report">
    <h2>{title(period)} · {title(prior)} {ui("karşılaştırması","comparison")}</h2>
    <p>{ui("Kayıtlı hareketler · Taksitli alışverişler satın alma gününde tek seferde sayılır. Transferler hariçtir.","Recorded transactions · Installment purchases count once on purchase day. Transfers excluded.")}</p>
    {([[ui("Gelir","Income"),a.income,b.income],[ui("Gider","Expense"),a.expense,b.expense],['Net',a.net,b.net]] as const).map(([label,x,y])=>
      <section key={label}><h3>{label} {ui("· fark","· difference")} {money(x-y)}</h3>
        {[x,y].map((n,i)=><div className="fp-bars" key={i}><span>{title(i?prior:period)}</span>
          <div><i style={{width:Math.abs(n)/max*100+'%',background:i?'var(--muted)':label==='Gider'||n<0?'var(--part1)':'var(--part3)'}}/></div><b>{money(n)}</b></div>)}</section>)}
    <h3>{ui("Harcama dağılımı","Spending breakdown")}</h3>
    {!a.categories.length&&<p>{ui("Bu dönemde kayıtlı harcama yok.","No spending recorded this period.")}</p>}
    {a.categories.map(([category,n])=><div key={category} className="fp-bars"><span>{category}</span>
      <div><i style={{width:n/a.expense*100+'%'}}/></div><b>{money(n)} · %{Math.round(n/a.expense*100)}</b></div>)}
    <h3>{monthTitle(row.month)} {ui("· Tahmini net varlık","· Estimated net worth")}</h3>
    <p>{ui("Banka ve nakit","Bank and cash")} {money(row.bank)} {ui("· Yatırım","· Investments")} {money(assets.value)} {ui("· Kart alacağı","· Card credit")} {money(row.credit)} {ui("· Borç","· Debt")} {money(row.debt)}</p>
    <strong>{money(row.net+assets.value)}</strong>
    <p>{ui("Planları içerir. Kişisel takipler hariçtir. Hesaba dahil yatırımı tekrar ekleme.","Includes plans and excludes personal trackers. Avoid double-counting investments held in accounts.")}</p>
  </article>;
  return <><header><div className="fp-tabs">{[ui("Aylık","Monthly"),ui("Yıllık","Yearly")].map((name,i)=><button key={name} aria-current={annual===!!i?'page':undefined} onClick={()=>set(!!i)}>{name}</button>)}</div>
    <button className="secondary-button" onClick={()=>print(true)}>{ui("PDF raporu","PDF report")}</button></header>{report}
    {printing&&createPortal(<div className="fp-print" role="dialog" aria-label={ui("Rapor önizleme","Report preview")}><header className="fp-tools">
      <button className="primary-button" onClick={()=>window.print()}>{ui("Yazdır / PDF kaydet","Print / Save PDF")}</button>
      <button className="secondary-button" onClick={()=>print(false)}>{ui("Kapat","Close")}</button></header>{report}</div>,document.body)}</>
}
export function Assets({row,plan,save,busy}:Props){
  const [error,fail]=useState('');
  const items=plan.assets??[],totals=holdings(items,row.month);
  async function add(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const form=e.currentTarget,d=new FormData(form);
    const text=(key:string)=>String(d.get(key)).trim();
    try{
      const title=text('title'),date=text('date'),cost=cents(text('cost'),true),value=cents(text('value'),true);
      if(!title||cost<0||value<0)throw Error(ui("Yatırım adı ve tutarları kontrol et.","Check investment name and amounts."));
      if(items.some(a=>a.date===date&&a.title.toLocaleLowerCase('tr')===title.toLocaleLowerCase('tr')))throw Error(ui("Bu tarih için kayıt var. Önce geçmişten kaldır.","Entry exists for this date. Remove it from history first."));
      await save({...plan,assets:[...items,{id:crypto.randomUUID().replaceAll('-',''),title,date,cost,value}]});
      form.reset();fail('');
    }catch(e){fail((e as Error).message)}
  }
  return <section><h2>{ui("Portföy ·","Portfolio ·")} {money(totals.value)}</h2>
    <p>{ui("Maliyet","Cost")} {money(totals.cost)} {ui("· Değer farkı","· Change in value")} {money(totals.value-totals.cost)}</p>
    <p>{ui("Her yatırım için toplam maliyet ve güncel değeri gir. Aynı adla yeni değer eklediğinde eski aylar korunur. Tamamen sattığında ikisini de sıfır gir.","Enter total cost and current value per investment. Add values under the same name to preserve earlier months. Enter zero for both after selling in full.")}</p>
    <form onSubmit={add} className="fp-tools">
      <label>{ui("Yatırım","Investment")} <input list="fp-assets" name="title" maxLength={150} required/></label>
      <datalist id="fp-assets">{totals.assets.map(a=><option key={a.id}>{a.title}</option>)}</datalist>
      <label>{ui("Tarih","Date")} <TemporalField key={row.month} type="date" name="date" min="1900-01-01" max="9996-12-31" required defaultValue={today().startsWith(row.month)?today():row.month+'-01'}/></label>
      <label>{ui("Maliyet (₺)","Cost (₺)")} <input name="cost" required inputMode="decimal"/></label>
      <label>{ui("Değer (₺)","Value (₺)")} <input name="value" required inputMode="decimal"/></label>
      <button className="primary-button" disabled={busy}>{ui("Değer ekle","Add value")}</button>
    </form>{error&&<p role="alert">{error}</p>}
    {totals.assets.map(a=><div className="fp-event" key={a.id}><strong>{a.title}</strong><span>{a.date}</span><b>{money(a.value)}</b></div>)}
    <details><summary>{ui("Değer geçmişi","Value history")}</summary>{[...items].sort((a,b)=>b.date.localeCompare(a.date)).map(a=>
      <div key={a.id} className="fp-event"><span>{a.date} · {a.title}</span><span>{money(a.cost)} → {money(a.value)}</span>
        <button className="text-button" disabled={busy} onClick={async()=>{
          if(await confirmAction(ui("Bu değer kaydı silinsin mi?","Delete this valuation?"),ui("Sil","Delete")))save({...plan,assets:items.filter(x=>x!==a)}).catch(e=>fail(e.message));
        }}>{ui("Sil","Delete")}</button></div>)}</details>
  </section>
}
export function Scenarios({data,plan,row}:Props){
  const [delta,setDelta]=useState(''),[once,setOnce]=useState('');
  let rows:ReturnType<typeof simulate>=[];
  try{rows=simulate(data.rows,cents(delta||'0',true),once?cents(once,true):0)}catch{/* incomplete input */}
  return <section><h2>{ui("Ya böyle olursa?","What if?")}</h2><p>{ui("Seçili aydan başlayan deneme. Plan ve hesap kayıtların değişmez.","Simulate from the selected month without changing plans or accounts.")}</p>
    <div className="fp-tools"><label>{ui("Aylık net değişim (₺)","Monthly net change (₺)")} <input inputMode="decimal" value={delta} onChange={e=>setDelta(e.target.value)} placeholder={ui("Artış veya eksi tutar","Increase or negative amount")}/></label>
    <label>{ui("Tek seferlik gider (₺)","One-time expense (₺)")} <input inputMode="decimal" value={once} onChange={e=>setOnce(e.target.value)}/></label></div>
    {!rows.length&&<p role="alert">{ui("Tutarları kontrol et.","Check amounts.")}</p>}
    {rows.filter((_,i)=>[0,5,11,23,35].includes(i)).map(r=><div className="fp-event" key={r.month}><strong>{monthTitle(r.month)}</strong><span>{ui("Mevcut","Current")} {money(r.base)}</span><b>{ui("Deneme","Scenario")} {money(r.changed)}</b></div>)}
    <h3>{ui("Mevcut plana göre borç bitişi","Estimated payoff under current plan")}</h3>
    {!row.debt&&<p>{ui("Ay sonunda açık borç yok.","No debt at month-end.")}</p>}
    {data.debts.filter(d=>row.balances[d.id]>0).map(d=>{
      const end=data.rows.find(r=>r.balances[d.id]<=0);
      return <p key={d.id}>{d.title} · {end?monthTitle(end.month):ui("36 ay içinde kapanmıyor","Beyond 36 months")}</p>
    })}
    <h3>{ui("Birikim hedefleri","Savings goals")}</h3>
    <p>{ui("Seçili ay dahil hedef tarihine kadar her ay ayırman gereken tutar.","Monthly amount needed through the target date, including this month.")}</p>
    {plan.tracks?.filter(t=>t.kind==='saving'&&t.start<=row.month+'-31').map(t=>{
      const left=t.amount-progress(t,row.month+'-31');
      const months=(+t.due.slice(0,4)-+row.month.slice(0,4))*12+Number(t.due.slice(5,7))-Number(row.month.slice(5))+1;
      return <p key={t.id}>{t.title} · {!left?ui("Tamamlandı","Completed"):months>0?display(Math.ceil(left/months),t.currency)+' / ay':ui("Hedef tarihi geçti","Target date passed")}</p>
    })}
  </section>
}
export function DailyLimit({plan,ledger,row,save,busy}:Props){
  const date=today().startsWith(row.month)?today():row.month+'-01';
  const {limit,spent,warning}=dailyUsage(plan,ledger,date);
  const [error,fail]=useState('');
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const raw=String(new FormData(e.currentTarget).get('amount')).trim(),limits={...plan.limits};
    try{
      if(raw)limits[row.month]=cents(raw);else delete limits[row.month];
      await save({...plan,limits});fail('');
    }catch(e){fail((e as Error).message)}
  }
  return <section><details open={warning}><summary>{ui("Günlük harcama sınırı ·","Daily spending limit ·")} {limit?money(limit):ui("Belirle","Set")}</summary>
    <p>{date} {ui("· Kayıtlı harcama","· Recorded spending")} {money(spent)}{ui(". Bu ayın her günü için geçerlidir. Kaldırmak için boş kaydet.",". Applies every day this month. Save blank to remove.")}</p>
    <form className="fp-tools" onSubmit={submit}><label>{ui("Günlük sınır (₺)","Daily limit (₺)")} <input key={row.month+limit} inputMode="decimal" name="amount" defaultValue={limit?limit/100:''}/></label>
      <button className="secondary-button" disabled={busy}>{ui("Kaydet","Save")}</button></form>
    {error&&<p role="alert">{error}</p>}</details>
    {warning&&<strong className="fp-debt" role="status">{spent>=limit?ui("Günlük sınıra ulaştın.","Daily limit reached."):ui("Günlük sınırın %80’ine ulaştın.","80% of daily limit reached.")}</strong>}
  </section>
}
