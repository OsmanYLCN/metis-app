import {ui} from '../ui/language';
import {CustomGrid} from './CustomGrid';
import {decode,encode,markdown,type Grid} from './grid';
import {notifyError} from '../ui/Interactions';
import {PageTools,PrintNote} from './PageTools';
import {pack,type Item} from './pages';
import {BlockEditor} from './BlockEditor';
import {Blocks,Maximize2,Minimize2} from 'lucide-react';
import {safeLink} from '../search/captureText';
import {confirmAction} from '../ui/Interactions';
import {useEffect,useRef,useState} from 'react';
import {Archive,ArrowLeft,BookOpen,Check,Columns2,Copy,Download,Ellipsis,History,Paperclip,PenLine,Pin,Search,SlidersHorizontal,Trash2,Undo2,X} from 'lucide-react';
import type {TaskOwner} from '../tasks/client';
import {FileBoard} from '../files/FilesView';
import {call,type Note,type NoteRecord} from './client';
import {WritingSurface,type Mode} from './WritingSurface';

type Props={pages:Item[];reload:()=>void;open:(id:string)=>void;child:(id:string,collection:string,folder:string)=>void;owner:TaskOwner;initial:NoteRecord;collections:string[];close:()=>void;copy:(value:Note)=>void};
const modes=[['blocks',ui("Bloklar","Blocks"),Blocks],['edit',ui("Yaz","Write"),PenLine],['split',ui("Yan yana","Side by side"),Columns2],['preview',ui("Oku","Read"),BookOpen]] as const;
const tagsOf=(value:string)=>value.split(',').map(t=>t.trim()).filter(Boolean);
const statusLabels={active:ui("Aktif","Active"),archived:ui("Arşiv","Archive"),trashed:ui("Çöp kutusu","Trash")};

export function NoteDocument({pages,reload,open,child,owner,initial,collections,close,copy}:Props){
  const [record,setRecord]=useState(initial),[draft,setDraft]=useState(initial.payload);
  const [tags,setTags]=useState(initial.payload.library.tags.join(', '));
  const [mode,setMode]=useState<Mode|'blocks'>(initial.digest?'preview':'blocks');
  const [printing,print]=useState(false);
  const [focused,setFocused]=useState(false);
  const [touched,setTouched]=useState(false);
  const [properties,setProperties]=useState(false),[finder,setFinder]=useState(false);
  const [find,setFind]=useState(''),[replace,setReplace]=useState('');
  const [version,setVersion]=useState(''),[restore,setRestore]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const [attachments,setAttachments]=useState(false);
  const menu=useRef<HTMLDetailsElement>(null),history=useRef<HTMLDetailsElement>(null),lock=useRef(false);
  const form=useRef<HTMLFormElement>(null);
  const grid=decode(draft.body);
  const notes=new Map(pages.filter(p=>p.id!==record.id).map(p=>[p.id,p.title]));
  const exportNote=(note:Note)=>{const table=decode(note.body);return table?{...note,body:markdown(table,notes)}:note};
  function updateGrid(next:Grid){
    const body=encode(next);
    if(pack({...draft,body}).body.length>20000){notifyError(ui("Tablo not sınırına ulaştı.","Note limit reached."));return false}
    change(body);return true;
  }
  const saved=record.payload;
  const bookmark=safeLink(draft.body.split('\n',1)[0].trim());
  async function handleBookmark(open:boolean){
    if(!bookmark)return;
    setError('');setNotice('');
    try{
      if(open){
        if(!window.__TAURI__)throw new Error();
        await window.__TAURI__.core.invoke('open_bookmark',{address:bookmark});
      }else{await navigator.clipboard.writeText(bookmark);setNotice(ui("Adres kopyalandı.","Address copied."))}
    }catch{setError(open?ui("Tarayıcı açılamadı. Adresi kopyalayabilirsin.","Could not open the browser. Copy the address instead."):ui("Adres kopyalanamadı. Metinden seçerek kopyala.","Could not copy the address. Select and copy the text."))}
  }
  const historical=record.history?.find(h=>h.id===version);
  const changedLife=draft.library.lifecycle!==saved.library.lifecycle;
  const manual=restore||changedLife||(!record.digest&&!touched)||draft.library.lifecycle!=='active';
  const dirty=(!record.digest&&!!(draft.title||draft.body))||JSON.stringify(draft)!==JSON.stringify(saved)||tags!==saved.library.tags.join(', ');
  const valid=!!draft.title.trim();
  const payload={...draft,title:draft.title.trim(),library:{...draft.library,collection:draft.library.collection.trim(),tags:tagsOf(tags)}};
  const size=pack(payload).body.length;
  const canAutoSave=size<=20000&&!manual&&dirty&&valid&&!busy&&!error&&!properties;
  const words=draft.body.trim()?draft.body.trim().split(/\s+/).length:0;
  const state=busy?'Kaydediliyor…':!record.digest?ui("Taslak","Draft"):!dirty?ui("Kaydedildi","Saved"):canAutoSave?ui("Düzenleniyor","Editing"):ui("Kaydedilmedi","Not saved");

  useEffect(()=>{
    const warn=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue=''}};
    window.addEventListener('beforeunload',warn);
    return()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);
  useEffect(()=>{
    if(!canAutoSave)return;
    const timer=setTimeout(()=>void save(),1800);
    return()=>clearTimeout(timer);
  },[canAutoSave,draft,tags,record]);
  useEffect(()=>{
    if(finder)form.current?.querySelector<HTMLInputElement>('.notes-find input')?.focus();
  },[finder]);

  async function abandon(){
    return !lock.current&&((!dirty&&!document.querySelector('.note-attachments[data-workspace-dirty="true"]'))||
      await confirmAction(ui("Kaydedilmemiş değişikliklerden vazgeçilsin mi?","Discard unsaved changes?"),ui("Kaydetmeden devam et","Continue without saving")));
  }
  async function template(){
    if(busy||!valid)return;
    setBusy(true);
    try{
      await call('notes_save',owner,{id:crypto.randomUUID().replaceAll('-',''),digest:'',payload:{...payload,pinned:false,page:payload.page?{...payload.page,parent:'',folder:''}:undefined,library:{...payload.library,collection:'Şablonlar',lifecycle:'active'}}});
      reload();setNotice(ui('Şablonlar koleksiyonuna kaydedildi.','Saved to your templates.'));
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  async function save(){
    if(size>20000)return;
    if(!valid){form.current?.querySelector<HTMLInputElement>('.note-title')?.focus();return}
    if(lock.current||(!dirty&&record.digest))return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try{
      const next=await call<NoteRecord>('notes_save',owner,{id:record.id,digest:record.digest,payload});
      setRecord(next);reload();
      // Keep any keystrokes made while the local write was in flight.
      setDraft(now=>now===draft?next.payload:now);
      setTags(now=>now===tags?next.payload.library.tags.join(', '):now);
      setRestore(false);setVersion('');
    }catch(e){setError((e as Error).message)}
    finally{lock.current=false;setBusy(false)}
  }
  function lifecycle(value:Note['library']['lifecycle']){
    setDraft({...draft,library:{...draft.library,lifecycle:value}});
    setNotice(value===saved.library.lifecycle?'':ui("Durumu değiştirmek için Kaydet.","Save to change status."));
  }
  function change(body:string){
    setTouched(true);
    setDraft({...draft,body});
  }
  async function restoreVersion(){
    if(!historical||!await abandon())return;
    setDraft(historical.payload);setTags(historical.payload.library.tags.join(', '));
    setRestore(true);setMode('edit');setError('');setNotice(ui("Bu sürüm taslakta. Uygulamak için Kaydet.","This version is a draft. Save to apply it."));
    if(history.current)history.current.open=false;
    form.current?.scrollIntoView({block:'start'});
  }
  async function download(){
    try{if(await call<boolean>('notes_export',owner,{payload:exportNote(payload)}))setNotice(ui("Not Markdown olarak dışa aktarıldı.","Note exported as Markdown."))}
    catch(e){setError((e as Error).message)}
  }
  function editBody(){
    if(mode==='preview')setMode('blocks');
    requestAnimationFrame(()=>form.current?.querySelector('textarea')?.focus());
  }

  return <article className="notes-editor note-document" data-focus={focused} data-workspace-dirty={dirty}>
    <form ref={form} onSubmit={e=>{e.preventDefault();void save()}} onKeyDown={e=>{
      if(e.key==='Escape'&&!e.defaultPrevented){if(finder)setFinder(false);else setFocused(false)}
      if(e.ctrlKey||e.metaKey){
        if(e.key.toLowerCase()==='s'){e.preventDefault();void save()}
        if(!grid&&e.key.toLowerCase()==='f'){e.preventDefault();setFinder(true);form.current?.scrollIntoView({block:'start'})}
      }
    }}>
      <div className="note-top">
        <button className="text-button" type="button" aria-label={ui("Kapat","Close")} title={ui("Notlara dön","Back to notes")} disabled={busy} onClick={async ()=>{if(await abandon())close()}}><ArrowLeft size={16}/> {ui("Notlar","Notes")}</button>
        <button type="button" className="icon-button" aria-label={focused?ui("Odaktan çık","Exit focus"):ui("Odak modu","Focus mode")} title={focused?ui("Odaktan çık · Esc","Exit focus · Esc"):ui("Odak modu","Focus mode")} onClick={()=>setFocused(!focused)}>{focused?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>
        <span className="note-state" role="status">{!busy&&!dirty&&record.digest&&<Check size={14}/>}{state}</span>
        <button type="button" className="icon-button" aria-label={ui("Sabitle","Pin")} title={ui("Sabitle","Pin")} aria-pressed={draft.pinned} onClick={()=>setDraft({...draft,pinned:!draft.pinned})}><Pin size={16} fill={draft.pinned?'currentColor':'none'}/></button>
        <button type="button" className="icon-button" hidden={!!grid} disabled={!!grid} aria-label={ui("Bul ve değiştir","Find and replace")} title={ui("Bul ve değiştir (Ctrl+F)","Find and replace (Ctrl+F)")} aria-expanded={finder} onClick={()=>setFinder(!finder)}><Search size={16}/></button>
        <details ref={menu} className="note-menu" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}
          onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}>
          <summary title={ui("Diğer işlemler","More actions")} aria-label={ui("Diğer işlemler","More actions")}><Ellipsis size={18}/></summary>
          <div className="note-dropdown" onClick={()=>{if(menu.current)menu.current.open=false}}>
            <button type="button" disabled={busy} onClick={async ()=>{if(await abandon())copy({...payload,library:{...payload.library,lifecycle:'active'}})}}><Copy size={15}/>{ui("Kopyasını oluştur","Duplicate")}</button>
            <button type="button" disabled={!valid} onClick={()=>print(true)}>{ui("PDF dışa aktar","Export PDF")}</button>
            <button type="button" disabled={!valid} onClick={()=>void download()}><Download size={15}/>{ui("Markdown dışa aktar","Export Markdown")}</button>
            {!!record.history?.length&&<button type="button" onClick={()=>{if(history.current){history.current.open=true;history.current.scrollIntoView({block:'center'})}}}><History size={15}/>{ui("Sürüm geçmişi","Version history")}</button>}
            <hr/>
            {draft.library.lifecycle!=='active'&&<button type="button" disabled={busy} onClick={()=>lifecycle('active')}><Undo2 size={16}/>{ui("Aktif notlara geri al","Restore to active notes")}</button>}
            {draft.library.lifecycle==='active'&&<button type="button" disabled={busy} onClick={()=>lifecycle('archived')}><Archive size={16}/>{ui("Arşivle","Archive")}</button>}
            {draft.library.lifecycle!=='trashed'&&<button type="button" disabled={busy} onClick={()=>lifecycle('trashed')}><Trash2 size={16}/>{ui("Çöp kutusu","Trash")}</button>}
          </div>
        </details>
        <button type="submit" className="primary-button" title={ui("Kaydet (Ctrl+S)","Save (Ctrl+S)")} disabled={busy||!valid||(!dirty&&!!record.digest)}>{ui("Kaydet","Save")}</button>
      </div>
      {size>20000&&<p role="alert">{ui("Sayfa bilgileriyle birlikte 20.000 karakter sınırını aştın. Metni kısalt.","Page and metadata exceed 20,000 characters. Shorten the text.")}</p>}
      {error&&<p role="alert" className="workspace-error">{error}</p>}
      {notice&&<p className="note-message" role="status">{notice}</p>}
      {bookmark&&mode==='edit'&&<div className="bookmark-line">
        <span title={bookmark}>{bookmark}</span>
        <button type="button" title={bookmark} className="text-button" onClick={()=>handleBookmark(true)}>{new URL(bookmark).hostname} ↗</button>
        <button type="button" className="text-button" onClick={()=>handleBookmark(false)}><Copy size={14}/> {ui("Adresi kopyala","Copy address")}</button>
      </div>}
      {!grid&&finder&&<div className="notes-find" onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}>
        <input aria-label={ui("Not içinde bul","Find in note")} placeholder={ui("Bul","Find")} value={find} onChange={e=>setFind(e.target.value)}/>
        <input aria-label={ui("Yerine yaz","Overwrite")} placeholder={ui("Yerine yaz","Overwrite")} value={replace} onChange={e=>setReplace(e.target.value)}/>
        <small>{find?draft.body.split(find).length-1:0} {ui("eşleşme","matches")}</small>
        <button type="button" className="text-button" disabled={!find||!draft.body.includes(find)} onClick={()=>{
          const count=draft.body.split(find).length-1;
          if(draft.body.length+count*(replace.length-find.length)>20000)setError(ui("Yeni metin 20.000 karakteri aşıyor.","The new text exceeds 20,000 characters."));
          else change(draft.body.split(find).join(replace));
        }}>{ui("Tümünü değiştir","Replace all")}</button>
        <button className="icon-button" type="button" aria-label={ui("Aramayı kapat","Close search")} onClick={()=>setFinder(false)}><X size={15}/></button>
      </div>}
      <div className={'note-page '+(grid?'split':mode)}>
        <PageTools table={!!grid} id={record.id} pages={pages} draft={draft} saved={!!record.digest}
          patch={page=>{setTouched(true);setDraft({...draft,page})}}
          open={async id=>{if(await abandon())open(id)}} template={()=>void template()}
          append={link=>{const body=draft.body+(draft.body?'\n':'')+link;if(body.length>20000){setError(ui("Not çok uzun.","Note is too long."));return}change(body)}}
          child={async()=>{if(await abandon())child(record.id,saved.library.collection,saved.page?.folder||'')}}
          go={n=>{setMode('preview');requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('#note-line-'+n)?.scrollIntoView({block:'center'}))}}/>
        <input className="note-title" aria-label={ui("Not başlığı","Note title")} placeholder={ui("Başlıksız","Untitled")} required maxLength={200}
          autoFocus={!record.digest} value={draft.title} onChange={e=>{setTouched(true);setDraft({...draft,title:e.target.value})}}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();editBody()}}}/>
        <div className="note-sub">
          <button type="button" className="text-button" aria-label={ui("Not özellikleri","Note properties")} aria-expanded={properties} onClick={()=>setProperties(!properties)}>
            <SlidersHorizontal size={14}/><span>{[draft.library.collection,...tagsOf(tags).map(t=>'#'+t),draft.library.lifecycle!=='active'?statusLabels[draft.library.lifecycle]:''].filter(Boolean).join('   ')||ui("Özellikler","Properties")}</span>
          </button>
          {!grid&&<div role="group" aria-label={ui("Editör görünümü","Editor view")}>{modes.map(([id,name,Icon])=>
            <button type="button" key={id} aria-pressed={mode===id} title={name} aria-label={name} onClick={()=>setMode(id)}><Icon size={14}/><span>{name}</span></button>)}</div>}
        </div>
        {properties&&<div className="note-filter-options note-properties">
          <label>{ui("Koleksiyon","Collection")}<input list="note-collections" maxLength={80} placeholder={ui("Seç veya oluştur","Select or create")} value={draft.library.collection} onChange={e=>setDraft({...draft,library:{...draft.library,collection:e.target.value}})}/></label>
          <datalist id="note-collections">{collections.map(v=><option key={v} value={v}/>)}</datalist>
          <label>{ui("Etiketler","Tags")}<input placeholder={ui("Virgülle ayır","Separate with commas")} value={tags} maxLength={850} onChange={e=>setTags(e.target.value)}/></label>
          <label>{ui("Not durumu","Note status")}<select disabled={busy} value={draft.library.lifecycle} onChange={e=>lifecycle(e.target.value as Note['library']['lifecycle'])}>
            {Object.entries(statusLabels).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
        </div>}
        {grid?<CustomGrid grid={grid} change={updateGrid} notes={notes} open={async id=>{if(await abandon())open(id)}}/>:mode==='blocks'?<BlockEditor owner={owner} body={draft.body} change={change} warn={setError}/>:<WritingSurface owner={owner} body={draft.body} mode={mode} change={change} warn={setError}/>}
        <footer className="note-footer"><span>{grid?(20000-size).toLocaleString("tr-TR")+ui(" karakter kaldı"," characters left"):words+" kelime"} · {size.toLocaleString('tr-TR')} / 20.000</span>
          <span>{manual||properties||error?'Ctrl+S ile kaydet':ui("Otomatik kayıt açık","Autosave on")}</span></footer>
        {!!record.history?.length&&<details className="notes-versions" ref={history}>
          <summary>{ui("Sürüm geçmişi ·","Version history ·")} {record.history.length}</summary>
          <select aria-label={ui("Geçmiş sürüm","Previous version")} value={version} onChange={e=>setVersion(e.target.value)}>
            <option value="">{ui("Sürüm seç","Select version")}</option>{record.history.map(h=><option key={h.id} value={h.id}>{h.version} · {new Date(h.at).toLocaleString('tr-TR')} · {h.payload.title}</option>)}
          </select>
          {historical&&<><h4>{historical.payload.title}</h4><pre>{exportNote(historical.payload).body}</pre>
            <button type="button" className="secondary-button" disabled={busy} onClick={restoreVersion}>{ui("Bu sürümü taslağa al","Load version as draft")}</button></>}
        </details>}
      </div>
    </form>
    {!!record.digest&&<details className="note-files" onToggle={e=>{if(e.currentTarget.open)setAttachments(true)}}>
      <summary><Paperclip size={14}/> {ui("Dosya ekleri","Attachments")}</summary>
      {attachments&&<FileBoard owner={owner} noteId={record.id}/>}
    </details>}
    {printing&&<PrintNote owner={owner} note={exportNote(payload)} close={()=>print(false)}/>}
  </article>
}
