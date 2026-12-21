import {ui} from '../ui/language';
import {useState} from 'react';
import {Bookmark,CheckSquare2,X} from 'lucide-react';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction,notifyError} from '../ui/Interactions';
import {lanes,laneLabel,priorityNames,readSet,writeSet,type Mutation,type SavedView} from './planner';
import type {Task,TaskOwner} from './client';
import type {Entry} from '../workspace/client';
import {clearFilters} from './TaskTools';

type Props={owner:TaskOwner;view:SavedView;apply:(v:SavedView)=>void;rows:Task[];selected:string[]|null;select:(ids:string[]|null)=>void;
  disabled:boolean;projects:Entry[];run:(rows:Task[],op:Mutation)=>void;groups:string[];stages:string[]};
const actions={complete:ui("Tamamlanma","Completion"),group:ui("Grup","Group"),status:ui("Durum","Status"),priority:ui("Öncelik","Priority"),dueDate:ui("Bitiş","End"),projectId:ui("Proje","Project"),lifecycle:ui("Arşiv ve çöp","Archive and trash")};
export function TaskActions({owner,view,apply,rows,selected,select,disabled,projects,run,groups,stages}:Props){
  const [views,setViews]=useState(()=>readSet(owner,'views'));
  const [editing,setEditing]=useState(false),[name,setName]=useState('');
  const [op,setOp]=useState<Mutation>({field:'complete',value:'yes'});
  const value=(v:string)=>setOp({...op,value:v});
  async function save(key:string,item?:SavedView){
    if(views.some(v=>v.name===key)&&!await confirmAction(item?ui("Kayıtlı görünüm güncellensin mi?","Update saved view?"):ui("Bu görünüm kaldırılsın mı?","Remove this view?"),item?ui("Güncelle","Update"):ui("Kaldır","Remove")))return;
    try{setViews(writeSet(owner,'views',key,item));setName('');setEditing(false)}catch{notifyError(ui("Görünüm saklanamadı. En fazla 30 görünüm kaydedilebilir.","Could not save view. Limit 30 views."))}
  }
  const presets=[['all',ui("Açık","Open")],['today',ui("Bugün","Today")],['week',ui("Yaklaşan","Upcoming")],['overdue',ui("Geciken","Overdue")]] as const;
  const picked=rows.filter(t=>selected?.includes(t.id));
  return <fieldset className="c1-actions" disabled={disabled}>
    <div className="c1-line">
      {presets.map(([date,title])=><button key={date} className="text-button" aria-pressed={view.filters.date===date&&view.filters.status==='open'} onClick={()=>apply({...view,filters:{...clearFilters,status:'open',date},stage:'',group:'',query:''})}>{title}</button>)}
      <select aria-label={ui("Gruba göre filtrele","Filter by group")} value={view.group} onChange={e=>apply({...view,group:e.target.value})}>
        <option value="">{ui("Tüm gruplar","All groups")}</option>{groups.map(v=><option key={v}>{v}</option>)}
      </select>
      <select aria-label={ui("Çalışma durumuna göre filtrele","Filter by work status")} value={view.stage} onChange={e=>apply({...view,stage:e.target.value})}>
        <option value="">{ui("Tüm aşamalar","All stages")}</option>{stages.map(v=><option key={v} value={v}>{laneLabel(v)}</option>)}
      </select>
      <button className="text-button" aria-expanded={editing} onClick={()=>setEditing(!editing)}><Bookmark size={15}/>{ui("Görünümler","Views")}</button>
      <button className="text-button" aria-pressed={!!selected} onClick={()=>select(selected?null:[])}><CheckSquare2 size={15}/>{selected?ui("Seçimi bitir","Finish selecting"):ui("Seç","Choose")}</button>
    </div>
    {editing&&<div className="c1-line c1-edit">
      <input aria-label={ui("Görünüm adı","View name")} maxLength={60} placeholder={ui("Görünüm adı","View name")} value={name} onChange={e=>setName(e.target.value)}/>
      <button className="secondary-button" disabled={!name.trim()} onClick={()=>void save(name.trim(),{...view,name:name.trim()})}>{ui("Görünümü kaydet","Save view")}</button>
      {views.map(v=><span key={v.name}><button className="text-button" onClick={()=>{apply(v);setEditing(false)}}>{v.name}</button>
        <button className="icon-button" aria-label={v.name+ui(" görünümünü kaldır"," remove view")} onClick={()=>void save(v.name)}><X size={13}/></button></span>)}
    </div>}
    {selected&&<div className="c1-line c1-edit">
      <label><input type="checkbox" checked={!!rows.length&&picked.length===rows.length} onChange={e=>select(e.target.checked?rows.map(t=>t.id):[])}/> {ui("Görünenler ·","Visible ·")} {picked.length} {ui("seçili","selected")}</label>
      <select aria-label={ui("Toplu işlem","Bulk actions")} value={op.field} onChange={e=>{const field=e.target.value as Mutation['field'];setOp({field,value:({complete:'yes',priority:'0',status:lanes.todo,lifecycle:'archived',projectId:'',group:'',dueDate:''})[field]})}}>
        {Object.entries(actions).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select>
      {op.field==='dueDate'?<TemporalField aria-label={ui("Yeni bitiş tarihi","New end date")} type="date" value={op.value} onChange={e=>value(e.target.value)}/>:
       op.field==='status'||op.field==='group'?<>
        <input aria-label={ui("Yeni değer","New value")} maxLength={60} list="c1-options" placeholder={op.field==='group'?ui("Grupsuz","Ungrouped"):ui("Durum adı","Status name")} value={op.value} onChange={e=>value(e.target.value)}/>
        <datalist id="c1-options">{(op.field==='group'?groups:stages.filter(v=>v!==lanes.done)).map(v=><option key={v}>{v}</option>)}</datalist>
       </>:<select aria-label={ui("Yeni değer","New value")} value={op.value} onChange={e=>value(e.target.value)}>
        {op.field==='complete'?<><option value="yes">{ui("Tamamla","Complete")}</option><option value="no">{ui("Yeniden aç","Reopen")}</option></>:
          op.field==='priority'?priorityNames.map((v,i)=><option key={v} value={i}>{v}</option>):
          op.field==='projectId'?<><option value="">{ui("Projesiz","No project")}</option>{projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</>:
          <><option value="archived">{ui("Arşivle","Archive")}</option><option value="trashed">{ui("Çöpe taşı","Move to trash")}</option></>}
       </select>}
      <button className="secondary-button" disabled={!picked.length||op.field==='status'&&(!op.value.trim()||op.value.trim().toLocaleLowerCase('tr')===lanes.done.toLocaleLowerCase('tr')||picked.some(t=>t.completed))} onClick={()=>run(picked,{...op,value:op.value.trim()})}>
        {op.field==='dueDate'&&!op.value?ui("Tarihi kaldır","Remove date"):ui("Uygula","Apply")}</button>
      {op.field==='status'&&picked.some(t=>t.completed)&&<small>{ui("Durum değiştirmek için tamamlanmış görevleri önce yeniden aç.","Reopen completed tasks before changing status.")}</small>}
    </div>}
  </fieldset>
}
