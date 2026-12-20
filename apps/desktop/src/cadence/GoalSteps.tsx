import {ui} from '../ui/language';
import {useEffect,useState,type FormEvent} from 'react';
import {Trash2,Pencil} from 'lucide-react';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction} from '../ui/Interactions';
import type {TaskOwner} from '../tasks/client';
import {Meter} from './TrackingUI';
import {localDay} from './client';
import {dateLabel,uuid,useJournal,type Step} from './journal';
import './journal.css';

type Props={owner:TaskOwner;id:string;disabled:boolean;onDirty:(d:boolean)=>void;apply?:(n:number)=>void};
export function GoalSteps(props:Props){
  const [opened,set]=useState(false);
  return <details onToggle={e=>{if(e.currentTarget.open)set(true)}}><summary>Hedef adımları</summary>
    {opened&&<Steps {...props}/>}</details>
}
const empty={id:'',title:'',due:'',done:''};
function Steps({owner,id,disabled,apply,onDirty}:Props){
  const {data,busy,error,reload,save}=useJournal(owner,null);
  const [draft,set]=useState<Step>(empty);
  const dirty=!!(draft.id||draft.title||draft.due);
  useEffect(()=>{onDirty(dirty||busy);return ()=>onDirty(false)},[onDirty,dirty,busy]);
  const key='steps:'+id,today=localDay();
  const record=data?.rows.find(r=>r.id===key)?.payload;
  const items=record?.kind==='steps'?record.items:[];
  const dates=items.map(item=>item.done).filter(Boolean).sort();
  const percent=items.length?Math.round(100*dates.length/items.length):0;
  const write=(next:Step[])=>save(key,next.length?{kind:'steps',items:next}:null);
  async function submit(e:FormEvent){
    e.preventDefault();
    const title=draft.title.trim();
    if(!title||busy||disabled)return;
    const updated={...draft,title,id:draft.id||uuid()};
    if(await write(draft.id?items.map(s=>s.id===draft.id?updated:s):[...items,updated]))set(empty);
  }
  return <div className="jr-steps">
    {error&&<p role="alert">{error} <button type="button" className="text-button" onClick={()=>{set(empty);reload()}}>{ui("Yenile","Refresh")}</button></p>}
    {data?<fieldset className="tr-fields" disabled={busy||disabled}>
      <small>Adımlar bu cihazda ayrı kaydedilir.</small>
      {!!items.length&&<>
        <div className="tr-line"><strong>{dates.length}/{items.length} · %{percent}</strong><Meter value={percent}/>
          {apply&&<button type="button" className="text-button" onClick={()=>apply(percent)}>Hedefe aktar ve yukarıdan kaydet</button>}
        </div>
        {!!dates.length&&<div className="jr-progress" aria-label="Tamamlanma günlerine göre birikimli ilerleme">
          {[...new Set(dates)].map(date=>{
            const value=Math.round(100*(dates.lastIndexOf(date)+1)/items.length);
            return <div key={date}><small>{dateLabel(date)}</small><Meter value={value}/><small>%{value}</small></div>
          })}
        </div>}
      </>}
      {items.map(s=><div className="tr-line" key={s.id}>
        <label><input type="checkbox" disabled={!!draft.id} checked={!!s.done} onChange={()=>write(items.map(v=>s.id===v.id?{...s,done:s.done?'':today}:v))}/>
          <span style={{textDecoration:s.done?'line-through':'none'}}>{s.title}</span></label>
        {s.done?<small>Bitti · {dateLabel(s.done)}</small>:s.due&&<small>{s.due<today?ui("Gecikti · ","Overdue · "):''}{dateLabel(s.due)}</small>}
        <button type="button" disabled={!!draft.id||!!draft.title||!!draft.due} aria-label={s.title+ui(" düzenle"," edit")} className="tr-icon" onClick={()=>set(s)}><Pencil size={14}/></button>
        <button type="button" disabled={!!draft.id} aria-label={s.title+' sil'} className="tr-icon" onClick={async()=>{
          if(await confirmAction('Bu adım silinsin mi?',ui("Sil","Delete")))await write(items.filter(v=>v.id!==s.id));
        }}><Trash2 size={14}/></button>
      </div>)}
      <form onSubmit={submit} data-workspace-dirty={dirty}>
        <label>{draft.id?'Adımı düzenle':'Yeni adım'}<input maxLength={200} value={draft.title} onChange={e=>set({...draft,title:e.target.value})}/></label>
        <label>{ui("Son gün (isteğe bağlı)","Last day (optional)")}<TemporalField type="date" value={draft.due} onChange={e=>set({...draft,due:e.target.value})}/></label>
        <div className="tr-line"><button className="secondary-button" disabled={!draft.title.trim()||(!draft.id&&items.length>=200)}>{draft.id?'Adımı kaydet':ui("Adım ekle","Add step")}</button>
          <button className="text-button" type="button" onClick={()=>set(empty)}>{ui("Vazgeç","Cancel")}</button></div>
      </form>
    </fieldset>:!error&&<p>{ui("Adımlar yükleniyor…","Loading steps…")}</p>}
  </div>
}
