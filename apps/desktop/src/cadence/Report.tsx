import {dateLocale,ui} from '../ui/language';
import {ArrowDown,ArrowUp,SlidersHorizontal} from 'lucide-react';
import {areas,build,dateLabel,names,reportDates,show,sum,type Area,type Row,type Save} from './journal';

type Props={day:string;today:string;range:'month'|'year';rows:Row[];days:ReturnType<typeof build>['days'];save:Save;busy:boolean};
export function Report({day,today,range,rows,days,save,busy}:Props){
  const layout=rows.find(r=>r.id==='layout')?.payload;
  const active=layout?.kind==='layout'?layout.sections:areas;
  const {last,from,to,before,until,spans}=reportDates(day,range,today);
  const annual=range==='year';
  const update=(sections:Area[])=>save('layout',{kind:'layout',sections});
  function move(i:number,by:number){
    const ordered=[...active];
    ordered.splice(i+by,0,...ordered.splice(i,1));
    void update(ordered);
  }
  return <>
    <div className="tr-line tr-tools">
      <h2>{annual?ui("Yıllık","Yearly"):ui("Aylık","Monthly")} {ui("rapor ·","report ·")} {annual?from.slice(0,4):new Date(from+'T12:00:00Z').toLocaleDateString(dateLocale,{month:'long',year:'numeric'})}</h2>
      <details className="jr-custom">
        <summary><SlidersHorizontal size={14}/> {ui("Raporu düzenle","Edit report")}</summary>
        {[...active,...areas.filter(a=>!active.includes(a))].map((a,i)=>{
          const on=active.includes(a);
          return <div key={a} className="tr-line">
            <label><input type="checkbox" checked={on} disabled={busy||(on&&active.length===1)} onChange={()=>update(on?active.filter(k=>k!==a):[...active,a])}/> {names[a]}</label>
            {on&&<>
              <button aria-label={names[a]+ui(" yukarı"," up")} className="tr-icon" disabled={!i||busy} onClick={()=>move(i,-1)}><ArrowUp size={14}/></button>
              <button aria-label={names[a]+ui(" aşağı"," down")} className="tr-icon" disabled={i===active.length-1||busy} onClick={()=>move(i,1)}><ArrowDown size={14}/></button>
            </>}
          </div>
        })}
        <button className="text-button" disabled={busy} onClick={()=>update(areas)}>{ui("Varsayılana dön","Restore defaults")}</button>
      </details>
    </div>
    <div className="tr-line tr-summary"><strong>{dateLabel(from)} – {dateLabel(to)}</strong>
      <span>{ui("Karşılaştırılan dönem ·","Comparison period ·")} {dateLabel(before)} – {dateLabel(until)}</span></div>
    {active.map(a=>{
      const total=sum(days[a],from,to),past=sum(days[a],before,until);
      const points=spans.map(s=>sum(days[a],s.start,s.end));
      const peak=Math.max(1,...points);
      return <article className="tr-row" key={a}>
        <div className="tr-line tr-tools"><h2>{names[a]}</h2>
          <div className="tr-line"><strong>{show(total)}</strong><small>{ui("Önceki","Previous")} {show(past)} {ui("· Fark","· Difference")} {total>past?'+':''}{show(total-past)}</small></div>
        </div>
        <div className="jr-scroll"><div className="jr-bars" style={{gridTemplateColumns:'repeat('+(annual?12:Number(last.slice(8)))+',minmax(16px,1fr))'}}>
          {spans.map(({start},i)=>{
            const label=annual?new Date(start+'T12:00:00Z').toLocaleDateString(dateLocale,{month:'short'}):start.slice(8);
            const title=(annual?label:dateLabel(start))+' · '+show(points[i]);
            return <div key={start} title={title} role="img" aria-label={title}>
              <i style={{height:points[i]?Math.max(2,points[i]/peak*66):0}}/>
              <small>{annual||!i||(i+1)%5===0?label:''}</small>
            </div>
          })}
        </div></div>
        <details><summary>{annual?ui("Ay","Month"):ui("Gün","Day")} {ui("bazında değerler","values")}</summary>
          <div className="jr-totals">{spans.map(({start},i)=><span key={start}>{annual?start.slice(0,7):dateLabel(start)} · <strong>{show(points[i])}</strong></span>)}</div>
        </details>
      </article>
    })}
    <small>{ui("Takvim kayıtları başlangıç gününde bir kez sayılır. Değerlendirmeler günlük kayıtları ve pazartesiye yazılan haftalık kayıtları içerir. Silinen kayıtlar toplamlardan çıkar.","Calendar items count once on their start date. Reviews include daily entries and weekly entries on Monday. Deleted entries are excluded.")}</small>
  </>
}
