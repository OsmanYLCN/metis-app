import {ui} from '../ui/language';
import {useEffect,useState} from 'react';
import {ExternalLink,Plus,Star} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {TemporalField} from '../ui/TemporalField';
import {confirmAction,notifyError,notify} from '../ui/Interactions';
import {types,type Row} from '../search/library';
import {dateOffset} from '../notifications/client';
import {address,blank,openRecord,reminders,useDirectory,type Item} from './directory';

type Props={owner:TaskOwner};
const day=(s:string)=>s.split('-').reverse().join('.');
export function References({owner,item,change}:{item:Item;change:(patch:Partial<Item>)=>void}&Props){
  const [q,query]=useState(''),[rows,set]=useState<Row[]>([]);
  useEffect(()=>{
    let live=true;
    set([]);
    if(!q.trim())return;
    const timer=setTimeout(async()=>{
      try{
        const result=await window.__TAURI__!.core.invoke('workspace_search',{owner,kind:'all',query:q.trim(),offset:0,filters:{library:true,from:'',to:''}}) as {items:Row[]};
        if(live)set(result.items.filter(r=>r.lifecycle==='active'&&r.id!==item.id&&['task','project','goal','file','event','note'].includes(r.kind)&&!item.links.some(l=>l.id===r.id&&l.kind===r.kind)).slice(0,6));
      }catch{if(live)notifyError(ui("Kayıtlar aranamadı.","Could not search records."))}
    },200);
    return ()=>{live=false;clearTimeout(timer)};
  },[q,item.id,item.links,owner.userId,owner.projectRef]);
  return <div className="dir-wide">
    <label>{ui("İlişkili kayıtlar","Related items")}<input type="search" maxLength={80} placeholder={ui("Görev, proje, etkinlik, hedef, not veya dosya ara","Find tasks, projects, events, goals, notes or files")} value={q} onChange={e=>query(e.target.value)}/></label>
    {rows.map(({id,kind,title})=><button key={kind+id} type="button" className="text-button" disabled={item.links.length>=40} onClick={()=>{change({links:[...item.links,{kind,id,title:title.slice(0,300)}]});query('')}}>+ {types[kind]} · {title}</button>)}
    {item.links.map(r=><div key={r.kind+r.id} className="dir-tools"><button type="button" className="text-button" onClick={()=>openRecord(r)}>{types[r.kind]} · {r.title}</button>
      <button type="button" className="text-button" onClick={()=>change({links:item.links.filter(l=>l!==r)})}>{ui("Bağı kaldır","Unlink")}</button></div>)}
  </div>
}
export function PeopleSelect({items,item,change}:{items:Item[];item:Item;change:(p:Partial<Item>)=>void}){
  return <label>{ui("Kişi","Contact")}<select value={item.person} onChange={e=>change({person:e.target.value})}><option value="">{ui("Bağlantı yok","No links")}</option>
    {items.filter(i=>i.kind==='person').sort((a,b)=>a.title.localeCompare(b.title,'tr')).map(i=><option value={i.id} key={i.id}>{i.title}</option>)}</select></label>
}
export function DirectoryAlerts({owner,navigate}:Props&{navigate:(s:string)=>void}){
  const {items}=useDirectory(owner);
  const upcoming=reminders(items,dateOffset(),dateOffset(30));
  if(!upcoming.length)return null;
  return <details open className="dir-alerts"><summary>{ui("Belgeler, kişiler ve okumalar ·","Documents, contacts and reading ·")} {upcoming.length}</summary>
    {upcoming.map(({item,date,label})=><button className="text-button" key={item.id+label} onClick={()=>navigate(item.kind==='document'?'Files:record:'+item.id:'Files:'+(item.kind==='person'?'people':'links')+':'+item.id)}>
      {day(date)} · {label} · {item.title}</button>)}
  </details>
}
export function DirectoryView({owner,people,initialId}:Props&{people:boolean;initialId:string}){
  const {items,error,save}=useDirectory(owner);
  const [q,search]=useState(''),[category,select]=useState(''),[filter,mode]=useState('all');
  const [draft,edit]=useState<Item>(),[busy,lock]=useState(false),[opened,setOpened]=useState(false);
  const kind=people?'person':'link';
  const all=items.filter(i=>i.kind===kind);
  useEffect(()=>{
    if(opened||!initialId)return;
    const item=items.find(i=>i.id===initialId&&i.kind===kind);
    if(item){edit(item);setOpened(true)}
  },[items,initialId,kind,opened]);
  const filtered=all.filter(i=>(!category||i.category===category)&&(filter==='all'||(filter==='stars'?i.favorite:filter==='read'?i.read:!i.read))&&
    [i.title,i.address,i.phone,i.category,i.email,i.notes].join(' ').toLocaleLowerCase('tr').includes(q.trim().toLocaleLowerCase('tr')))
    .sort((a,b)=>Number(b.favorite)-Number(a.favorite)||a.title.localeCompare(b.title,'tr'));
  const categories=[...new Set(all.map(i=>i.category).filter(Boolean))].sort();
  function change(p:Partial<Item>){if(draft)edit({...draft,...p})}
  async function commit(item:Item,remove=false){
    if(busy)return;
    if(remove&&!await confirmAction(ui("Bu kayıt silinsin mi? Bağlı dosyalar ve çalışma kayıtları korunur.","Delete this item? Linked files and workspace records will remain."),ui("Sil","Delete")))return;
    const url=address(item.address);
    if(!people&&!remove&&!url){notifyError(ui("Geçerli bir web adresi gir.","Enter a valid web address."));return}
    if(!item.title.trim()&&!remove){notifyError(ui("Ad veya başlık gir.","Enter a name or title."));return}
    lock(true);
    try{
      await save({...item,title:item.title.trim(),category:item.category.trim(),address:people?item.address:url},remove);
      edit(undefined);notify(remove?'Silindi.':'Kaydedildi.');
    }catch{notifyError(ui("Kaydedilemedi. Kayıt değişmiş olabilir. Yeniden açıp kontrol et.","Could not save. The item may have changed. Reopen and check."))}finally{lock(false)}
  }
  const intro=people?ui("Kişi","Contact"):ui("Bağlantı","Link");
  const dirty=draft&&JSON.stringify(draft)!==JSON.stringify(items.find(i=>i.id===draft.id));
  if(draft)return <form className="dir-form" data-workspace-dirty={!!dirty} onSubmit={e=>{e.preventDefault();void commit(draft)}}>
    <fieldset disabled={busy}>
      <label>{people?ui("Ad soyad","Full name"):ui("Başlık","Title")}<input autoFocus required maxLength={250} value={draft.title} onChange={e=>change({title:e.target.value})}/></label>
      <label>{ui("Kategori","Category")}<input list="directory-options" value={draft.category} maxLength={100} onChange={e=>change({category:e.target.value})}/></label>
      <datalist id="directory-options">{categories.map(c=><option key={c}>{c}</option>)}</datalist>
      {people?<><label>{ui("Telefon","Phone")}<input type="tel" maxLength={60} value={draft.phone} onChange={e=>change({phone:e.target.value})}/></label>
        <label>{ui("E-posta","Email")}<input type="email" maxLength={250} value={draft.email} onChange={e=>change({email:e.target.value})}/></label>
        <label>{ui("Doğum günü","Birthday")}<TemporalField type="date" value={draft.birthday} onChange={e=>change({birthday:e.target.value})}/></label></>:
        <PeopleSelect items={items} item={draft} change={change}/>}
      <label>{ui("Hatırlatma","Reminder")}<TemporalField type="date" value={draft.due} onChange={e=>change({due:e.target.value})}/></label>
      <label className="dir-wide">{people?ui("Adres","Address"):ui("Web adresi","Web address")}<input required={!people} maxLength={4096} value={draft.address} onChange={e=>change({address:e.target.value})}/></label>
      <label className="dir-wide">{ui("Notlar","Notes")}<textarea rows={4} maxLength={5000} value={draft.notes} onChange={e=>change({notes:e.target.value})}/></label>
      <References item={draft} owner={owner} change={change}/>
      {people&&items.filter(i=>i.person===draft.id).map(i=><button key={i.id} className="text-button" type="button" onClick={()=>i.kind==='document'?openRecord({id:i.id,kind:'file',title:i.title}):void visit(i.address)}>{i.kind==='document'?ui("Dosya","File"):ui("Bağlantı","Link")} · {i.title}</button>)}
    </fieldset>
    <div className="dir-tools"><button className="primary-button" disabled={busy}>{ui("Kaydet","Save")}</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={async()=>{if(!dirty||await confirmAction(ui("Kaydedilmemiş değişiklikler silinsin mi?","Discard unsaved changes?"),ui("Vazgeç","Cancel")))edit(undefined)}}>{dirty?ui("Vazgeç","Cancel"):ui("Geri dön","Go back")}</button>
      {draft.digest&&<button type="button" className="text-button" disabled={busy} onClick={()=>commit(draft,true)}>{ui("Sil","Delete")}</button>}</div>
  </form>
  return <section className="directory">
    <div className="dir-tools"><input type="search" placeholder={intro+' ara'} aria-label={intro+' ara'} value={q} onChange={e=>search(e.target.value)}/>
      <select aria-label={ui("Kategori","Category")} value={category} onChange={e=>select(e.target.value)}><option value="">{ui("Tüm kategoriler","All categories")}</option>{categories.map(c=><option key={c}>{c}</option>)}</select>
      <select aria-label={ui("Liste","List")} value={filter} onChange={e=>mode(e.target.value)}><option value="all">{ui("Tümü","All")}</option><option value="stars">{ui("Favoriler","Favorites")}</option>
        {!people&&<><option value="later">{ui("Okunacaklar","To read")}</option><option value="read">{ui("Okunanlar","Read")}</option></>}</select>
      <button className="primary-button" onClick={()=>edit(blank(kind))}><Plus size={16}/>{intro} {ui("ekle","add")}</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    {!filtered.length&&<p>{all.length?ui("Eşleşme yok.","No matches."):people?ui("İlk kişini ekleyerek başla.","Add your first contact."):ui("Daha sonra okumak istediğin bağlantıları buraya ekle.","Save links to read later.")}</p>}
    {filtered.map(i=><article className="dir-row" key={i.id}>
      <button className="icon-button" aria-label={i.title+' · Favori'} aria-pressed={i.favorite} disabled={busy} onClick={()=>commit({...i,favorite:!i.favorite})}><Star size={16} fill={i.favorite?'currentColor':'none'}/></button>
      <div><button className="text-button" onClick={()=>edit(i)}>{i.title}</button>
        <small>{[i.category,people?i.phone:new URL(address(i.address)||'about:blank').hostname,people?i.email:'',i.birthday?ui("Doğum günü ","Birthday ")+day(i.birthday):'',i.due?ui("Hatırlatma ","Reminder ")+day(i.due):''].filter(Boolean).join(' · ')}</small>
        {!!i.notes&&<p>{i.notes.slice(0,180)}</p>}
        {!people&&<details><summary>{ui("Önizleme","Preview")}</summary><p>{i.address}</p>{i.notes}</details>}</div>
      {!people&&<div className="dir-tools"><button className="text-button" disabled={busy} onClick={()=>commit({...i,read:!i.read})}>{i.read?ui("Okundu ✓","Read ✓"):ui("Okundu işaretle","Mark as read")}</button>
        <button className="text-button" onClick={()=>visit(i.address)}>{ui("Aç","Open")} <ExternalLink size={14}/></button></div>}
    </article>)}
  </section>
}
async function visit(url:string){
  if(!address(url))return;
  try{await window.__TAURI__!.core.invoke('open_bookmark',{address:url})}catch{notifyError(ui("Bağlantı açılamadı.","Could not open link."))}
}
