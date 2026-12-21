import {ui} from '../ui/language';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';

import {calculate,depends,kinds,options,values,type Field,type Grid,type Row} from './grid';

type Props={grid:Grid;close:()=>void;save:(next:Grid)=>boolean};
function Dialog({title,children,close,submit}:{title:string;children:ReactNode;close:()=>void;submit:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current!;el.showModal();return()=>el.close()},[]);
 return createPortal(<dialog className="grid-dialog" ref={ref} aria-label={title} onCancel={close}>
  <form onKeyDown={e=>{e.stopPropagation();if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();submit()}}}
    onSubmit={e=>{e.stopPropagation();e.preventDefault();submit()}}>
   <header><strong>{title}</strong><button type="button" className="icon-button" aria-label={ui("Vazgeç","Cancel")} onClick={close}><X size={16}/></button></header>
   {children}
   <button className="primary-button">{ui("Uygula","Apply")}</button>
  </form>
 </dialog>,document.body);
}
export function FieldForm({grid,initial,save,close}:Props&{initial:Field}){
 const [field,set]=useState(initial),[error,fail]=useState('');
 const existing=grid.fields.some(f=>f.id===initial.id);
 const first=initial.id===grid.fields[0].id;
 const used=grid.fields.filter(f=>existing&&depends(f,initial));
 const [remove,ask]=useState(false);
 function submit(){
  const name=field.name.trim();
  if(!name||/[\[\]]/.test(name)||grid.fields.some(f=>f.id!==field.id&&f.name.toLocaleLowerCase('tr')===name.toLocaleLowerCase('tr')))return fail(ui("Benzersiz bir ad yaz. Köşeli parantez kullanma.","Enter a unique name without square brackets."));
  if(field.kind==='select'){
   const list=options(field);
   if(!list.length)return fail(ui("En az bir seçenek ekle.","Add at least one option."));
   if(grid.rows.some(r=>r[field.id]&&!list.includes(r[field.id])))return fail(ui("Kullanılan seçenekleri önce kayıtlardan değiştir.","Change the options in existing items first."));
  }
  if(field.kind==='rollup'&&!field.config.split(':')[0])return fail(ui("Önce bir ilişki alanı seç.","Choose a relation field first."));
  if(field.kind==='formula'){
   try{
    calculate(field.config,key=>{
     const f=grid.fields.find(f=>f.name===key);
     if(!f||f.id===field.id||!['formula','number','check','date','rollup'].includes(f.kind))throw Error(ui("Alanı kontrol et · ","Check field · ")+key);
     return 1;
    });
   }catch(e){if((e as Error).message!==ui("Sıfıra bölme","Division by zero"))return fail((e as Error).message)}
  }
  const next={...field,name};
  const fields=existing?grid.fields.map(f=>f.id===field.id?next:f.kind==='formula'?{...f,config:f.config.replaceAll('['+initial.name+']','['+name+']')}:f):[...grid.fields,next];
  if(!save({...grid,fields}))fail(ui("Tablo sınırı doldu.","Table is full."));
 }
 function drop(){
  const rows=grid.rows.map(r=>{const row={...r};delete row[field.id];return row});
  save({...grid,fields:grid.fields.filter(f=>f.id!==field.id),rows,group:grid.group===field.id?'':grid.group,sort:grid.sort===field.id?'':grid.sort});
 }
 return <Dialog title={existing?ui("Alanı düzenle","Edit field"):ui("Yeni alan","New field")} close={close} submit={submit}>
  <label>{ui("Alan adı","Field name")}<input autoFocus required maxLength={48} value={field.name} onChange={e=>set({...field,name:e.target.value})}/></label>
  <label>{ui("Alan türü","Field type")}<select disabled={existing} value={field.kind} onChange={e=>set({...field,kind:e.target.value as Field['kind'],config:''})}>
   {Object.entries(kinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  {field.kind==='select'&&<label>{ui("Seçenekler","Options")}<input required placeholder={ui("Planlandı, Başladı, Bitti","Planned, Started, Done")} value={field.config} onChange={e=>set({...field,config:e.target.value})}/></label>}
  {field.kind==='rollup'&&<>
   <label>{ui("İlişki alanı","Relation field")}<select required value={field.config.split(':')[0]} onChange={e=>set({...field,config:e.target.value})}>
    <option value="">{ui("Seç","Choose")}</option>{grid.fields.filter(c=>c.kind==='relation').map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label>{ui("Hesaplama","Calculation")}<select value={field.config.split(':')[1]||''} onChange={e=>set({...field,config:field.config.split(':')[0]+':'+e.target.value})}>
    <option value="">{ui("Bağlı kayıt sayısı","Linked record count")}</option>{grid.fields.filter(c=>c.kind==='number'||c.kind==='check').map(c=><option key={c.id} value={c.id}>{c.name} {ui("toplamı","total")}</option>)}</select></label>
   <small>{ui("Seçtiğin ilişki alanıyla bu kayda bağlanan satırları hesaplar.","Calculates rows linked to this item by the selected relation.")}</small>
  </>}
  {field.kind==='formula'&&<>
   <label>{ui("Formül","Formula")}<input maxLength={250} required placeholder={ui("[Adet] * [Fiyat]","[Quantity] * [Price]")} value={field.config} onChange={e=>set({...field,config:e.target.value})}/></label>
   <small>{ui("+ − * / ve parantez kullan. İki tarihin farkı gün sayısıdır. İşaretli onay 1, boş sayı 0 sayılır.","Use + − * / and parentheses. Subtract dates for days. A checked box counts as 1 and a blank number as 0.")}</small>
   <div>{grid.fields.filter(f=>f.id!==field.id&&['number','date','check','rollup','formula'].includes(f.kind)).map(f=><button key={f.id} type="button" className="text-button" onClick={()=>set({...field,config:field.config+'['+f.name+']'})}>{f.name}</button>)}</div></>}
  {existing&&!first&&(used.length?<small>{ui("Bağımlı alanlar ·","Dependent fields ·")} {used.map(f=>f.name).join(', ')}</small>:
   <button type="button" className="text-button" onClick={()=>remove?drop():ask(true)}>{remove?ui("Alanı ve tüm değerlerini silmeyi onayla","Confirm deletion of the field and all its values"):ui("Alanı sil","Delete field")}</button>)}
  {error&&<small role="alert">{error}</small>}
 </Dialog>
}

export function RowForm({grid,initial,notes,close,save}:Props&{initial:Row;notes:Map<string,string>}){
 const [row,set]=useState(initial),[error,fail]=useState('');
 const existing=grid.rows.some(r=>r.id===row.id);
 const result=values(grid,row,notes);
 function submit(){
  if(!row[grid.fields[0].id]?.trim())return fail(ui("İlk alan boş kalamaz.","First field is required."));
  if(!save({...grid,rows:existing?grid.rows.map(r=>r.id===row.id?row:r):[...grid.rows,row]}))fail(ui("Tablo sınırı doldu. Metni kısalt.","Table full. Shorten the text."));
 }
 const [remove,ask]=useState(false);
 function drop(){
  const rows=grid.rows.filter(r=>r.id!==row.id).map(r=>{
   const copy={...r};
   for(const f of grid.fields)if(f.kind==='relation'&&copy[f.id]===row.id)delete copy[f.id];
   return copy;
  });
  save({...grid,rows});
 }
 return <Dialog title={existing?ui("Kaydı düzenle","Edit record"):ui("Yeni kayıt","New record")} close={close} submit={submit}>
  {grid.fields.map((f,i)=>{
   const v=row[f.id]||'';
   const write=(value:string)=>set({...row,[f.id]:value});
   return <label key={f.id}>{f.name}
    {f.kind==='formula'||f.kind==='rollup'?<output>{result[f.id]}</output>:f.kind==='check'?<input type="checkbox" checked={v==='1'} onChange={e=>write(e.target.checked?'1':'0')}/>:
     f.kind==='select'||f.kind==='note'||f.kind==='relation'?<select aria-label={f.name} value={v} onChange={e=>write(e.target.value)}>
      <option value="">{ui("Seçilmedi","Not selected")}</option>
      {f.kind==='select'?options(f).map(o=><option key={o}>{o}</option>):f.kind==='note'?[...notes].map(([id,title])=><option key={id} value={id}>{title}</option>):
       grid.rows.filter(r=>r.id!==row.id).map(r=><option key={r.id} value={r.id}>{r[grid.fields[0].id]}</option>)}
     </select>:<input autoFocus={!i} required={!i} type={f.kind} step={f.kind==='number'?'any':undefined} value={v} onChange={e=>write(e.target.value)}/>}
   </label>
  })}
  {existing&&<button type="button" className="text-button" onClick={()=>remove?drop():ask(true)}>{remove?ui("Kaydı sil ve ilişkilerini kaldır","Delete record and remove relations"):ui("Kaydı sil","Delete record")}</button>}
  {error&&<small role="alert">{error}</small>}
 </Dialog>
}
