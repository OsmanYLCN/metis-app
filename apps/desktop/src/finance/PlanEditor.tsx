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
  const title=salary?'Net maaş · '+monthTitle(salary):edit.type==='settings'?ui("Plan ayarları","Plan settings"):
    edit.type==='debt'?debt?'Borcu düzenle':ui("Borç ekle","Add debt"):rule?'Planı düzenle':early?ui("Erken ödeme","Early payment"):ui("Hareket planla","Plan transaction");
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
      if(n<0)throw new Error('Sıfır veya daha büyük bir tutar gir.');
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
          if(!await confirmAction('Banka devri ve otomatik kart ödeme tahmininin başlangıcı değişecek. Borçların tarihleri korunacak. Devam edilsin mi?',ui("Değişikliği kaydet","Save change")))return;
          next.debts=plan.debts.map(d=>({...d,startDate:debtStart(d,plan)}));
        }
      }else if(salary){
        next.salaries={...plan.salaries};
        if(value('salary'))next.salaries[salary]=positive('salary');
        else delete next.salaries[salary];
      }else{
        const title=value('title');
        if(!title)throw new Error('Bir ad yaz.');
        if(edit.type==='debt'){
          const rate=positive('rate');
          if(rate>10000)throw new Error('Aylık oran en fazla %100 olabilir.');
          const kind=value('debtKind') as Debt['kind'];
          if(debt&&kind!=='card'&&plan.rules.some(r=>r.target===debt.id&&r.kind!=='payment'))
            throw new Error('Önce bu karta bağlı harcamaları başka bir hesaba taşı.');
          const id=debt?.id??newId();
          if(debt&&startDate!==debtStart(debt,plan)&&plan.rules.some(r=>r.target===id&&r.date<startDate))
            throw new Error('Başlangıçtan önce bir hareket var. Önce bağlı hareketin tarihini değiştir.');
          if(!debt&&kind==='loan'&&installments){
            next.rules=[...plan.rules,{id:newId(),title:(title.slice(0,140)+' taksiti'),kind:'payment',date:value('firstDue'),
              target:id,count:num('terms'),amount:cents(value('payment')),memo:'',skip:[]}];
          }
          next.debts=replace(plan.debts,{id,kind,title,rate,startDate,opening:positive('opening'),
            limit:value('limit')?positive('limit'):null});
        }else{
          const linked=plan.debts.find(d=>d.id===value('target'));
          if(linked&&value('date')<debtStart(linked,plan))
            throw new Error('İlk tarih borcun başlangıcından önce olamaz.');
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
    if(!await confirmAction('Bu plan ve tüm aylardaki etkisi silinsin mi? Hesap hareketleri korunur.','Planı sil'))return;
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
        <label>Banka devri (₺)<input name="opening" inputMode="decimal" placeholder="Hesaplardan hesapla" defaultValue={amount(plan.opening)}/></label>
        <small>Boş bırakırsan önceki ayın kapanışı kullanılır. Dönem içinde açılan hesapların bakiyesi ayrıca eklenir.</small>
        <label>{ui("Maaş günü","Payday")}<input name="payday" required type="number" min="1" max="31" defaultValue={plan.payday}/></label>
        <label>Kart ödeme günü<input name="cardDay" required type="number" min="1" max="31" defaultValue={plan.cardDay}/></label>
        <label className="fp-check"><input type="checkbox" name="autoCard" defaultChecked={plan.autoCard}/> Kart harcamalarını sonraki ayın ödeme planına ekle</label>
        <small>Yalnızca tahmin oluşturur. Hesaptan para çekilmez. Kısa aylarda son gün kullanılır.</small>
      </>:salary?<><label className="fp-wide">Yeni net maaş (₺)<input autoFocus inputMode="decimal" name="salary" defaultValue={amount(plan.salaries[salary])}/></label>
        <small>Sonraki değişikliğe kadar geçerli. Boş bırakırsan önceki maaş devam eder. Durdurmak için 0 yaz.</small>
      </>:edit.type==='debt'?<>
        <label>Borç adı<input name="title" required autoFocus maxLength={150} defaultValue={debt?.title}/></label>
        <label>Borç türü<select name="debtKind" value={debtKind} onChange={e=>setDebtKind(e.target.value as Debt['kind'])}>{Object.entries(debtKinds).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
        <label className="fp-wide">Borç başlangıç tarihi<TemporalField type="date" required min="1900-01-01" max="9996-12-31" value={startDate} onChange={e=>setStartDate(e.target.value)}/></label>
        <label>Başlangıç borcu (₺)<input name="opening" required inputMode="decimal" defaultValue={amount(debt?.opening)}/></label>
        <label>Aylık faiz (%)<input name="rate" required inputMode="decimal" defaultValue={amount(debt?.rate??0)}/></label>
        <label className="fp-wide">Limit (₺) · isteğe bağlı<input name="limit" inputMode="decimal" defaultValue={amount(debt?.limit)}/></label>
        <small>Seçtiğin tarihteki borcu gir. Aylık faiz ay başı bakiyesine uygulanır. Hesaplarındaki kartları tekrar ekleme.</small>
        {!debt&&debtKind==='loan'&&<>
          <label className="fp-check"><input type="checkbox" checked={installments} onChange={e=>setInstallments(e.target.checked)}/> Taksit planı ekle</label>
          {installments&&<>
            <label className="fp-wide">{ui("İlk taksit tarihi","First installment")}<TemporalField key={startDate} name="firstDue" required type="date" min={startDate} max="9996-12-31" defaultValue={firstDue}/></label>
            <label>Taksit tutarı (₺)<input name="payment" inputMode="decimal" required/></label>
            <label>{ui("Taksit sayısı","Number of installments")}<input name="terms" type="number" min="1" max="600" required defaultValue="12"/></label>
            <small>Geçmiş taksitler de plana dahil edilir. Ödenmemiş taksitler için İşlemler → Planlananlar bölümünden ilgili ayı atlayabilirsin.</small>
          </>}
        </>}
        {assigned&&<small>Silmek için önce bağlı hareket planlarını kaldır.</small>}
      </>:<>
        {canSplit&&<label className="fp-check"><input type="checkbox" checked={split} onChange={e=>setSplit(e.target.checked)}/> {monthTitle(month)} ve sonrasını değiştir</label>}
        <label>Hareket adı<input name="title" autoFocus required maxLength={150} defaultValue={rule?.title??(target?debts.find(d=>d.id===target)?.title+(early?' erken ödeme':ui(" ödemesi"," payment")):'')}/></label>
        <label>{ui("Tür","Type")}<select value={kind} onChange={e=>{
          setKind(e.target.value as Rule['kind']);
          if(!rule&&['utility','subscription'].includes(e.target.value))setRepeat('always');
        }}>{Object.entries(ruleKinds).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
        <label>{split?'Yeni ilk tarih':'İlk tarih'}<TemporalField key={String(split)} required name="date" type="date" min="1900-01-01" max="9996-12-31" defaultValue={split&&rule?dateOf(month,+rule.date.slice(8)):rule?.date??(earliest>defaultDate?earliest:defaultDate)}/></label>
        <label>Tutar ({currency==='TRY'?'₺':currency})<input name="amount" inputMode="decimal" required defaultValue={amount(rule?.fx?.units??rule?.amount)}/></label>
        <label>{ui("Para birimi","Currency")}<select value={currency} onChange={e=>setCurrency(e.target.value as Currency)}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
        {currency!=='TRY'&&<><label>1 {currency} kaç TL?<input key={currency} required inputMode="decimal" name="rate" defaultValue={rule?.fx?.currency===currency?rule.fx.rate/10000:''}/></label>
        <small>Bu kur tüm tekrarlarda sabit kalır. Canlı kur alınmaz.</small></>}
        {early&&<small>Ek ödeme kalan borcu azaltır. Sonraki taksitler kalan tutarla sınırlanır. Banka masrafları dahil değildir.</small>}
        {kind!=='income'&&<label className="fp-wide">{kind==='payment'?'Ödenecek borç':'Ödeme kaynağı'}
          <select key={kind} name="target" required={kind==='payment'} defaultValue={target??''}>
            <option value="">{kind==='payment'?choices.length?'Borç seç':'Önce Borçlar sekmesinden borç ekle':ui("Banka / nakit","Bank / cash")}</option>
            {choices.map(d=><option value={d.id} key={d.id}>{d.title} · {debtKinds[d.kind]}</option>)}
          </select></label>}
        {split?<small>Önceki aylar korunur. Yeni gün ve tutar kalan tekrarlara uygulanır.</small>:<><label>{ui("Tekrar","Repeat")}<select value={repeat} onChange={e=>setRepeat(e.target.value)}><option value="once">{ui("Bir kez","Once")}</option><option value="times">Belirli süre</option><option value="always">{ui("Her ay","Every month")}</option></select></label>
        {repeat==='times'&&<label>Kaç ay?<input name="count" required type="number" min="2" max="600" defaultValue={rule&&rule.count>1?rule.count:2}/></label>}</>}
        <label className="fp-wide">{ui("Not","Note")}<input name="memo" maxLength={500} defaultValue={rule?.memo}/></label>
        <small>Yalnızca tahmine eklenir. İşlemi kaydedince Planlananlar sekmesinden o ayı atlayabilirsin.</small>
      </>}
      </fieldset>
      {error&&<p role="alert">{error}</p>}
      <footer>{(rule||debt)&&<button type="button" className="text-button" disabled={busy||assigned} onClick={remove}>{ui("Sil","Delete")}</button>}
        <button type="button" className="text-button" disabled={busy} onClick={close}>{ui("Vazgeç","Cancel")}</button>
        <button className="primary-button" disabled={busy}>{busy?'Kaydediliyor…':ui("Kaydet","Save")}</button></footer>
    </form>
  </dialog>
}
