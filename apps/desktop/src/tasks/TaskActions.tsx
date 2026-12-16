import {useState} from 'react';
import {Bookmark,CheckSquare2,X} from 'lucide-react';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction,notifyError} from '../ui/Interactions';
import {lanes,priorityNames,readSet,writeSet,type Mutation,type SavedView} from './planner';
import type {Task,TaskOwner} from './client';
import type {Entry} from '../workspace/client';
import {clearFilters} from './TaskTools';

type Props={owner:TaskOwner;view:SavedView;apply:(v:SavedView)=>void;rows:Task[];selected:string[]|null;select:(ids:string[]|null)=>void;
  disabled:boolean;projects:Entry[];run:(rows:Task[],op:Mutation)=>void;groups:string[];stages:string[]};
const actions={complete:'Tamamlanma',group:'Grup',status:'Durum',priority:'Öncelik',dueDate:'Bitiş',projectId:'Proje',lifecycle:'Arşiv ve çöp'};
export function TaskActions({owner,view,apply,rows,selected,select,disabled,projects,run,groups,stages}:Props){
  const [views,setViews]=useState(()=>readSet(owner,'views'));
  const [editing,setEditing]=useState(false),[name,setName]=useState('');
  const [op,setOp]=useState<Mutation>({field:'complete',value:'yes'});
  const value=(v:string)=>setOp({...op,value:v});
  async function save(key:string,item?:SavedView){
    if(views.some(v=>v.name===key)&&!await confirmAction(item?'Kayıtlı görünüm güncellensin mi?':'Bu görünüm kaldırılsın mı?',item?'Güncelle':'Kaldır'))return;
    try{setViews(writeSet(owner,'views',key,item));setName('');setEditing(false)}catch{notifyError('Görünüm saklanamadı. En fazla 30 görünüm kaydedilebilir.')}
  }
  const presets=[['all','Açık'],['today','Bugün'],['week','Yaklaşan'],['overdue','Geciken']] as const;
  const picked=rows.filter(t=>selected?.includes(t.id));
  return <fieldset className="c1-actions" disabled={disabled}>
    <div className="c1-line">
      {presets.map(([date,title])=><button key={date} className="text-button" aria-pressed={view.filters.date===date&&view.filters.status==='open'} onClick={()=>apply({...view,filters:{...clearFilters,status:'open',date},stage:'',group:'',query:''})}>{title}</button>)}
      <select aria-label="Gruba göre filtrele" value={view.group} onChange={e=>apply({...view,group:e.target.value})}>
        <option value="">Tüm gruplar</option>{groups.map(v=><option key={v}>{v}</option>)}
      </select>
      <select aria-label="Çalışma durumuna göre filtrele" value={view.stage} onChange={e=>apply({...view,stage:e.target.value})}>
        <option value="">Tüm aşamalar</option>{stages.map(v=><option key={v}>{v}</option>)}
      </select>
      <button className="text-button" aria-expanded={editing} onClick={()=>setEditing(!editing)}><Bookmark size={15}/>Görünümler</button>
      <button className="text-button" aria-pressed={!!selected} onClick={()=>select(selected?null:[])}><CheckSquare2 size={15}/>{selected?'Seçimi bitir':'Seç'}</button>
    </div>
    {editing&&<div className="c1-line c1-edit">
      <input aria-label="Görünüm adı" maxLength={60} placeholder="Görünüm adı" value={name} onChange={e=>setName(e.target.value)}/>
      <button className="secondary-button" disabled={!name.trim()} onClick={()=>void save(name.trim(),{...view,name:name.trim()})}>Görünümü kaydet</button>
      {views.map(v=><span key={v.name}><button className="text-button" onClick={()=>{apply(v);setEditing(false)}}>{v.name}</button>
        <button className="icon-button" aria-label={v.name+' görünümünü kaldır'} onClick={()=>void save(v.name)}><X size={13}/></button></span>)}
    </div>}
    {selected&&<div className="c1-line c1-edit">
      <label><input type="checkbox" checked={!!rows.length&&picked.length===rows.length} onChange={e=>select(e.target.checked?rows.map(t=>t.id):[])}/> Görünenler · {picked.length} seçili</label>
      <select aria-label="Toplu işlem" value={op.field} onChange={e=>{const field=e.target.value as Mutation['field'];setOp({field,value:({complete:'yes',priority:'0',status:lanes.todo,lifecycle:'archived',projectId:'',group:'',dueDate:''})[field]})}}>
        {Object.entries(actions).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select>
      {op.field==='dueDate'?<TemporalField aria-label="Yeni bitiş tarihi" type="date" value={op.value} onChange={e=>value(e.target.value)}/>:
       op.field==='status'||op.field==='group'?<>
        <input aria-label="Yeni değer" maxLength={60} list="c1-options" placeholder={op.field==='group'?'Grupsuz':'Durum adı'} value={op.value} onChange={e=>value(e.target.value)}/>
        <datalist id="c1-options">{(op.field==='group'?groups:stages.filter(v=>v!==lanes.done)).map(v=><option key={v}>{v}</option>)}</datalist>
       </>:<select aria-label="Yeni değer" value={op.value} onChange={e=>value(e.target.value)}>
        {op.field==='complete'?<><option value="yes">Tamamla</option><option value="no">Yeniden aç</option></>:
          op.field==='priority'?priorityNames.map((v,i)=><option key={v} value={i}>{v}</option>):
          op.field==='projectId'?<><option value="">Projesiz</option>{projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</>:
          <><option value="archived">Arşivle</option><option value="trashed">Çöpe taşı</option></>}
       </select>}
      <button className="secondary-button" disabled={!picked.length||op.field==='status'&&(!op.value.trim()||op.value.trim().toLocaleLowerCase('tr')===lanes.done.toLocaleLowerCase('tr')||picked.some(t=>t.completed))} onClick={()=>run(picked,{...op,value:op.value.trim()})}>
        {op.field==='dueDate'&&!op.value?'Tarihi kaldır':'Uygula'}</button>
      {op.field==='status'&&picked.some(t=>t.completed)&&<small>Durum değiştirmek için tamamlanmış görevleri önce yeniden aç.</small>}
    </div>}
  </fieldset>
}
