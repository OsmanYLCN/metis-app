import {ui} from '../ui/language';
import {useMemo,useRef,useState,type ReactNode} from 'react';
import {ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';
import {confirmAction,notify} from '../ui/Interactions';
import {TemporalField} from '../ui/TemporalField';
import type {TaskOwner} from '../tasks/client';
import {localDay} from './client';
import {Measurements} from './Measurements';
import {Report} from './Report';
import {build,dateLabel,names,areas,shift,show,startOf,sum,useJournal,type Period,type Review,type Row,type Save} from './journal';
import './journal.css';

type Range=Period|'month'|'year'|'details';
const labels={day:ui("Günlük","Daily"),week:ui("Haftalık","Weekly"),month:ui("Aylık","Monthly"),year:ui("Yıllık","Yearly"),details:ui("Ayrıntılar","Details")};
function move(day:string,range:Range,n:number){
  if(range==='day'||range==='week')return shift(day,n*(range==='day'?1:7));
  const d=new Date(day.slice(0,7)+'-01T12:00:00Z');
  if(range==='month')d.setUTCMonth(d.getUTCMonth()+n);
  else d.setUTCFullYear(d.getUTCFullYear()+n,0);
  return d.toISOString().slice(0,10);
}
export default function JournalView({owner,mode,legacy}:{owner:TaskOwner;mode:string;legacy:ReactNode}){
  const today=localDay(),stats=mode==='stats',metrics=mode==='metrics';
  const [day,setDay]=useState(today),[range,setRange]=useState<Range>(stats?'month':'day');
  const root=useRef<HTMLElement>(null);
  const through=range==='week'?shift(startOf(day,'week'),6):day;
  const {data,error,save,busy,reload}=useJournal(owner,Number(through.slice(0,4)));
  const model=useMemo(()=>data?build(data):null,[data]);
  const options:Range[]=stats?['month','year','details']:metrics?[]:['day','week'];
  const previous=move(day,range,-1),next=move(day,range,1);
  async function proceed(){
    return !busy&&(!root.current?.querySelector('[data-workspace-dirty="true"]')||
      await confirmAction(ui("Kaydedilmemiş değişikliklerden vazgeçilsin mi?","Discard unsaved changes?"),ui("Vazgeç ve devam et","Discard and continue")));
  }
  async function choose(d:string,r=range){
    if(d<'1901-01-01'||d>today||d.length!==10||(day===d&&range===r)||!await proceed())return;
    setDay(d);setRange(r);
  }
  return <section className="tr-stats jr" ref={root}>
    <div className="tr-line tr-tools">
      {!!options.length&&<div className="tr-line tr-options">{options.map(r=>
        <button key={r} disabled={busy} aria-pressed={range===r} onClick={()=>choose(day,r)}>{labels[r]}</button>)}</div>}
      {range!=='details'&&<div className="tr-line">
        <button className="tr-icon" aria-label={ui("Önceki dönem","Previous period")} disabled={busy||previous<'1901-01-01'} onClick={()=>choose(previous)}><ChevronLeft size={17}/></button>
        <TemporalField aria-label={ui("Dönemi seç","Choose period")} type={stats?'month':'date'} value={stats?day.slice(0,7):day}
          disabled={busy} min={stats?'1901-01':'1901-01-01'} max={stats?today.slice(0,7):today}
          onChange={e=>{const d=e.target.value;if(d)void choose(stats?d+'-01':d)}}/>
        <button className="tr-icon" aria-label={ui("Sonraki dönem","Next period")} disabled={busy||next>today&&(range!=='week'||startOf(next,'week')>today)} onClick={()=>choose(next>today?today:next)}><ChevronRight size={17}/></button>
        <button className="text-button" disabled={busy} onClick={()=>choose(today)}>{ui("Bugün","Today")}</button>
        <button className="tr-icon" aria-label={ui("Yenile","Refresh")} disabled={busy} onClick={async()=>{if(await proceed())reload()}}><RefreshCw size={15}/></button>
      </div>}
    </div>
    {range==='details'?legacy:<>
      {error&&<p role="alert" className="workspace-error">{error}</p>}
      {data&&model?metrics?<Measurements {...{day,save,busy,...data,values:model.values,select:choose}}/>:
        range==='month'||range==='year'?<Report {...{day,range,today,save,busy,rows:data.rows,days:model.days}}/>:
        <Reflection key={range+startOf(day,range)} {...{day,range,today,save,busy,rows:data.rows,days:model.days,choose}}/>:
        !error&&<p role="status">{ui("Yükleniyor…","Loading…")}</p>}
      <p className="jr-foot">{ui("Ölçümler, adımlar ve değerlendirmeler bu cihazda saklanır ve yerel yedeğe eklenir.","Measurements, steps and reviews are stored on this device and included in local backups.")}</p>
    </>}
  </section>
}

const blank:Review={kind:'review',rating:0,wins:'',challenge:'',next:''};
function Reflection({day,today,range,days,rows,save,busy,choose}:{
  day:string;today:string;range:Period;days:ReturnType<typeof build>['days'];rows:Row[];save:Save;busy:boolean;choose:(d:string,r:Period)=>void
}){
  const start=startOf(day,range),id=range+':'+start,end=range==='day'?day:[today,shift(start,6)].sort()[0];
  const reviews=rows.filter((r):r is Row<Review>=>r.payload.kind==='review'&&r.id.startsWith(range+':')).reverse();
  const existing=reviews.find(r=>r.id===id)?.payload;
  const [draft,set]=useState(existing??blank),[limit,more]=useState(10);
  const dirty=(Object.keys(blank) as (keyof Review)[]).some(k=>draft[k]!== (existing??blank)[k]);
  const filled=!!(draft.rating||draft.wins.trim()||draft.challenge.trim()||draft.next.trim());
  return <>
    <div className="tr-line tr-tools"><h2>{range==='day'?ui("Günün","Day"):ui("Haftanın","Week of")} {ui("değerlendirmesi","review")}</h2>
      <small>{dateLabel(start)}{end!==start?' – '+dateLabel(end):''}</small></div>
    <div className="jr-totals">{areas.filter(a=>a!=='reviews').map(a=>
      <span key={a}><strong>{show(sum(days[a],start,end))}</strong> {names[a]}</span>)}</div>
    <form className="tr-row" data-workspace-dirty={dirty} onSubmit={async e=>{
      e.preventDefault();if(filled&&dirty&&await save(id,draft))notify(ui("Değerlendirme kaydedildi.","Review saved."));
    }}>
      <fieldset className="tr-fields" disabled={busy}>
        <div className="tr-line tr-options" role="group" aria-label={ui("Değerlendirme puanı","Review score")}>
          {range==='day'?ui("Günün","Day"):ui("Haftan","Your week")} {ui("nasıl geçti?","how did it go?")}
          {[1,2,3,4,5].map(n=><button key={n} type="button" aria-pressed={draft.rating===n}
            onClick={()=>set({...draft,rating:draft.rating===n?0:n})}>{n}</button>)}
          <small>{ui("1 zor · 5 çok iyi","1 difficult · 5 great")}</small>
        </div>
        {(['wins','challenge','next'] as const).map((key,i)=><label key={key}>
          {[ui("Neler iyi gitti?","What went well?"),ui("Seni ne zorladı?","What was difficult?"),range==='day'?ui("Yarın neye odaklanacaksın?","Tomorrow’s focus"):ui("Gelecek hafta neye odaklanacaksın?","Next week’s focus")][i]}
          <textarea maxLength={4000} rows={2} value={draft[key]} onChange={e=>set({...draft,[key]:e.target.value})}/>
        </label>)}
        <div className="tr-line"><button className="primary-button" disabled={!dirty||!filled}>{ui("Kaydet","Save")}</button>
          {existing&&<button type="button" className="text-button" onClick={async()=>{
            if(await confirmAction(ui("Bu değerlendirme silinsin mi?","Delete this review?"),ui("Sil","Delete"))&&await save(id,null))set(blank);
          }}>{ui("Sil","Delete")}</button>}
        </div>
      </fieldset>
    </form>
    <details><summary>{ui("Geçmiş değerlendirmeler ·","Past reviews ·")} {reviews.length}</summary>
      {reviews.slice(0,limit).map(r=><div className="tr-line tr-row" key={r.id}>
        <button className="text-button" disabled={busy||r.id===id} onClick={()=>choose(r.id.split(':')[1],range)}>{dateLabel(r.id.split(':')[1])}</button>
        {!!r.payload.rating&&<strong>{r.payload.rating}/5</strong>}<span>{(r.payload.next||r.payload.wins||r.payload.challenge).slice(0,100)}</span>
      </div>)}
      {reviews.length>limit&&<button className="text-button" onClick={()=>more(limit+10)}>{ui("Daha fazla göster","Show more")}</button>}
    </details>
  </>
}
