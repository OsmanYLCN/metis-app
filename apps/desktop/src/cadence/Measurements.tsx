import {ui} from '../ui/language';
import {useState,type FormEvent} from 'react';
import {Plus,Flame} from 'lucide-react';
import {confirmAction,notify} from '../ui/Interactions';
import {TrackingDialog,Meter} from './TrackingUI';
import {dateLabel,goalAt,shift,seriesFor,show,startOf,uuid,type Activity,type Metric,type Row,type Save} from './journal';
import {openRecord} from '../work/client';

type Props={day:string;rows:Row[];activity:Activity;values:Map<string,Record<string,number>>;save:Save;busy:boolean;select:(d:string)=>void};
const empty:Metric={kind:'metric',unit:'',title:'',archived:false,period:'day',source:'',values:{},targets:{}};
function number(raw:string){
  const v=raw.trim().replace(',','.');
  return /^-?\d+(\.\d{1,3})?$/.test(v)&&Math.abs(Number(v))<=1e9?Number(v):NaN;
}
export function Measurements({day,rows,activity,values,save,busy,select}:Props){
  const [editing,edit]=useState<Row<Metric>>(),[archive,toggle]=useState(false);
  const metrics=rows.filter((r):r is Row<Metric>=>r.payload.kind==='metric'&&r.payload.archived===archive);
  return <>
    <div className="tr-line tr-tools">
      <div className="tr-line tr-options"><button aria-pressed={!archive} onClick={()=>toggle(false)}>{ui("Ölçümler","Measurements")}</button>
        <button aria-pressed={archive} onClick={()=>toggle(true)}>{ui("Arşiv","Archive")}</button></div>
      <button className="primary-button" disabled={busy} onClick={()=>edit({id:uuid(),digest:'',payload:empty})}><Plus size={16}/>{ui("Ölçüm ekle","Add measurement")}</button>
    </div>
    {!metrics.length&&<p>{archive?ui("Arşiv boş.","Archive is empty."):ui("Günlük su miktarı veya haftalık yürüyüş mesafesi gibi bir hedef ekle. Mevcut alışkanlık ve rutinlerini de kullanabilirsin.","Set a goal like daily water intake or weekly walking distance. You can use existing habits and routines.")}</p>}
    {metrics.map(r=><Measure key={r.id+day+r.digest} row={r} day={day} save={save} busy={busy} select={select}
      values={r.payload.source?values.get(r.payload.source)??{}:r.payload.values}
      source={activity.practices.find(p=>p[0]===r.payload.source)} edit={()=>edit(r)}/>)}
    {editing&&<Editor day={day} row={editing} activity={activity} save={save} busy={busy} close={()=>edit(undefined)}/>}
  </>
}
function Editor({row,day,activity,save,busy,close}:Pick<Props,'day'|'activity'|'save'|'busy'>&{row:Row<Metric>;close:()=>void}){
  const [draft,set]=useState(row.payload),[error,fail]=useState('');
  const creating=!row.digest;
  const period=startOf(day,draft.period);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const target=number(String(new FormData(e.currentTarget).get('target')));
    if(!draft.title.trim()||!draft.unit.trim()||!(target>0)){fail(ui("Ad, birim ve sıfırdan büyük bir hedef gir. En fazla üç ondalık basamak kullan.","Enter a name, unit and positive target with up to three decimal places."));return}
    const targets={...draft.targets};
    if(goalAt(draft,day)!==target)targets[period]=target;
    if(await save(row.id,{...draft,title:draft.title.trim(),unit:draft.unit.trim(),targets})){notify(ui("Ölçüm kaydedildi.","Measurement saved."));close()}
  }
  return <TrackingDialog title={creating?ui("Yeni ölçüm","New measurement"):ui("Ölçümü düzenle","Edit measurement")} close={close} disabled={busy}>
    <form onSubmit={submit} data-workspace-dirty="true">
      <fieldset className="tr-fields" disabled={busy}>
        <label>{ui("Veri kaynağı","Data source")}<select disabled={!creating} value={draft.source} onChange={e=>{
          const source=e.target.value,practice=activity.practices.find(p=>p[0]===source);
          set({...draft,source,title:practice?.[1].slice(0,100)??'',unit:practice?.[2]==='routine'?'kez':practice?.[3].slice(0,30)??'',period:source?'week':'day'});
        }}><option value="">{ui("Kendim gireceğim","Manual entry")}</option>{activity.practices.map(([id,title,mode])=><option key={id} value={id}>{mode==='habit'?ui("Alışkanlık","Habit"):ui("Rutin","Routine")} · {title}</option>)}</select></label>
        <label>{ui("Ölçüm adı","Measurement name")}<input required data-title maxLength={100} value={draft.title} onChange={e=>set({...draft,title:e.target.value})}/></label>
        <div className="tr-two">
          <label>{ui("Hedef dönemi","Target period")}<select disabled={!creating} value={draft.period} onChange={e=>set({...draft,period:e.target.value as Metric['period']})}><option value="day">{ui("Günlük","Daily")}</option><option value="week">{ui("Haftalık","Weekly")}</option></select></label>
          <label>{ui("Birim","Unit")}<input required disabled={!!draft.source||!creating} placeholder={ui("km, litre, sayfa…","km, liters, pages…")} maxLength={30} value={draft.unit} onChange={e=>set({...draft,unit:e.target.value})}/></label>
        </div>
        <label>{ui("Hedef miktar","Target amount")}<input name="target" inputMode="decimal" required defaultValue={goalAt(draft,day)||''}/></label>
        <small>{dateLabel(period)} {ui("tarihinden sonraki hedef değişikliğine kadar geçerli.","until the next target change.")} {draft.period==='week'?ui("Pazartesi başlayan haftanın toplamı kullanılır.","Uses the total for the week starting Monday."):''}</small>
        {error&&<p role="alert">{error}</p>}
        <div className="tr-line">
          <button className="primary-button">{ui("Kaydet","Save")}</button>
          {!creating&&<button className="text-button" type="button" onClick={async()=>{if(await save(row.id,{...row.payload,archived:!row.payload.archived}))close()}}>{draft.archived?ui("Arşivden çıkar","Unarchive"):ui("Arşivle","Archive")}</button>}
          {draft.archived&&<button type="button" className="text-button" onClick={async()=>{if(await confirmAction(ui("Bu ölçüm ve elle girilen değerleri silinsin mi? Bağlı alışkanlık korunur.","Delete this measurement and manual entries? The linked habit will remain."),ui("Sil","Delete"))&&await save(row.id,null))close()}}>{ui("Sil","Delete")}</button>}
        </div>
      </fieldset>
    </form>
  </TrackingDialog>
}
function Measure({row,values,day,save,busy,select,edit,source}:Pick<Props,'day'|'save'|'busy'|'select'>&{row:Row<Metric>;values:Metric['values'];edit:()=>void;source?:Activity['practices'][number]}){
  const m=row.payload,weekly=m.period==='week',unit=weekly?'hafta':ui("gün","days");
  const {current,streak,best,history}=seriesFor(m,values,day);
  const [input,set]=useState(String(values[day]??'')),[error,fail]=useState('');
  const today=String(values[day]??'');
  async function record(e:FormEvent){
    e.preventDefault();
    const next={...values};
    if(!input.trim())delete next[day];
    else if(Number.isFinite(number(input)))next[day]=number(input);
    else{fail(ui("En fazla üç ondalık basamak kullan.","Use up to three decimal places."));return}
    if(await save(row.id,{...m,values:next}))notify(ui("Günlük değer kaydedildi.","Daily value saved."));
  }
  return <article className="tr-row">
    <div className="tr-line tr-tools"><h2>{m.title}</h2><button className="text-button" disabled={busy} onClick={edit}>{ui("Düzenle","Edit")}</button></div>
    <div className="tr-line tr-summary">
      <div className="tr-line"><strong>{show(current.value)} / {current.target?show(current.target):'—'} {m.unit}</strong>
        <Meter value={Math.max(0,current.value)} total={current.target}/><small>{weekly?ui("Hafta başından seçili güne","From Monday through selected day"):ui("Seçili gün","Selected day")}</small></div>
      <div className="tr-line"><Flame size={15}/>{streak} {unit} {ui("seri · Son 52 haftada en iyi","streak · Best in 52 weeks")} {best} {unit}</div>
    </div>
    {!m.archived&&(m.source?source?<button className="text-button" onClick={()=>openRecord({kind:'practice',id:m.source})}>{ui("Kaynağı aç ·","Open source ·")} {source[1]}</button>:<p>{ui("Bağlı kayıt bulunamadı.","No linked items.")}</p>:
      <form className="tr-line" onSubmit={record} data-workspace-dirty={input!==today}>
        <label>{ui("Günlük değer","Daily value")} <input inputMode="decimal" aria-label={m.title+ui(" günlük değer"," daily value")} value={input} onChange={e=>set(e.target.value)}/> {m.unit}</label>
        <button disabled={busy||today===input} className="secondary-button">{!input&&today?ui("Değeri kaldır","Remove value"):ui("Kaydet","Save")}</button>
        {error&&<small role="alert">{error}</small>}
      </form>)}
    <details><summary>{ui("Isı haritası · son","Heat map · last")} {history.length} {unit}</summary>
      <div className="jr-scroll"><div className={'jr-heat'+(weekly?' weekly':'')}>
        {[...history].reverse().map(h=>{
          const text=dateLabel(h.date)+' · '+(h.recorded?show(h.value)+' '+m.unit:ui("Kayıt yok","No records"))+(h.target?' / '+show(h.target):'');
          return <button key={h.date} title={text} aria-label={text} data-level={!h.target?'off':h.done?'done':h.recorded?'some':'empty'} style={h.target&&h.recorded?{opacity:Math.min(1,0.35+0.65*Math.max(0,h.value/h.target))}:undefined} onClick={()=>select(weekly&&h.date!==current.date?shift(h.date,6):weekly?day:h.date)}/>;
        })}
      </div></div>
      <small>{ui("Soldan sağa · Gri günlerde kayıt yok. Renk yoğunlaştıkça hedefe yaklaşırsın. Tarihe gitmek için bir hücre seç.","Read left to right. Gray means no entries. Deeper color means closer to target. Select a cell to jump to that date.")}</small>
    </details>
  </article>
}
