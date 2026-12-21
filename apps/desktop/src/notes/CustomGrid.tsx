import {ui} from '../ui/language';
import {useState} from 'react';
import {Columns3,GalleryHorizontalEnd,List,Table2,Plus,SlidersHorizontal} from 'lucide-react';
import {options,values,views,uid,type Grid,type Row,type Field} from './grid';
import {FieldForm,RowForm} from './GridForms';
import './grid.css';

const icons={table:Table2,list:List,board:Columns3,gallery:GalleryHorizontalEnd};
const fold=(s:string)=>s.toLocaleLowerCase('tr').replaceAll('ı','i').normalize('NFD').replace(/\p{M}/gu,'');
const number=new Intl.NumberFormat('tr-TR',{maximumFractionDigits:8});
const numeric=(f:Field)=>f.kind==='number'||f.kind==='formula'||f.kind==='rollup';
const display=(v:string,f:Field)=>!v?'—':numeric(f)&&Number.isFinite(+v)?number.format(+v):f.kind==='date'?v.split('-').reverse().join('.'):v;
type Props={grid:Grid;change:(g:Grid)=>boolean;notes:Map<string,string>;open:(id:string)=>void};
export function CustomGrid({grid:g,change,notes,open}:Props){
 const [row,edit]=useState<Row>(),[field,setup]=useState<Field>();
 const [tools,show]=useState(false),[query,search]=useState(''),[filter,choose]=useState(''),[op,setOp]=useState('contains'),[value,setValue]=useState('');
 const close=()=>{edit(undefined);setup(undefined)};
 const save=(next:Grid)=>{if(!change(next))return false;close();return true};
 const first=g.fields[0],group=g.fields.find(f=>f.id===g.group)??(g.view==='board'?g.fields.find(f=>f.kind==='select'||f.kind==='check'):undefined);
 const sort=g.fields.find(f=>f.id===g.sort),test=g.fields.find(f=>f.id===filter);
 const rows=g.rows.map(r=>({r,v:values(g,r,notes)})).filter(({v})=>{
  if(query&&!fold(Object.values(v).join(' ')).includes(fold(query)))return false;
  if(!test)return true;
  const a=v[test.id];
  if(op==='blank')return !a;
  if(!value)return true;
  if(op==='contains')return fold(a).includes(fold(value));
  if(op==='equal')return fold(a)===fold(value);
  if(!a)return false;
  const compare=numeric(test)?Number(a)-Number(value):a.localeCompare(value,'tr');
  return op==='gt'?compare>0:compare<0;
 });
 if(sort)rows.sort((a,b)=>{
  const x=a.v[sort.id],y=b.v[sort.id];
  const result=numeric(sort)&&Number.isFinite(+x)&&Number.isFinite(+y)?Number(x)-Number(y):x.localeCompare(y,'tr',{numeric:true});
  return g.desc?-result:result;
 });
 const groups=new Map<string,typeof rows>();
 if(g.view==='board'&&group){
  for(const key of group.kind==='select'?options(group):group.kind==='check'?[ui("Hayır","No"),ui("Evet","Yes")]:[])groups.set(key,[]);
 }
 for(const item of rows){
  const key=group?item.v[group.id]:'';
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key)!.push(item);
 }
 function add(key?:string){
  const r:Row={id:uid()};
  if(group&&key){
   if(group.kind==='select'||group.kind==='text'||group.kind==='date')r[group.id]=key;
   if(group.kind==='check')r[group.id]=key==='Evet'?'1':'0';
  }
  edit(r);
 }
 function cell(r:Row,v:Record<string,string>,f:Field){
  const data=v[f.id],text=display(data,f);
  if(f===first)return <button type="button" className="grid-name" onClick={()=>edit(r)}>{text}</button>;
  if(f.kind==='check')return <input aria-label={f.name+' · '+v[first.id]} type="checkbox" checked={data==='Evet'} onChange={()=>change({...g,rows:g.rows.map(a=>a===r?{...a,[f.id]:a[f.id]==='1'?'0':'1'}:a)})}/>;
  if(data&&f.kind==='note'&&notes.has(r[f.id]))return <button className="text-button" type="button" onClick={()=>open(r[f.id])}>↗ {text}</button>;
  if(data&&f.kind==='relation')return <button className="text-button" type="button" onClick={()=>edit(g.rows.find(a=>a.id===r[f.id]))}>↗ {text}</button>;
  if(data&&f.kind==='select')return <span className="grid-choice" data-tone={options(f).indexOf(data)%4}>{text}</span>;
  return <span title={f.kind==='formula'?f.config:undefined}>{text}</span>;
 }
 const fieldOptions=g.fields.map(f=><option key={f.id} value={f.id}>{f.name}</option>);
 return <section className="custom-grid" onKeyDown={e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault()}}>
  <div className="grid-tools">{(Object.keys(views) as Grid['view'][]).map(key=>{
   const Icon=icons[key];return <button type="button" aria-pressed={g.view===key} key={key} onClick={()=>change({...g,view:key})}><Icon size={15}/>{views[key]}</button>
  })}
  <button type="button" aria-expanded={tools} onClick={()=>show(!tools)}><SlidersHorizontal size={15}/>{ui("Düzen ve filtre","Layout and filter")}{test?' •':''}</button>
  <button type="button" className="primary-button" onClick={()=>add()}><Plus size={15}/>{ui("Kayıt ekle","Add entry")}</button></div>
  <div className="grid-tools">
   <input type="search" placeholder={ui("Kayıtlarda ara","Search records")} value={query} onChange={e=>search(e.target.value)}/>
   <small>{rows.length} / {g.rows.length} {ui("kayıt","items")}</small>
   <button type="button" onClick={()=>setup({id:uid(),kind:'text',name:'',config:''})}>{ui("+ Alan ekle","+ Add field")}</button>
  </div>
  {tools&&<div className="grid-settings">
   <div className="grid-tools"><label>{ui("Grupla","Group")}<select aria-label={ui("Grupla","Group")} value={g.group} onChange={e=>change({...g,group:e.target.value})}><option value="">{g.view==='board'?ui("Otomatik","Automatic"):ui("Yok","None")}</option>{fieldOptions}</select></label>
   <label>{ui("Sırala","Sort")}<select aria-label={ui("Sırala","Sort")} value={g.sort} onChange={e=>change({...g,sort:e.target.value})}><option value="">{ui("Kayıt sırası","Record order")}</option>{fieldOptions}</select></label>
   {sort&&<button type="button" onClick={()=>change({...g,desc:!g.desc})}>{g.desc?'↓ Azalan':'↑ Artan'}</button>}
   <label>{ui("Filtre","Filter")}<select aria-label={ui("Filtre","Filter")} value={filter} onChange={e=>{choose(e.target.value);setValue('');setOp('contains')}}><option value="">{ui("Tümü","All")}</option>{fieldOptions}</select></label>
   {test&&<><select aria-label={ui("Koşul","Condition")} value={op} onChange={e=>setOp(e.target.value)}><option value="contains">{ui("İçerir","Contains")}</option><option value="equal">{ui("Eşit","Equals")}</option><option value="gt">{ui("Büyük / sonra","Greater / after")}</option><option value="lt">{ui("Küçük / önce","Less / before")}</option><option value="blank">{ui("Boş","Empty")}</option></select>
   {op!=='blank'&&<input aria-label={ui("Değer","Value")} type={test.kind==='date'?'date':numeric(test)?'number':'text'} step="any" value={value} onChange={e=>setValue(e.target.value)}/>}</>}
   </div><div className="grid-tools"><small>{ui("Alanı düzenle","Edit field")}</small>{g.fields.map(f=><button key={f.id} type="button" onClick={()=>setup(f)}>{f.name}</button>)}</div>
  </div>}
  {g.view==='board'&&!group&&<p>{ui("Panoyu sütunlara ayırmak için Düzen ve filtre içinden bir alan seç.","Choose a field in Layout and filters to group the board into columns.")}</p>}
  {!rows.length&&<p>{g.rows.length?ui("Aramana veya filtrene uyan kayıt yok.","Nothing matches your search or filters."):ui("İlk kaydını ekle. Alanları istediğin gibi düzenleyebilirsin.","Add your first item. You can customize the fields.")}</p>}
  <div className={'grid-results grid-'+g.view}>{[...groups].map(([key,items])=><section key={key}>
   {group&&<header><strong>{key||ui("Boş","Empty")}</strong> · {items.length}<button type="button" aria-label={key+' grubuna ekle'} onClick={()=>add(key)}>＋</button></header>}
   {g.view==='table'?<div className="grid-scroll"><table><thead><tr>{g.fields.map(f=><th key={f.id}><button type="button" onClick={()=>setup(f)}>{f.kind==='formula'?'ƒ ':''}{f.name}</button></th>)}</tr></thead>
   <tbody>{items.map(({r,v})=><tr key={r.id}>{g.fields.map(f=><td key={f.id}>{cell(r,v,f)}</td>)}</tr>)}</tbody></table></div>:
   <div className="grid-items">{items.map(({r,v})=><article key={r.id}>
    {cell(r,v,first)}
    {g.fields.slice(1).filter(f=>v[f.id]&&f!==group).map(f=><div key={f.id}><small>{f.name}</small>{cell(r,v,f)}</div>)}
   </article>)}</div>}
  </section>)}</div>
  <div className="grid-tools">{g.fields.filter(numeric).map(f=>{
   const numbers=rows.map(({v})=>v[f.id]).filter(v=>v&&Number.isFinite(+v)).map(Number);
   return numbers.length?<small key={f.id}>{f.name} {ui("toplamı ·","total ·")} {number.format(numbers.reduce((a,b)=>a+b,0))} ({numbers.length} {ui("kayıt)","records)")}</small>:null;
  })}</div>
  {row&&<RowForm grid={g} initial={row} notes={notes} save={save} close={close}/>}
  {field&&<FieldForm grid={g} initial={field} save={save} close={close}/>}
 </section>
}
