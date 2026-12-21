import {ui} from '../ui/language';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction} from '../ui/Interactions';
import {amountText,cents,today} from './money';
import {checkTrack,currencies,display,names,progress,type Currency,type Track} from './tracking';
import type {Plan} from './forecast';

type Draft={item?:Track;movement?:boolean};
type Props={plan:Plan;month:string;savings:boolean;save:(p:Plan)=>Promise<void>;busy:boolean};
const format=(date:string)=>date.split('-').reverse().join('.');
export function Tracks({plan,month,savings,save,busy}:Props){
  const [draft,edit]=useState<Draft>(),[query,search]=useState(''),[showDone,includeDone]=useState(false);
  const [error,fail]=useState('');
  const tracks=plan.tracks??[];
  const cutoff=month+'-31';
  const list=tracks.filter(t=>(t.kind==='saving')===savings&&t.start<=cutoff&&
    (showDone||progress(t,cutoff)<t.amount)&&
    (t.person+' '+t.title).toLocaleLowerCase('tr').includes(query.trim().toLocaleLowerCase('tr')))
    .sort((a,b)=>a.due.localeCompare(b.due));
  async function update(item:Track,remove=false){
    const next=tracks.filter(t=>t.id!==item.id);
    if(!remove){checkTrack(item);next.push(item)}
    await save({...plan,tracks:next});
    edit(undefined);fail('');
  }
  async function discard(t:Track,i?:number){
    if(!await confirmAction(i===undefined?ui("Takip ve tüm hareketleri silinsin mi?","Delete tracker and all transactions?"):ui("Hareket silinsin mi?","Delete transaction?"),ui("Sil","Delete")))return;
    try{if(i===undefined)await update(t,true);
      else await update({...t,entries:t.entries.filter((_,index)=>index!==i)});
    }catch(e){fail((e as Error).message)}
  }
  return <>
    <header><h2>{savings?ui("Birikim hedefleri","Savings goals"):ui("Kişisel borç ve alacak","Personal debts and receivables")}</h2>
      <button className="primary-button" disabled={busy} onClick={()=>edit({})}>{savings?ui("Hedef ekle","Add goal"):ui("Borç veya alacak ekle","Add debt or receivable")}</button></header>
    <p>{ui("Seçili ay sonuna kadar olan hareketler gösterilir. Bu takip hesap bakiyeni değiştirmez.","Shows transactions through the selected month. This tracker leaves account balances unchanged.")}</p>
    <div className="fp-tools"><input type="search" value={query} onChange={e=>search(e.target.value)} aria-label={ui("Takipte ara","Search trackers")} placeholder={savings?ui("Hedef ara","Search goals"):ui("Kişi veya başlık ara","Search name or title")}/>
      <label><input type="checkbox" checked={showDone} onChange={()=>includeDone(!showDone)}/> {ui("Tamamlananları göster","Show completed")}</label></div>
    {error&&<p role="alert">{error}</p>}
    {!list.length&&<p>{ui("Bu görünümde kayıt yok.","No items in this view.")}</p>}
    {list.map(t=>{
      const done=progress(t,cutoff),left=t.amount-done;
      const money=(n:number)=>display(n,t.currency);
      return <section key={t.id}>
        <header><h3>{t.person&&t.person+' · '}{t.title}</h3><div className="fp-tools">
          <button className="text-button" disabled={busy} onClick={()=>edit({item:t})}>{ui("Düzenle","Edit")}</button>
          <button className="secondary-button" disabled={busy} onClick={()=>edit({item:t,movement:true})}>{savings?ui("Ekle / çek","Deposit / withdraw"):t.kind==='owe'?ui("Ödeme gir","Record payment"):ui("Tahsilat gir","Record collection")}</button>
        </div></header>
        <small>{names[t.kind]} · {format(t.start)} – {format(t.due)} {left===0?ui(" · Tamamlandı"," · Completed"):t.due<today()&&t.due<=cutoff?ui(" · Tarihi geçti"," · Overdue"):''}</small>
        <progress className="fp-progress" value={done} max={t.amount} aria-label={t.title}/>
        <header><span>{money(done)} / {money(t.amount)}</span><strong>{ui("Kalan","Remaining")} {money(left)}</strong></header>
        <details><summary>{ui("Hareket geçmişi","Transaction history")}</summary>
          {t.entries.map((e,i)=>e.date<=cutoff&&<div key={i} className="fp-event"><small>{format(e.date)}</small><span>{money(e.amount)}</span>
            <button className="text-button" disabled={busy} onClick={()=>discard(t,i)}>{ui("Sil","Delete")}</button></div>)}
          <button className="text-button fp-debt" disabled={busy} onClick={()=>discard(t)}>{ui("Takibi sil","Delete tracker")}</button>
        </details>
      </section>
    })}
    {draft&&<TrackForm {...draft} savings={savings} month={month} submit={update} close={()=>edit(undefined)} busy={busy}/>}
  </>
}

function TrackForm({item,movement,savings,month,submit,close,busy}:Draft&Pick<Props,'month'|'busy'|'savings'>&{submit:(t:Track)=>Promise<void>;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>el.close()},[]);
  const [error,fail]=useState('');
  const date=today().startsWith(month)?today():month+'-01';
  async function send(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const get=(k:string)=>String(form.get(k)??'').trim();
    try{
      if(movement&&item){
        const entry={date:get('date'),amount:cents(get('amount'))*(get('direction')==='withdraw'?-1:1)};
        await submit({...item,entries:[...item.entries,entry].sort((a,b)=>a.date.localeCompare(b.date))});
      }else await submit({id:item?.id??crypto.randomUUID().replaceAll('-',''),title:get('title'),person:get('person'),
        kind:item?.kind??(savings?'saving':get('kind') as Track['kind']),start:get('start'),due:get('due'),
        currency:item?.currency??get('currency') as Currency,amount:cents(get('amount')),entries:item?.entries??[]});
    }catch(e){fail((e as Error).message)}
  }
  return <dialog ref={dialog} className="fp-editor" aria-labelledby="track-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <h2 id="track-title">{movement?item?.title:savings?ui("Birikim hedefi","Savings goal"):ui("Kişisel borç ve alacak","Personal debts and receivables")}</h2>
    <form onSubmit={send} data-workspace-dirty="true"><fieldset disabled={busy}>
      {movement?<><label>{ui("Tarih","Date")}<TemporalField type="date" name="date" required min={item?.start} max="9996-12-31" defaultValue={date}/></label>
        {savings&&<label>{ui("İşlem","Action")}<select name="direction"><option>{ui("Ekle","Add")}</option><option value="withdraw">{ui("Çek","Withdraw")}</option></select></label>}</>:<>
        {!savings&&<><label>{ui("Tür","Type")}<select name="kind" disabled={!!item} defaultValue={item?.kind}><option value="owe">{ui("Borcum","I owe")}</option><option value="claim">{ui("Alacağım","Owed to me")}</option></select></label>
          <label>{ui("Kişi","Contact")}<input name="person" required maxLength={150} defaultValue={item?.person}/></label></>}
        <label className="fp-wide">{ui("Başlık","Title")}<input name="title" required maxLength={150} defaultValue={item?.title}/></label>
        <label>{ui("Başlangıç","Start")}<TemporalField name="start" type="date" min="1900-01-01" max={month+'-'+new Date(+month.slice(0,4),+month.slice(5),0).getDate()} required defaultValue={item?.start??date}/></label>
        <label>{savings?ui("Hedef tarihi","Target date"):ui("Vade","Due date")}<TemporalField name="due" type="date" min="1900-01-01" max="9996-12-31" required defaultValue={item?.due}/></label>
        <label>{ui("Para birimi","Currency")}<select name="currency" disabled={!!item} defaultValue={item?.currency}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
      </>}
      <label>{movement?ui("Tutar · ","Amount · ")+item?.currency:ui("Toplam tutar","Total amount")}<input name="amount" inputMode="decimal" required defaultValue={!movement&&item?amountText(item.amount):''}/></label>
    </fieldset>
    {error&&<p role="alert">{error}</p>}
    <footer><button type="button" className="text-button" disabled={busy} onClick={close}>{ui("Vazgeç","Cancel")}</button><button disabled={busy} className="primary-button">{ui("Kaydet","Save")}</button></footer>
    </form>
  </dialog>
}
