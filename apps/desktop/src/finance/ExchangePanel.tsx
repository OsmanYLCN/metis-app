import {ui} from '../ui/language';
import {useState} from 'react';
import {columns,csv,entries,fields,parseCsv,readSheet,workbook} from './exchange';
import {call,money} from './money';
import type {LedgerRow} from './forecast';
import type {TaskOwner} from '../tasks/client';

export function ExchangePanel({owner,ledger,month,refresh}:{owner:TaskOwner;ledger:LedgerRow[];month:string;refresh:()=>void}){
  const [busy,lock]=useState(false),[message,tell]=useState(''),[preview,set]=useState<ReturnType<typeof entries>>();
  const [all,include]=useState(false);
  const records=ledger.flatMap(({payload:p})=>'book' in p&&!p.book.voided?[p]:[]);
  const selected=records.filter(p=>all||p.entryDate.startsWith(month)).sort((a,b)=>a.entryDate.localeCompare(b.entryDate));
  function download(excel:boolean,empty=false){
    const rows=[columns,...(empty?[]:selected.map(fields))];
    const blob=excel?new Blob([new Uint8Array(workbook(rows))],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}):
      new Blob([csv(rows)],{type:'text/csv;charset=utf-8'});
    const link=document.createElement('a');link.href=URL.createObjectURL(blob);
    link.download='Metis-'+(empty?'sablon':all?'tum-kayitlar':month)+(excel?'.xlsx':'.csv');
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  async function open(file:File){
    set(undefined);lock(true);tell('');
    try{
      if(file.size>2000000)throw Error(ui("Dosya en fazla 2 MB olabilir.","File limit is 2 MB."));
      const rows=file.name.toLowerCase().endsWith('.csv')?parseCsv(await file.text()):readSheet(new Uint8Array(await file.arrayBuffer()));
      set(entries(rows,records));
    }catch(e){tell(ui("Dosya okunamadı. ","Could not read file. ")+((e as Error).message||ui("Örnek şablonu kullan.","Use the sample template.")))}finally{lock(false)}
  }
  async function apply(){
    if(!preview||busy)return;
    lock(true);let count=0;
    try{
      const fresh=await call<{ledger:LedgerRow[]}>('finance_plan',owner,{plan:null,expected:null});
      const seen=new Set(fresh.ledger.flatMap(({payload:p})=>'book' in p&&!p.book.voided?[JSON.stringify(fields(p))]:[]));
      for(const payload of preview.items){
        if(seen.has(JSON.stringify(fields(payload))))continue;
        await call('money_save',owner,{kind:'finance',id:crypto.randomUUID().replaceAll('-',''),digest:'',payload});
        count++;
      }
      tell(count+' hareket kaydedildi.');
    }catch{tell(count+ui(" hareket kaydedildi. Kalanları almak için dosyayı tekrar seç."," transactions saved. Select the file again to import the rest."))}
    finally{set(undefined);lock(false);refresh();window.dispatchEvent(new Event('metis:finance-changed'))}
  }
  return <section data-workspace-dirty={!!preview?.items.length}>
    <h2>{ui("Gelir ve gider kayıtları","Income and expense records")}</h2><p>{ui("TL hesap hareketleri · Transferler, taksit planları, iptal edilenler ve hesap ayrıntıları dahil edilmez.","TRY transactions excluding transfers, installment plans, cancelled records and account details.")}</p>
    <div className="fp-tools"><label><input type="checkbox" checked={all} onChange={e=>include(e.target.checked)}/> {ui("Tüm aylar","All months")}</label>
      <span>{selected.length} {ui("kayıt","items")}</span>
      <button className="secondary-button" onClick={()=>download(true)}>{ui("Excel indir","Download Excel")}</button>
      <button className="secondary-button" onClick={()=>download(false)}>{ui("CSV indir","Download CSV")}</button></div>
    <h3>{ui("İçe aktar","Import")}</h3><p>{ui("Tarih (YYYY-AA-GG), Tür (Gelir veya Gider), Başlık, Kategori, Tutar. En fazla 500 satır. Yeni hareketler hesaba bağlanmadan eklenir.","Date (YYYY-MM-DD), Type (Income or Expense), Title, Category, Amount. Up to 500 rows. Imported entries have no linked account.")}</p>
    <div className="fp-tools"><button className="text-button" onClick={()=>download(true,true)}>{ui("Excel şablonu","Excel template")}</button>
      <input type="file" aria-label={ui("Excel veya CSV seç","Select Excel or CSV")} accept=".xlsx,.csv" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void open(f)}}/></div>
    <p role="status">{busy?ui("İşleniyor…","Processing…"):message}</p>
    {preview&&<><p>{preview.items.length} {ui("yeni kayıt ·","new records ·")} {preview.duplicates} {ui("aynı satır atlandı","duplicate rows skipped")}</p>
      <button className="primary-button" disabled={busy||!preview.items.length} onClick={apply}>{ui("Onayla ve ekle","Confirm and add")}</button>
      <button className="text-button" disabled={busy} onClick={()=>set(undefined)}>{ui("Vazgeç","Cancel")}</button>
      {preview.items.map((p,i)=><div className="fp-event" key={i}><span>{p.entryDate}</span><span>{p.title} · {p.category}</span><b>{p.direction==='income'?'+':'−'}{money(p.amountCents)}</b></div>)}</>}
  </section>
}
