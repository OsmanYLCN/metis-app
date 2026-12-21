import {ui} from '../ui/language';
import {currencies,converted,type Currency} from './tracking';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction} from '../ui/Interactions';
import {adjacentMonth} from './MonthComparison';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {X} from 'lucide-react';
import {amountText,cents,today} from './money';
import {occurs,dateOf,changeSeries,debtKinds,debtStart,monthTitle,ruleKinds,type Debt,type Plan,type Rule} from './forecast';

export type Edit={type:'debt';debt?:Debt}|{type:'rule';rule?:Rule;target?:string;early?:boolean;income?:boolean}|{type:'salary';month:string}|{type:'settings'};
type Props={plan:Plan;month:string;debts:Debt[];edit:Edit;close:()=>void;save:(next:Plan)=>Promise<void>};
const newId=()=>crypto.randomUUID().replaceAll('-','');
const amount=(n?:number|null)=>n==null?'':amountText(n).replace('.',',');
const replace=<T extends {id:string}>(list:T[],item:T)=>[...list.filter(v=>v.id!==item.id),item];

export function PlanEditor({plan,month,debts,edit,close,save}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const debt=edit.type==='debt'?edit.debt:undefined;
  const [installments,setInstallments]=useState(false);
  const [startDate,setStartDate]=useState(debt?debtStart(debt,plan):month+'-01');
  const [debtKind,setDebtKind]=useState(debt?.kind??'loan');
  const dueMonth=adjacentMonth(startDate.slice(0,7)||month,1);
  const lastDay=new Date(Number(dueMonth.slice(0,4)),Number(dueMonth.slice(5)),0).getDate();
  const firstDue=dueMonth+'-'+String(Math.min(+startDate.slice(8)||1,lastDay)).padStart(2,'0');
  const rule=edit.type==='rule'?edit.rule:undefined;
  const canSplit=!!rule&&rule.date.slice(0,7)<month&&occurs(rule,month);
  const [split,setSplit]=useState(canSplit);
  const [currency,setCurrency]=useState<Currency>(rule?.fx?.currency??'TRY');
  const early=edit.type==='rule'&&edit.early;
  const target=edit.type==='rule'?rule?.target??edit.target:'';
  const [kind,setKind]=useState<Rule['kind']>(rule?.kind??(target?'payment':edit.type==='rule'&&edit.income?'income':'fixed'));
  const [repeat,setRepeat]=useState(!rule||rule.count===1?'once':rule.count?'times':'always');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[dirty,setDirty]=useState(false);
  useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>el.close()},[]);
  const salary=edit.type==='salary'?edit.month:'';
  const title=salary?ui("Net maaş · ","Net salary · ")+monthTitle(salary):edit.type==='settings'?ui("Plan ayarları","Plan settings"):
    edit.type==='debt'?debt?ui("Borcu düzenle","Edit debt"):ui("Borç ekle","Add debt"):rule?ui("Planı düzenle","Edit plan"):early?ui("Erken ödeme","Early payment"):ui("Hareket planla","Plan transaction");
  const assigned=debt&&plan.rules.some(r=>r.target===debt.id);
  const defaultDate=month===today().slice(0,7)?today():month+'-01';
  const earliest=debts.find(d=>d.id===target)?.startDate??'';
  const choices=debts.filter(d=>kind==='payment'||d.kind==='card');
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(busy)return;
    const data=new FormData(e.currentTarget);
    const value=(key:string)=>String(data.get(key)??'').trim();
    const num=(key:string)=>+value(key);
    const positive=(key:string)=>{
      const n=cents(value(key),true);
      if(n<0)throw new Error(ui("Sıfır veya daha büyük bir tutar gir.","Enter a nonnegative amount."));
      return n;
    };
    const next={...plan};
    setError('');
    try{
      if(edit.type==='settings'){
        next.start=value('start');next.payday=num('payday');next.cardDay=num('cardDay');
        next.opening=value('opening')?cents(value('opening'),true):null;
        next.autoCard=data.has('autoCard');
        if(next.start!==plan.start){
          if(!await confirmAction(ui("Banka devri ve otomatik kart ödeme tahmininin başlangıcı değişecek. Borçların tarihleri korunacak. Devam edilsin mi?","Bank carryover and automatic card payment forecasts will start on a different date. Debt dates stay unchanged. Continue?"),ui("Değişikliği kaydet","Save change")))return;
          next.debts=plan.debts.map(d=>({...d,startDate:debtStart(d,plan)}));
        }
      }else if(salary){
        next.salaries={...plan.salaries};
        if(value('salary'))next.salaries[salary]=positive('salary');
        else delete next.salaries[salary];
      }else{
        const title=value('title');
        if(!title)throw new Error(ui("Bir ad yaz.","Enter a name."));
        if(edit.type==='debt'){
          const rate=positive('rate');
          if(rate>10000)throw new Error(ui("Aylık oran en fazla %100 olabilir.","Monthly rate cannot exceed 100%."));
          const kind=value('debtKind') as Debt['kind'];
          if(debt&&kind!=='card'&&plan.rules.some(r=>r.target===debt.id&&r.kind!=='payment'))
            throw new Error(ui("Önce bu karta bağlı harcamaları başka bir hesaba taşı.","Move linked expenses to another account first."));
          const id=debt?.id??newId();
          if(debt&&startDate!==debtStart(debt,plan)&&plan.rules.some(r=>r.target===id&&r.date<startDate))
            throw new Error(ui("Başlangıçtan önce bir hareket var. Önce bağlı hareketin tarihini değiştir.","A linked transaction predates the start. Change its date first."));
          if(!debt&&kind==='loan'&&installments){
            next.rules=[...plan.rules,{id:newId(),title:(title.slice(0,140)+' taksiti'),kind:'payment',date:value('firstDue'),
              target:id,count:num('terms'),amount:cents(value('payment')),memo:'',skip:[]}];
          }
          next.debts=replace(plan.debts,{id,kind,title,rate,startDate,opening:positive('opening'),
            limit:value('limit')?positive('limit'):null});
        }else{
          const linked=plan.debts.find(d=>d.id===value('target'));
          if(linked&&value('date')<debtStart(linked,plan))
            throw new Error(ui("İlk tarih borcun başlangıcından önce olamaz.","First date cannot precede the debt."));
          const updated:Rule={id:rule?.id??newId(),kind,title,date:value('date'),...converted(cents(value('amount')),currency,value('rate')),
            memo:value('memo'),count:repeat==='always'?0:repeat==='once'?1:num('count'),
            target:value('target'),skip:rule?.skip??[]};
          next.rules=split&&rule?[...plan.rules.filter(r=>r.id!==rule.id),...changeSeries(rule,updated,month,newId())]:replace(plan.rules,updated);
        }
      }
      setBusy(true);await save(next);close();
    }catch(err){setBusy(false);setError((err as Error).message)}
  }
  async function remove(){
    if(!await confirmAction(ui("Bu plan ve tüm aylardaki etkisi silinsin mi? Hesap hareketleri korunur.","Delete this plan across all months? Account transactions will remain."),ui("Planı sil","Delete plan")))return;
    setBusy(true);
    try{await save({...plan,debts:plan.debts.filter(d=>d.id!==debt?.id),rules:plan.rules.filter(r=>r.id!==rule?.id)});close()}
    catch(err){setBusy(false);setError((err as Error).message)}
  }
  return <dialog ref={dialog} aria-labelledby="fp-title" className="fp-editor"
    onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <header><h2 id="fp-title">{title}</h2><button className="text-button" aria-label={ui("Kapat","Close")} disabled={busy} onClick={close}><X size={18}/></button></header>
    <form onSubmit={submit} data-workspace-dirty={dirty} onChange={()=>setDirty(true)}>
      <fieldset disabled={busy}>
      {edit.type==='settings'?<>
        <label>{ui("Devir ayı","Carryover month")}<TemporalField name="start" required type="month" min="1900-01" max="9996-12" defaultValue={plan.start}/></label>
        <label>{ui("Banka devri (₺)","Bank carryover (₺)")}<input name="opening" inputMode="decimal" placeholder={ui("Hesaplardan hesapla","Calculate from accounts")} defaultValue={amount(plan.opening)}/></label>
        <small>{ui("Boş bırakırsan önceki ayın kapanışı kullanılır. Dönem içinde açılan hesapların bakiyesi ayrıca eklenir.","Leave blank for the previous closing balance. Accounts opened during this period are added separately.")}</small>
        <label>{ui("Maaş günü","Payday")}<input name="payday" required type="number" min="1" max="31" defaultValue={plan.payday}/></label>
        <label>{ui("Kart ödeme günü","Card payment day")}<input name="cardDay" required type="number" min="1" max="31" defaultValue={plan.cardDay}/></label>
        <label className="fp-check"><input type="checkbox" name="autoCard" defaultChecked={plan.autoCard}/> {ui("Kart harcamalarını sonraki ayın ödeme planına ekle","Add card spending to next month’s payment plan")}</label>
        <small>{ui("Yalnızca tahmin oluşturur. Hesaptan para çekilmez. Kısa aylarda son gün kullanılır.","Forecast only. No funds withdrawn. Short months use the last day.")}</small>
      </>:salary?<><label className="fp-wide">{ui("Yeni net maaş (₺)","New net salary (₺)")}<input autoFocus inputMode="decimal" name="salary" defaultValue={amount(plan.salaries[salary])}/></label>
        <small>{ui("Sonraki değişikliğe kadar geçerli. Boş bırakırsan önceki maaş devam eder. Durdurmak için 0 yaz.","Applies until changed. Leave blank to continue the previous salary. Enter 0 to stop.")}</small>
      </>:edit.type==='debt'?<>
        <label>{ui("Borç adı","Debt name")}<input name="title" required autoFocus maxLength={150} defaultValue={debt?.title}/></label>
        <label>{ui("Borç türü","Debt type")}<select name="debtKind" value={debtKind} onChange={e=>setDebtKind(e.target.value as Debt['kind'])}>{Object.entries(debtKinds).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
        <label className="fp-wide">{ui("Borç başlangıç tarihi","Debt start date")}<TemporalField type="date" required min="1900-01-01" max="9996-12-31" value={startDate} onChange={e=>setStartDate(e.target.value)}/></label>
        <label>{ui("Başlangıç borcu (₺)","Initial debt (₺)")}<input name="opening" required inputMode="decimal" defaultValue={amount(debt?.opening)}/></label>
        <label>{ui("Aylık faiz (%)","Monthly interest (%)")}<input name="rate" required inputMode="decimal" defaultValue={amount(debt?.rate??0)}/></label>
        <label className="fp-wide">{ui("Limit (₺) · isteğe bağlı","Limit (₺) · optional")}<input name="limit" inputMode="decimal" defaultValue={amount(debt?.limit)}/></label>
        <small>{ui("Seçtiğin tarihteki borcu gir. Aylık faiz ay başı bakiyesine uygulanır. Hesaplarındaki kartları tekrar ekleme.","Enter debt on the chosen date. Monthly interest applies to the opening balance. Avoid duplicating existing cards.")}</small>
        {!debt&&debtKind==='loan'&&<>
          <label className="fp-check"><input type="checkbox" checked={installments} onChange={e=>setInstallments(e.target.checked)}/> {ui("Taksit planı ekle","Add installment plan")}</label>
          {installments&&<>
            <label className="fp-wide">{ui("İlk taksit tarihi","First installment")}<TemporalField key={startDate} name="firstDue" required type="date" min={startDate} max="9996-12-31" defaultValue={firstDue}/></label>
            <label>{ui("Taksit tutarı (₺)","Installment amount (₺)")}<input name="payment" inputMode="decimal" required/></label>
            <label>{ui("Taksit sayısı","Number of installments")}<input name="terms" type="number" min="1" max="600" required defaultValue="12"/></label>
            <small>{ui("Geçmiş taksitler de plana dahil edilir. Ödenmemiş taksitler için İşlemler → Planlananlar bölümünden ilgili ayı atlayabilirsin.","Includes past installments. For missed payments, skip the month under Transactions → Planned.")}</small>
          </>}
        </>}
        {assigned&&<small>{ui("Silmek için önce bağlı hareket planlarını kaldır.","Remove linked transaction plans before deleting.")}</small>}
      </>:<>
        {canSplit&&<label className="fp-check"><input type="checkbox" checked={split} onChange={e=>setSplit(e.target.checked)}/> {monthTitle(month)} {ui("ve sonrasını değiştir","and later")}</label>}
        <label>{ui("Hareket adı","Transaction name")}<input name="title" autoFocus required maxLength={150} defaultValue={rule?.title??(target?debts.find(d=>d.id===target)?.title+(early?ui(" erken ödeme"," early repayment"):ui(" ödemesi"," payment")):'')}/></label>
        <label>{ui("Tür","Type")}<select value={kind} onChange={e=>{
          setKind(e.target.value as Rule['kind']);
          if(!rule&&['utility','subscription'].includes(e.target.value))setRepeat('always');
        }}>{Object.entries(ruleKinds).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
        <label>{split?ui("Yeni ilk tarih","New first date"):ui("İlk tarih","First date")}<TemporalField key={String(split)} required name="date" type="date" min="1900-01-01" max="9996-12-31" defaultValue={split&&rule?dateOf(month,+rule.date.slice(8)):rule?.date??(earliest>defaultDate?earliest:defaultDate)}/></label>
        <label>{ui("Tutar (","Amount (")}{currency==='TRY'?'₺':currency})<input name="amount" inputMode="decimal" required defaultValue={amount(rule?.fx?.units??rule?.amount)}/></label>
        <label>{ui("Para birimi","Currency")}<select value={currency} onChange={e=>setCurrency(e.target.value as Currency)}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
        {currency!=='TRY'&&<><label>1 {currency} {ui("kaç TL?","in TRY?")}<input key={currency} required inputMode="decimal" name="rate" defaultValue={rule?.fx?.currency===currency?rule.fx.rate/10000:''}/></label>
        <small>{ui("Bu kur tüm tekrarlarda sabit kalır. Canlı kur alınmaz.","Fixed rate for all repeats. Live rates are unavailable.")}</small></>}
        {early&&<small>{ui("Ek ödeme kalan borcu azaltır. Sonraki taksitler kalan tutarla sınırlanır. Banka masrafları dahil değildir.","Extra payments reduce debt. Later installments are capped at the balance. Bank fees excluded.")}</small>}
        {kind!=='income'&&<label className="fp-wide">{kind==='payment'?ui("Ödenecek borç","Debt to pay"):ui("Ödeme kaynağı","Payment source")}
          <select key={kind} name="target" required={kind==='payment'} defaultValue={target??''}>
            <option value="">{kind==='payment'?choices.length?ui("Borç seç","Choose debt"):ui("Önce Borçlar sekmesinden borç ekle","Add a debt under Debts first"):ui("Banka / nakit","Bank / cash")}</option>
            {choices.map(d=><option value={d.id} key={d.id}>{d.title} · {debtKinds[d.kind]}</option>)}
          </select></label>}
        {split?<small>{ui("Önceki aylar korunur. Yeni gün ve tutar kalan tekrarlara uygulanır.","Earlier months stay unchanged. New day and amount apply to remaining repeats.")}</small>:<><label>{ui("Tekrar","Repeat")}<select value={repeat} onChange={e=>setRepeat(e.target.value)}><option value="once">{ui("Bir kez","Once")}</option><option value="times">{ui("Belirli süre","Fixed period")}</option><option value="always">{ui("Her ay","Every month")}</option></select></label>
        {repeat==='times'&&<label>{ui("Kaç ay?","Months")}<input name="count" required type="number" min="2" max="600" defaultValue={rule&&rule.count>1?rule.count:2}/></label>}</>}
        <label className="fp-wide">{ui("Not","Note")}<input name="memo" maxLength={500} defaultValue={rule?.memo}/></label>
        <small>{ui("Yalnızca tahmine eklenir. İşlemi kaydedince Planlananlar sekmesinden o ayı atlayabilirsin.","Forecast only. After recording the transaction, skip that month under Planned.")}</small>
      </>}
      </fieldset>
      {error&&<p role="alert">{error}</p>}
      <footer>{(rule||debt)&&<button type="button" className="text-button" disabled={busy||assigned} onClick={remove}>{ui("Sil","Delete")}</button>}
        <button type="button" className="text-button" disabled={busy} onClick={close}>{ui("Vazgeç","Cancel")}</button>
        <button className="primary-button" disabled={busy}>{busy?'Kaydediliyor…':ui("Kaydet","Save")}</button></footer>
    </form>
  </dialog>
}
