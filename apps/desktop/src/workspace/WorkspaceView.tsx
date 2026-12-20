import {dateLocale,ui} from '../ui/language';
import {ProjectHub} from './ProjectHub';
import {remember} from '../search/library';
import {confirmAction} from '../ui/Interactions';
import {NotesBoard} from '../notes/NotesBoard';
import {WorkBoard} from '../work/WorkBoard';
import {WorkEditor} from '../work/WorkEditor';
import {lifecycle} from '../work/client';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { FolderKanban, Plus, Search, StickyNote, Trash2 } from 'lucide-react';
import { loginStore } from '../identity/login';
import { loginSettings } from '../identity/config';
import { projectProgress, type ProjectProgress, type TaskOwner } from '../tasks/client';
import { getEntry, createEntry, deleteEntry, listEntries, saveEntry, type Entry, type EntryDraft, type EntryKind } from './client';
import { NotePreview } from './NotePreview';
import { ProjectTasks } from './ProjectTasks';

const blank = (): EntryDraft => ({ title: '', body: '', state: 'active', pinned: false });
const fromEntry = (entry: Entry): EntryDraft => ({ title: entry.title, body: entry.body, state: entry.state, pinned: entry.pinned });
const hasWorkDraft=()=>!!document.querySelector('.work-editor[data-workspace-dirty="true"]');
const message = (error: unknown) => error instanceof Error ? error.message : ui("İşlem tamamlanamadı. Tekrar dene.","Could not complete the action. Try again.");

export function WorkspaceView({ noteView, kind, onAccount, onTasks, onOpenTask, startNew = false, initialId = '' }: { noteView?:string; kind: EntryKind; startNew?: boolean; initialId?: string; onAccount: () => void; onOpenTask: (taskId:string)=>void; onTasks: (projectId: string) => void }) {
  const session = useSyncExternalStore(loginStore.subscribe, loginStore.getSnapshot);
  const name = kind === 'note' ? 'Notlarını' : 'Projelerini';
  if (!globalThis.window?.__TAURI__) return <section className="empty-state"><h2>{name} Windows uygulamasında.</h2><p>Tarayıcı önizlemesi kayıt tutmaz.</p></section>;
  if (session.phase !== 'signedIn' || session.expiresAt <= Date.now() || loginSettings.kind !== 'ready')
    return <section className="empty-state"><h2>{name} görmek için giriş yap.</h2><p>Kayıtlar bu cihazda ve hesabına ayrılmış alanda tutulur.</p><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section>;
  const owner = { projectRef: new URL(loginSettings.config.url).hostname.split('.')[0], userId: session.userId.toLowerCase() };
  if(kind==='note')return <NotesBoard view={noteView} key={`${owner.projectRef}:${owner.userId}`} owner={owner} startNew={startNew} initialId={initialId}/>;
  return <EntryBoard key={`${owner.projectRef}:${owner.userId}:${kind}`} kind={kind} owner={owner} onTasks={onTasks} onOpenTask={onOpenTask} startNew={startNew} initialId={initialId} />;
}

function EntryBoard({ kind, owner, onTasks, onOpenTask, startNew, initialId }: { kind: EntryKind; owner: TaskOwner; startNew: boolean; initialId: string; onOpenTask: (taskId:string)=>void; onTasks: (projectId: string) => void }) {
  const notes = kind === 'note';
  const [revision,setRevision]=useState(0);
  const [portfolio,setPortfolio]=useState(false);
  const [items, setItems] = useState<Entry[]>([]);
  const [search, setSearch] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [editing, setEditing] = useState<Entry | 'new' | null>(startNew ? 'new' : null);
  useEffect(()=>{if(editing)window.scrollTo(0,0)},[editing==='new'?'new':editing?.id]);
  const [draft, setDraft] = useState<EntryDraft>(blank);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [targetError,setTargetError]=useState('');
  const [notice, setNotice] = useState('');
  const [progress, setProgress] = useState<Record<string, ProjectProgress>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [preview, setPreview] = useState(false);
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('updated');
  const request = useRef(0);
  const newId = useRef<string | null>(null);
  if (startNew && editing === 'new' && !newId.current) newId.current = crypto.randomUUID().replaceAll('-', '');
  const base = editing === 'new' ? blank() : editing ? fromEntry(editing) : null;
  const dirty = !!base && (draft.title !== base.title || draft.body !== base.body || draft.state !== base.state || draft.pinned !== base.pinned);

  useEffect(()=>{if(!initialId)return;let active=true;setBusy(true);setTargetError('');getEntry(owner,kind,initialId).then(entry=>{if(active){setEditing(entry);setDraft(fromEntry(entry));}}).catch(failure=>{if(active)setTargetError(message(failure));}).finally(()=>{if(active)setBusy(false)});return()=>{active=false}},[owner.projectRef,owner.userId,kind,initialId]);
  async function load(query = search, append = false) {
    const attempt = ++request.current;
    setLoading(true); setError('');
    try {
      const today=new Date(); const todayIso=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
      const [page,stats] = await Promise.all([listEntries(owner, kind, query.trim(), append ? items.length : 0, filter, sort),notes?Promise.resolve([]):projectProgress(owner,todayIso)]);
      if (attempt !== request.current) return;
      setItems(previous => append ? [...previous, ...page.items.filter(item => !previous.some(old => old.id === item.id))] : page.items);
      setHasMore(page.hasMore);
      if(!notes)setProgress(Object.fromEntries(stats.map(item=>[item.projectId,item])));
    } catch (failure) { if (attempt === request.current) setError(message(failure)); }
    finally { if (attempt === request.current) setLoading(false); }
  }
  useEffect(() => {
    const timer = setTimeout(() => void load(search, false), 250);
    return () => { clearTimeout(timer); ++request.current; };
  }, [kind, owner.projectRef, owner.userId, search, filter, sort]);
  function open(entry: Entry | 'new') {
    if(busy)return;
    if (dirty||hasWorkDraft()) { setError(ui("Önce açık kaydı kaydet veya vazgeç.","Save or discard the current item first.")); return; }
    if(entry!=='new')remember(owner,kind,entry.id);
    setEditing(entry); setDraft(entry === 'new' ? blank() : fromEntry(entry)); setPreview(false);
    setConfirmDelete(false); setError(''); setNotice('');
    if (entry === 'new') newId.current = crypto.randomUUID().replaceAll('-', '');
  }
  function duplicate() {
    if(busy||!editing||editing==='new')return;
    if(dirty){setError('Kopyalamadan önce değişikliklerini kaydet veya vazgeç.');return;}
    const copy={...fromEntry(editing),title:(editing.title+' — Kopya').slice(0,200),state:'active' as const,pinned:false};
    newId.current=crypto.randomUUID().replaceAll('-','');setEditing('new');setDraft(copy);setConfirmDelete(false);setPreview(false);setNotice(notes?'Not kopyası hazır. Kaydet ile oluştur.':'Proje açıklaması kopyalandı. Bağlı görevler kopyalanmaz; Kaydet ile oluştur.');
  }
  function formatLines(prefix:string){
    const input=document.getElementById('workspace-body') as HTMLTextAreaElement|null;if(!input||busy)return;
    const start=input.selectionStart===0?0:draft.body.lastIndexOf('\n',input.selectionStart-1)+1;
    const endIndex=draft.body.indexOf('\n',input.selectionEnd);const end=endIndex<0?draft.body.length:endIndex;
    const changed=draft.body.slice(0,start)+draft.body.slice(start,end).split('\n').map(line=>prefix+line).join('\n')+draft.body.slice(end);
    if(changed.length>20000){setError(ui("İçerik 20.000 karakter sınırını aşıyor.","Content exceeds 20,000 characters."));return;}
    setDraft({...draft,body:changed});requestAnimationFrame(()=>{input.focus();input.setSelectionRange(start,end+changed.length-draft.body.length)});
  }
  function toggleCheck(index:number){if(busy)return;setDraft(old=>{const lines=old.body.split('\n');if(!/^[-*] \[[ xX]\] /.test(lines[index]??''))return old;lines[index]=lines[index].slice(0,3)+(/[xX]/.test(lines[index][3])?' ':'x')+lines[index].slice(4);return {...old,body:lines.join('\n')}})}
  function formatInline(marker:string){
    const input=document.getElementById('workspace-body') as HTMLTextAreaElement|null;if(!input||busy)return;
    const start=input.selectionStart,end=input.selectionEnd;const selected=draft.body.slice(start,end)||'metin';
    const body=draft.body.slice(0,start)+marker+selected+marker+draft.body.slice(end);
    if(body.length>20000){setError(ui("İçerik 20.000 karakter sınırını aşıyor.","Content exceeds 20,000 characters."));return;}
    setDraft({...draft,body});requestAnimationFrame(()=>{input.focus();input.setSelectionRange(start+marker.length,start+marker.length+selected.length)});
  }
  function discard() { setEditing(null); setDraft(blank()); setConfirmDelete(false); setPreview(false); setError(''); newId.current = null; }
  function template(name: string) {
    if (dirty || busy || hasWorkDraft()) { setError(ui("Önce açık kaydı kaydet veya vazgeç.","Save or discard the current item first.")); return; }
    open('new');
    const templates: Record<string, EntryDraft> = {
      daily: { ...blank(), title: ui("Günlük plan","Daily plan"), body: '# Bugün\n- [ ] Öncelikli iş\n- [ ] İkinci iş\n\n## Günün notları\n\n## Gün sonunda\n' },
      meeting: { ...blank(), title: 'Toplantı notu', body: '# Gündem\n- \n\n## Kararlar\n- \n\n## Yapılacaklar\n- [ ] \n' },
      study:{...blank(),title:ui("Öğrenme planı","Study plan"),body:'# Hedef\n\n## Kaynaklar\n\n## Haftalık plan\n- [ ] Konuları seç\n- [ ] Alıştırma yap\n- [ ] Tekrar et'},
      event:{...blank(),title:ui("Etkinlik","Event"),body:'# Yer ve tarih\n\n## Katılımcılar\n\n## Hazırlık\n- [ ] Bütçe belirle\n- [ ] Davet gönder\n- [ ] Rezervasyon yap'},
      project: { ...blank(), title: 'Yeni proje planı', body: '# Amaç\n\n## Kapsam\n\n## Aşamalar\n- [ ] Hazırlık\n- [ ] Uygulama\n- [ ] Değerlendirme\n' },
    };
    setDraft(templates[name]);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !editing) return;
    const title = draft.title.trim();
    if (!title || [...title].length > 200 || /[\u0000-\u001f\u007f-\u009f]/.test(title)
      || [...draft.body].length > 20000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(draft.body)) {
      setError('Başlık 1–200, içerik en çok 20.000 karakter olmalı.'); return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      const payload = { ...draft, title };
      const saved = editing === 'new'
        ? await createEntry(owner, kind, newId.current!, payload)
        : await saveEntry(owner, editing, payload);
      setItems(previous => [saved, ...previous.filter(item => item.id !== saved.id)]);
      setEditing(saved); setDraft(fromEntry(saved)); newId.current = null;
      setNotice(notes ? 'Not kaydedildi.' : 'Proje kaydedildi.');
      await load();
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!editing || editing === 'new' || busy || !confirmDelete) return;
    setBusy(true); setError('');
    try {
      if(notes)await deleteEntry(owner,editing);else await lifecycle(owner,'project',editing.id,'trashed');
      setItems(previous => previous.filter(item => item.id !== editing.id));
      setNotice(notes ? 'Not silindi.' : 'Proje çöp kutusuna taşındı. Portföy ekranından geri getirebilirsin.');
      setEditing(null); setDraft(blank()); setConfirmDelete(false);
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  const visible = items;
  return <section className="workspace-board" data-workspace-dirty={dirty} aria-label={notes ? 'Notlar çalışma alanı' : 'Projeler çalışma alanı'} onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); event.currentTarget.querySelector<HTMLFormElement>('form.workspace-editor')?.requestSubmit(); } }}>
    <div className="library-actions">
      <button className="primary-button" disabled={busy} onClick={() => {open('new');setPortfolio(false)}}><Plus size={16} /> {notes ? ui("Yeni not","New note") : 'Yeni proje'}</button>
      {notes ? <><button className="text-button" disabled={busy} onClick={()=>template('daily')}>{ui("Günlük plan","Daily plan")}</button><button className="text-button" disabled={busy} onClick={()=>template('meeting')}>Toplantı</button></>
       : <select aria-label="Proje şablonu" value="" disabled={busy} onChange={e=>{template(e.target.value);setPortfolio(false)}}><option value="" disabled>Şablonla başla</option><option value="project">Proje planı</option><option value="event">{ui("Etkinlik","Event")}</option><option value="study">{ui("Öğrenme planı","Study plan")}</option></select>}
    </div>
    {targetError&&<p className="workspace-error" role="alert">{targetError}</p>}
    {notice && <p className="workspace-notice" role="status">{notice}</p>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {!notes&&<div className="work-tabs"><button className="secondary-button" aria-pressed={!portfolio&&!editing} disabled={busy} onClick={async ()=>{if((!dirty&&!hasWorkDraft())||await confirmAction(ui("Kaydedilmemiş değişikliklerden vazgeçilsin mi?","Discard unsaved changes?"),ui("Kaydetmeden devam et","Continue without saving"))){discard();setPortfolio(false)}}}>Proje listesi</button><button className="secondary-button" aria-pressed={portfolio} onClick={()=>{if(!dirty&&!hasWorkDraft())setPortfolio(true);else setError(ui("Önce açık kaydı kaydet veya vazgeç.","Save or discard the current item first."))}}>Portföy · Arşiv · Çöp kutusu</button></div>}
    {!notes&&portfolio?<WorkBoard owner={owner} kind="project" onOpen={id=>{if(hasWorkDraft()){setError('Önce ayrıntıları kaydet veya vazgeç.');return;}void getEntry(owner,'project',id).then(entry=>{open(entry);setPortfolio(false)}).catch(e=>setError(message(e)))}}/>:<div className="workspace-columns">
      <div className="workspace-list-panel" hidden={!!editing}>
        <label className="workspace-search"><Search size={17} /><span className="sr-only">{notes ? ui("Notlarda ara","Search notes") : ui("Projelerde ara","Search projects")}</span><input aria-label={notes ? ui("Notlarda ara","Search notes") : ui("Projelerde ara","Search projects")} value={search} maxLength={100} placeholder={notes ? ui("Notlarda ara","Search notes") : ui("Projelerde ara","Search projects")} onChange={event => setSearch(event.target.value)} /></label>
        <details className="list-options"><summary>{ui("Filtrele ve sırala","Filter and sort")}{filter!=='all'||sort!=='updated'?' · Etkin':''}</summary>
        <div className="notes-filters"><label>Göster<select aria-label="Kayıt filtresi" value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">{ui("Tümü","All")}</option>{notes?<option value="pinned">{ui("Sabit notlar","Pinned notes")}</option>:<><option value="active">{ui("Aktif","Active")}</option><option value="paused">{ui("Beklemede","Pending")}</option><option value="done">{ui("Tamamlanan","Completed")}</option></>}</select></label>
        <label>{ui("Sırala","Sort")}<select aria-label="Kayıt sıralaması" value={sort} onChange={event=>setSort(event.target.value)}><option value="updated">Son güncellenen / sabit</option><option value="created">Yeni oluşturulan</option><option value="title">Ada göre</option></select></label></div></details>
        <div className="workspace-list-head"><span>{loading ? ui("Yükleniyor…","Loading…") : `${items.length} ${notes ? 'not' : 'proje'}`}</span><button className="text-button" onClick={() => void load()} disabled={loading}>{ui("Yenile","Refresh")}</button></div>
        <div className="workspace-list" role="list">
          {visible.map(entry => <div role="listitem" key={entry.id}><button className={`workspace-item ${editing !== 'new' && editing?.id === entry.id ? 'selected' : ''}`} onClick={() => open(entry)}>
            <span className="workspace-item-icon">{notes ? <StickyNote size={17} /> : <FolderKanban size={17} />}</span>
            <span className="workspace-item-copy"><strong>{entry.title}</strong><small>{entry.body.trim().slice(0, 90) || (notes ? 'Boş not' : 'Açıklama yok')}</small>{!notes&&progress[entry.id]&&<span className="project-mini-progress"><i style={{width:`${Math.round(progress[entry.id].completed/progress[entry.id].total*100)}%`}}/></span>}<em>{new Date(entry.updatedAt).toLocaleDateString(dateLocale)}{!notes ? ` · ${entry.state === 'active' ? ui("Aktif","Active") : entry.state === 'paused' ? ui("Beklemede","Pending") : ui("Tamamlandı","Completed")}${progress[entry.id]?` · ${progress[entry.id].completed}/${progress[entry.id].total} görev`:''}` : ''}</em></span>
            {entry.pinned && <span className="workspace-pin">{ui("Sabit","Pinned")}</span>}
          </button></div>)}
          {!loading && !items.length && <div className="workspace-list-empty">{search ? ui("Aramana uygun kayıt yok.","No search results.") : notes ? 'İlk notunu oluştur.' : 'İlk projeni oluştur.'}</div>}
          {!loading && items.length>0 && !visible.length && <div className="workspace-list-empty">{ui("Bu filtrede kayıt yok.","No items match this filter.")}{hasMore?' Diğer kayıtları yükleyebilirsin.':''}</div>}
        </div>
        {hasMore && <button className="text-button workspace-more" disabled={loading} onClick={() => void load(search, true)}>{ui("Daha fazla göster","Show more")}</button>}
      </div>
      <div className="workspace-editor-panel" hidden={!editing}>
        {!editing ? null
          : <form onSubmit={save} className="workspace-editor">
            <div className="workspace-editor-head"><span>{editing === 'new' ? notes ? 'YENİ NOT' : 'YENİ PROJE' : `SON GÜNCELLEME · ${new Date(editing.updatedAt).toLocaleString('tr-TR')}`}{dirty ? ' · KAYDEDİLMEDİ' : ''}</span><button type="button" className="text-button" disabled={busy} onClick={async ()=>{if((!dirty&&!hasWorkDraft())||await confirmAction(ui("Kaydedilmemiş değişiklikler silinsin mi?","Discard unsaved changes?"),ui("Kaydetmeden devam et","Continue without saving")))discard()}}>{dirty ? ui("Vazgeç","Cancel") : ui("Kapat","Close")}</button></div>
            <div className="workspace-quick-links">{editing!=='new'&&<button type="button" className="secondary-button" disabled={busy} onClick={duplicate}>{ui("Kopyasını oluştur","Duplicate")}</button>}</div><label htmlFor="workspace-title">{notes ? ui("Not başlığı","Note title") : 'Proje adı'}</label>
            <input id="workspace-title" autoFocus value={draft.title} maxLength={200} disabled={busy} placeholder={notes ? 'Başlıksız not' : 'Projene bir ad ver'} onChange={event => setDraft({ ...draft, title: event.target.value })} />
            <div className="workspace-body-heading"><label htmlFor="workspace-body">{notes ? ui("İçerik","Content") : ui("Açıklama","Description")}</label>{notes&&<button type="button" className="text-button" aria-pressed={preview} onClick={()=>setPreview(value=>!value)}>{preview?ui("Düzenle","Edit"):ui("Önizle","Preview")}</button>}</div>
            {notes&&!preview&&<div className="note-tools" role="group" aria-label={ui("Not biçimlendirme","Note formatting")}><button type="button" disabled={busy} onClick={()=>formatInline('**')}>{ui("Kalın","Bold")}</button><button type="button" disabled={busy} onClick={()=>formatInline('*')}>{ui("İtalik","Italic")}</button><button type="button" disabled={busy} onClick={()=>formatInline('`')}>Kod</button><button type="button" disabled={busy} onClick={()=>formatLines('# ')}>{ui("Başlık","Title")}</button><button type="button" disabled={busy} onClick={()=>formatLines('## ')}>Alt başlık</button><button type="button" disabled={busy} onClick={()=>formatLines('- ')}>Madde</button><button type="button" disabled={busy} onClick={()=>formatLines('- [ ] ')}>Kontrol listesi</button></div>}
            {notes&&preview?<NotePreview body={draft.body} disabled={busy} onToggle={toggleCheck}/>:<textarea id="workspace-body" value={draft.body} maxLength={20000} disabled={busy} placeholder={notes ? 'Aklındakileri buraya yaz…' : 'Bu proje ne için?'} onChange={event => setDraft({ ...draft, body: event.target.value })} />}
            {notes&&<p className="note-count">{draft.body.trim() ? draft.body.trim().split(/\s+/).length : 0} kelime · {draft.body.length}/20.000 karakter · Başlık için #, madde için - kullanabilirsin.</p>}
            {!notes&&editing!=='new'&&<div className="project-progress-card"><div><strong>{progress[editing.id]?.total??0} {ui("görev","tasks")}</strong><span>{progress[editing.id]?.completed??0} {ui("tamamlandı ·","completed ·")} {progress[editing.id]?.overdue??0} {ui("geciken","overdue")}</span></div><span className="project-progress-value">{progress[editing.id]?.total?Math.round(progress[editing.id].completed/progress[editing.id].total*100):0}%</span><div className="project-progress-track"><i style={{width:`${progress[editing.id]?.total?Math.round(progress[editing.id].completed/progress[editing.id].total*100):0}%`}}/></div></div>}
            <div className="workspace-editor-options">{notes ? <label className="workspace-check"><input type="checkbox" checked={draft.pinned} disabled={busy} onChange={event => setDraft({ ...draft, pinned: event.target.checked })} /> Önemli not olarak sabitle</label>
              : <label>{ui("Durum","Status")} <select value={draft.state} disabled={busy} onChange={event => setDraft({ ...draft, state: event.target.value as EntryDraft['state'] })}><option value="active">{ui("Aktif","Active")}</option><option value="paused">{ui("Beklemede","Pending")}</option><option value="done">{ui("Tamamlandı","Completed")}</option></select></label>}</div>
            <div className="workspace-editor-actions">{editing !== 'new' && <button className="text-button workspace-delete" type="button" disabled={busy} onClick={() => setConfirmDelete(true)}><Trash2 size={15} /> {ui("Sil","Delete")}</button>}
              <button className="primary-button" type="submit" disabled={busy || !draft.title.trim()}>{busy ? 'Kaydediliyor…' : ui("Kaydet","Save")}</button></div>
            {!notes&&editing!=='new'&&<ProjectTasks key={editing.id} owner={owner} projectId={editing.id} onTasks={()=>onTasks(editing.id)} onOpenTask={onOpenTask}/>}
            {confirmDelete && editing !== 'new' && <div className="workspace-confirm"><p><strong>{editing.title}</strong> {notes?'kalıcı olarak silinsin mi?':'çöp kutusuna taşınsın mı? Bağlı görevler korunur.'}</p><div><button type="button" className="secondary-button" disabled={busy} onClick={() => setConfirmDelete(false)}>{ui("İptal","Cancel")}</button><button type="button" className="primary-button" disabled={busy} onClick={() => void remove()}>{ui("Evet, sil","Yes, delete")}</button></div></div>}
          </form>}
        {!notes&&editing&&editing!=='new'&&<><ProjectHub key={editing.id} owner={owner} id={editing.id} blocked={dirty||busy} refresh={()=>setRevision(n=>n+1)}/><WorkEditor key={editing.id+revision} owner={owner} kind="project" id={editing.id} onSaved={()=>void load()}/></>}
      </div>
    </div>}
  </section>;
}
