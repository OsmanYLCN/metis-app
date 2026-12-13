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
  const [empty]=useState(()=>newPlan(current));
  useEffect(()=>{
    let live=true;
    setError('');
    call<Snapshot>('finance_plan',owner,{plan:null,expected:null})
      .then(v=>{if(live&&!locked.current)setSnapshot(v)})
      .catch(()=>{if(live)setError('Finans planı okunamadı. Yeniden dene.')});
    return ()=>{live=false};
  },[owner.projectRef,owner.userId,reload]);
  useEffect(()=>{
    function refresh(){if(!locked.current&&!editing)setReload(n=>n+1)}
    window.addEventListener('metis-workspace-updated',refresh);
    return ()=>window.removeEventListener('metis-workspace-updated',refresh);
  },[editing]);
  const plan=snapshot?.plan??empty;
  const result=useMemo(()=>{
    try{return {data:forecast(plan,snapshot?.ledger??[],date)}}
    catch(err){return {message:(err as Error).message,data:forecast(newPlan(plan.start),[],date)}}
  },[snapshot,plan,date]);
  const {data,message}=result;
  const row=data.rows.find(r=>r.month===month);
  const last=data.rows[35].month;
  async function save(next:Plan){
    if(locked.current||!snapshot)throw new Error('Kayıt sürüyor.');
    forecast(next,snapshot.ledger,date);
    locked.current=true;setSaving(true);setError('');
    try{
      const updated=await call<Snapshot>('finance_plan',owner,{plan:next,expected:snapshot.digest});
      setSnapshot(updated);
      if(editing?.type==='rule'&&!editing.rule)select(next.rules[next.rules.length-1].date.slice(0,7));
      if(next.start!==plan.start&&(month<next.start||month>adjacentMonth(next.start,35)))select(next.start);
      if(editing?.type==='salary')select(editing.month);
    }finally{locked.current=false;setSaving(false)}
  }
  function toggle(rule:Rule){
    const skip=rule.skip.includes(month)?rule.skip.filter(m=>m!==month):[...rule.skip,month];
    save({...plan,rules:plan.rules.map(r=>r.id===rule.id?{...r,skip}:r)}).catch(e=>setError(e.message));
  }
  if(!snapshot)return error?<p role="alert">{error} <button className="text-button" onClick={()=>setReload(n=>n+1)}>Yenile</button></p>:<p role="status">Finans planı hazırlanıyor…</p>;
  const settings=view==='settings';
  const props={plan,row:row??data.rows[0],data,select,edit};
  return <section className="fp" aria-busy={saving}>
    <header className="fp-toolbar">
      {settings?<h2>Plan ayarları</h2>:<div className="fp-tools">
        <button aria-label="Önceki ay" className="text-button" disabled={!row||month<=plan.start} onClick={()=>select(adjacentMonth(month,-1))}><ChevronLeft size={17}/></button>
        <select aria-label="Görüntülenen ay" value={month} onChange={e=>select(e.target.value)}>
          {!row&&<option value={month}>{monthTitle(month)}</option>}
          {data.rows.map(r=><option value={r.month} key={r.month}>{monthTitle(r.month)}</option>)}
        </select>
        <button aria-label="Sonraki ay" className="text-button" disabled={!row||month>=last} onClick={()=>select(adjacentMonth(month,1))}><ChevronRight size={17}/></button>
        {month!==current&&current>=plan.start&&current<=last&&<button className="text-button" onClick={()=>select(current)}>Bu ay</button>}
      </div>}
      <div className="fp-tools">
        <button aria-label="Planı yenile" title="Yenile" className="text-button" disabled={saving} onClick={()=>{setSnapshot(undefined);setReload(n=>n+1)}}><RotateCw size={15}/></button>
        {settings||!row?<button className="secondary-button" onClick={()=>edit({type:'settings'})}>Ayarları düzenle</button>:
         view==='salaries'?<button className="primary-button" onClick={()=>edit({type:'salary',month})}><Plus size={16}/> Net maaş gir</button>:
         view==='debts'?<button className="primary-button" onClick={()=>edit({type:'debt'})}><Plus size={16}/> Borç ekle</button>:
         <button className="primary-button" onClick={()=>edit({type:'rule'})}><Plus size={16}/> Hareket planla</button>}
      </div>
    </header>
    {(error||message)&&<p role="alert">{error||message}</p>}
    {data.warnings.map(w=><p role="status" key={w}>{w}</p>)}
    {settings?<section className="fp-settings">
      <dl>
        <div><dt>Plan dönemi</dt><dd>{monthTitle(plan.start)} – {monthTitle(last)}</dd></div>
        <div><dt>Banka devri</dt><dd>{plan.opening===null?'Otomatik · ':''}{money(plan.opening??data.calculatedOpening)}</dd></div>
        <div><dt>Maaş günü</dt><dd>{plan.payday}</dd></div>
        <div><dt>Kart harcamaları</dt><dd>{plan.autoCard?'Sonraki ayın '+plan.cardDay+'. günü':'Otomatik ödeme tahmini kapalı'}</dd></div>
      </dl>
      <h3>Nasıl kullanılır?</h3>
      <p>Önce hesaplarını ekle. Devir tutarını yalnızca plan öncesi bakiyeyi kendin belirlemek istiyorsan gir.</p>
      <p>Maaşlar bölümünde net maaşı, Borçlar bölümünde başlangıç borçlarını tanımla. Hesaplarındaki kartları tekrar ekleme.</p>
      <p>İşlemler → Planlananlar bölümünde kira, fatura ve borç ödemesi gibi tekrarları oluştur. Ödeme tahmini kalan borç ve faizle sınırlıdır.</p>
      <p>Planlar bu cihazda saklanır ve yerel yedeğe eklenir. Gerçek ödeme veya banka bağlantısı oluşturulmaz.</p>
    </section>:!row?<p>Seçilen ay plan döneminin dışında. <button className="text-button" onClick={()=>select(plan.start)}>{monthTitle(plan.start)} ayına git</button></p>:
    <>
      {(view==='overview'||view==='timeline')&&<details className="fp-help">
        <summary>Kayıtlar ve planlar · tahmini tutarlar</summary>
        <p>Banka, nakit ve hesaba bağlanmamış hareketleri içerir. “Kira”, “Fatura” ve “Sabit gider” dışındaki harcamalar günlük gider sayılır. Günlük limit, aylık gelirden banka giderleri ve borç ödemeleri çıktıktan sonra kalanın bugünden itibaren kalan günlere bölünmesiyle hesaplanır.</p>
        <p>Kart alışverişi borcu artırır. Otomatik tahmin açıksa önceki ayın kart harcamaları ve o aya düşen taksitler, bu ayki kart ödemeleri düşülerek plana alınır. Banka ekstresinden farklı olabilir.</p>
        <p>Bugünkü tahmin vadesi gelmiş planları içerir. Maaş dışındaki planları ayrıca kaydedersen İşlemler → Planlananlar bölümünden o ayı atla.</p>
      </details>}
      {view==='rules'?<Rules {...props} busy={saving} toggle={toggle}/>:view==='debts'?<Debts {...props}/>:
       view==='salaries'?<Salaries {...props}/>:!message&&(view==='timeline'?
        <Timeline {...props} select={m=>{select(m);overview()}}/>:<Summary {...props}/>)}
    </>}
    {editing&&<PlanEditor edit={editing} debts={data.debts} month={month} plan={plan} save={save} close={()=>edit(undefined)}/>}
  </section>
}
