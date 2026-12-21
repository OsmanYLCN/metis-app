import {ui} from '../ui/language';
import {Reports,Assets,Scenarios,DailyLimit} from './Reports';
import {ExchangePanel} from './ExchangePanel';
import {planChanged} from './planCloud';
import {Tracks} from './Tracks';
import {FinanceAgenda} from './FinanceAgenda';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Plus,RotateCw} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {adjacentMonth} from './MonthComparison';
import {call,money,today} from './money';
import {forecast,monthTitle,newPlan,type Plan,type Rule,type Snapshot} from './forecast';
import {PlanEditor,type Edit} from './PlanEditor';
import {Debts,Rules,Salaries,Summary,Timeline} from './PlanPages';

type Props={owner:TaskOwner;view:string;month:string;select:(m:string)=>void;overview:()=>void};
export function PlanView({owner,view,month,select,overview}:Props){
  const [snapshot,setSnapshot]=useState<Snapshot>(),[error,setError]=useState('');
  const [reload,setReload]=useState(0),[editing,edit]=useState<Edit>(),[saving,setSaving]=useState(false);
  const locked=useRef(false);
  const date=today(),current=date.slice(0,7);
  const year=+month.slice(0,4);
  const [empty]=useState(()=>newPlan(current));
  useEffect(()=>{
    let live=true;
    setError('');
    call<Snapshot>('finance_plan',owner,{plan:null,expected:null})
      .then(v=>{if(live&&!locked.current)setSnapshot(v)})
      .catch(()=>{if(live)setError(ui("Finans planı okunamadı. Yeniden dene.","Could not load financial plan. Try again."))});
    return ()=>{live=false};
  },[owner.projectRef,owner.userId,reload]);
  useEffect(()=>{
    function refresh(){if(!locked.current&&!editing)setReload(n=>n+1)}
    window.addEventListener('metis-workspace-updated',refresh);
    return ()=>window.removeEventListener('metis-workspace-updated',refresh);
  },[editing]);
  const plan=snapshot?.plan??empty;
  const lastYear=Math.max(+current.slice(0,4)+10,Number(plan.start.slice(0,4))+3,year);
  const result=useMemo(()=>{
    try{return {data:forecast(plan,snapshot?.ledger??[],date,month)}}
    catch(err){return {message:(err as Error).message,data:forecast(newPlan(plan.start),[],date,month)}}
  },[snapshot,plan,date,month]);
  const {data,message}=result;
  const row=data.rows[0];
  async function save(next:Plan){
    if(locked.current||!snapshot)throw new Error(ui("Kayıt sürüyor.","Saving."));
    const destination=editing?.type==='rule'&&!editing.rule?next.rules[next.rules.length-1].date.slice(0,7):
      editing?.type==='salary'?editing.month:month;
    forecast(next,snapshot.ledger,date,destination);
    locked.current=true;setSaving(true);setError('');
    try{
      const updated=await call<Snapshot>('finance_plan',owner,{plan:next,expected:snapshot.digest});
      setSnapshot(updated);planChanged();
      if(destination!==month)select(destination);
    }finally{locked.current=false;setSaving(false)}
  }
  function toggle(rule:Rule){
    const skip=rule.skip.includes(month)?rule.skip.filter(m=>m!==month):[...rule.skip,month];
    save({...plan,rules:plan.rules.map(r=>r.id===rule.id?{...r,skip}:r)}).catch(e=>setError(e.message));
  }
  if(!snapshot)return error?<p role="alert">{error} <button className="text-button" onClick={()=>setReload(n=>n+1)}>{ui("Yenile","Refresh")}</button></p>:<p role="status">{ui("Finans planı hazırlanıyor…","Preparing financial plan…")}</p>;
  const tracking=view==='people'||view==='savings';
  const settings=view==='settings';
  const props={plan,row,data,select,edit,ledger:snapshot.ledger,save,busy:saving};
  return <section className="fp" aria-busy={saving}>
    <header className="fp-toolbar">
      {settings?<h2>{ui("Plan ayarları","Plan settings")}</h2>:<div className="fp-tools">
        <button aria-label={ui("Önceki ay","Previous month")} className="text-button" disabled={month<='1900-01'} onClick={()=>select(adjacentMonth(month,-1))}><ChevronLeft size={17}/></button>
        <select aria-label={ui("Görüntülenen ay","Month shown")} value={month} onChange={e=>select(e.target.value)}>
          {data.year.map(r=><option value={r.month} key={r.month}>{monthTitle(r.month).split(' ')[0]}</option>)}
        </select>
        <select aria-label={ui("Görüntülenen yıl","Displayed year")} value={year} onChange={e=>select(e.target.value+month.slice(4))}>
          {Array.from({length:lastYear-1899},(_,i)=><option key={i} value={lastYear-i}>{lastYear-i}</option>)}
        </select>
        <button aria-label={ui("Sonraki ay","Next month")} className="text-button" disabled={month>=lastYear+'-12'} onClick={()=>select(adjacentMonth(month,1))}><ChevronRight size={17}/></button>
        {month!==current&&<button className="text-button" onClick={()=>select(current)}>{ui("Bu ay","This month")}</button>}
      </div>}
      <div className="fp-tools">
        <button aria-label={ui("Planı yenile","Refresh plan")} title={ui("Yenile","Refresh")} className="text-button" disabled={saving} onClick={()=>{setSnapshot(undefined);setReload(n=>n+1)}}><RotateCw size={15}/></button>
        {tracking||['reports','invest','scenario','exchange'].includes(view)?null:view==='sources'?<button className="primary-button" onClick={()=>edit({type:'rule',income:true})}>{ui("Gelir ekle","Add income")}</button>:settings?<button className="secondary-button" onClick={()=>edit({type:'settings'})}>{ui("Ayarları düzenle","Edit settings")}</button>:
         view==='salaries'?<button className="primary-button" onClick={()=>edit({type:'salary',month})}><Plus size={16}/> {ui("Net maaş gir","Enter net salary")}</button>:
         view==='debts'?<button className="primary-button" onClick={()=>edit({type:'debt'})}><Plus size={16}/> {ui("Borç ekle","Add debt")}</button>:
         <button className="primary-button" onClick={()=>edit({type:'rule'})}><Plus size={16}/> {ui("Hareket planla","Plan transaction")}</button>}
      </div>
    </header>
    {(error||message)&&<p role="alert">{error||message}</p>}
    {data.warnings.map(w=><p role="status" key={w}>{w}</p>)}
    {settings?<section className="fp-settings">
      <dl>
        <div><dt>{ui("Devir ayı","Carryover month")}</dt><dd>{monthTitle(plan.start)}</dd></div>
        <div><dt>{ui("Banka devri","Bank carryover")}</dt><dd>{plan.opening===null?ui("Otomatik · ","Automatic · "):''}{money(plan.opening??data.calculatedOpening)}</dd></div>
        <div><dt>{ui("Maaş günü","Payday")}</dt><dd>{plan.payday}</dd></div>
        <div><dt>{ui("Kart harcamaları","Card spending")}</dt><dd>{plan.autoCard?ui("Hesap kartlarında kesim tarihine göre, diğerlerinde sonraki ayın ","Based on closing dates for linked cards. Other cards use next month’s day ")+plan.cardDay+ui('. günü',''):ui("Otomatik ödeme tahmini kapalı","Automatic payment forecast off")}</dd></div>
      </dl>
      <h3>{ui("Nasıl kullanılır?","How it works")}</h3>
      <p>{ui("Önce hesaplarını ekle. Devir ayından önceki kayıtlara da ulaşabilirsin. Devir tutarı girersen o ayın banka açılışında önceki bakiyenin yerini alır.","Add accounts first. Earlier records are available. Entering a carryover replaces the opening bank balance that month.")}</p>
      <p>{ui("Maaşlar bölümünde net maaşı, Borçlar bölümünde başlangıç borçlarını tanımla. Hesaplarındaki kartları tekrar ekleme.","Enter net pay in Salaries and opening debts in Debts. Avoid duplicating cards already in Accounts.")}</p>
      <p>{ui("İşlemler → Planlananlar bölümünde kira, fatura ve borç ödemesi gibi tekrarları oluştur. Ödeme tahmini kalan borç ve faizle sınırlıdır.","Schedule rent, bills and repayments under Transactions → Planned. Estimated repayments are capped at outstanding debt plus interest.")}</p>
      <p>{ui("Planlar yerel yedeğe eklenir. İstersen Gizlilik ve plan eşitleme bölümünden bulutu açabilirsin. Gerçek ödeme veya banka bağlantısı oluşturulmaz.","Plans are backed up locally. Enable cloud sync in Privacy and plan sync. No payments or bank connections are made.")}</p>
    </section>:
    <>
      {(view==='overview'||view==='timeline')&&<details className="fp-help">
        <summary>{month<current?ui("Geçmiş ay · kayıtlar ve planlar","Past month · records and plans"):month>current?ui("Gelecek ay · tahmin","Future month · forecast"):ui("Bu ay · kayıtlar ve planlar","This month · records and plans")}</summary>
        <p>{ui("Geçmişteki planlar da hesaba katılır. Sadece gerçekleşen işlemler için Yalnızca kayıtlar sekmesini aç.","Includes historical plans. Open Records only for actual transactions.")}</p>
        <p>{ui("Banka, nakit ve hesaba bağlanmamış hareketleri içerir. “Kira”, “Fatura” ve “Sabit gider” dışındaki harcamalar günlük gider sayılır. Günlük limit, aylık gelirden banka giderleri ve borç ödemeleri çıktıktan sonra kalanın bugünden itibaren kalan günlere bölünmesiyle hesaplanır.","Includes bank, cash and unassigned entries. Spending outside Rent, Bills and Fixed expense (Kira, Fatura and Sabit gider) counts as daily spending. The daily limit divides monthly income after bank expenses and repayments by remaining days, including today.")}</p>
        <p>{ui("Kart alışverişi borcu artırır. Otomatik tahmin açıksa hesaba bağlı kartlarda kesim ve ödeme günleri, diğer kartlarda sonraki ayın ödeme günü kullanılır. Banka ekstresinden farklı olabilir.","Card purchases increase debt. Automatic forecasts use closing and due dates for linked cards and next month’s payment day for others. Your statement may differ.")}</p>
        <p>{ui("Bugünkü tahmin vadesi gelmiş planları içerir. Maaş dışındaki planları ayrıca kaydedersen İşlemler → Planlananlar bölümünden o ayı atla.","Today’s estimate includes plans already due. If you record other planned transactions separately, skip that month in Transactions → Planned.")}</p>
      </details>}
      {view==='overview'&&<DailyLimit {...props}/>}
      {view==='reports'&&!message?<Reports {...props}/>:view==='scenario'&&!message?<Scenarios {...props}/>:
       view==='invest'?<Assets {...props}/>:view==='exchange'?<ExchangePanel owner={owner} ledger={snapshot.ledger} month={month} refresh={()=>setReload(n=>n+1)}/>:
       tracking?<Tracks key={view} plan={plan} savings={view==='savings'} month={month} busy={saving} save={save}/>:
       view==='agenda'?!message&&<FinanceAgenda ledger={snapshot.ledger} plan={plan} row={row} edit={edit}/>:
       view==='rules'||view==='sources'?<Rules {...props} incomeOnly={view==='sources'} toggle={toggle}/>:view==='debts'?<Debts {...props}/>:
       view==='salaries'?<Salaries {...props}/>:!message&&(view==='timeline'?
        <Timeline {...props} select={m=>{select(m);overview()}}/>:<Summary {...props}/>)}
    </>}
    {editing&&<PlanEditor edit={editing} debts={data.debts} month={month} plan={plan} save={save} close={()=>edit(undefined)}/>}
  </section>
}
