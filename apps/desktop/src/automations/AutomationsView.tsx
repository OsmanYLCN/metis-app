import {ui} from '../ui/language';
import {remember} from '../search/library';
import {RuleEditor} from './RuleEditor';
import {templates,triggers} from './client';
import './automations.css';
import {confirmAction} from '../ui/Interactions';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {Workflow,Plus,History as HistoryIcon} from 'lucide-react';
import {loginStore} from '../identity/login';import {loginSettings} from '../identity/config';import type {TaskOwner} from '../tasks/client';
import {call,changed,template,actionName,outputRoute,type Rule,type RecordRule,type Page,type Report} from './client';
export function AutomationsView({onAccount,navigate,initialId=''}:{onAccount:()=>void;navigate:(s:string)=>void;initialId?:string}){const s=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);if(!window.__TAURI__||s.phase!=='signedIn'||s.expiresAt<=Date.now()||loginSettings.kind!=='ready')return <section className="empty-state"><Workflow size={30}/><h2>Otomasyonlarını yönetmek için giriş yap.</h2><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section>;const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:s.userId.toLowerCase()};return <AutomationsBoard key={owner.projectRef+owner.userId} owner={owner} navigate={navigate} initialId={initialId}/>}
export function AutomationsBoard({owner,navigate,initialId=''}:{owner:TaskOwner;navigate:(s:string)=>void;initialId?:string}){
 const [data,setData]=useState<Page|null>(null),[refresh,setRefresh]=useState(0),[offset,setOffset]=useState(0),[query,setQuery]=useState(''),[trash,setTrash]=useState(false),[selected,setSelected]=useState<RecordRule|null>(null),[draft,setDraft]=useState<Rule|null>(null),[preview,setPreview]=useState<Report|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[runtime,setRuntime]=useState('');
 const [status,setStatus]=useState(''),[historyRule,filterRule]=useState('');
 const editor=useRef<HTMLElement>(null);
 const lock=useRef(false),alive=useRef(true),initial=useRef('');const dirty=!!selected&&!!draft&&(!selected.digest||JSON.stringify(selected.payload)!==JSON.stringify(draft));
 useEffect(()=>{alive.current=true;const wake=()=>setRefresh(n=>n+1),report=(e:Event)=>setRuntime((e as CustomEvent<string>).detail);window.addEventListener('metis-automations-changed',wake);window.addEventListener('metis-workspace-updated',wake);window.addEventListener('metis-automation-runtime',report);return()=>{alive.current=false;window.removeEventListener('metis-automations-changed',wake);window.removeEventListener('metis-workspace-updated',wake);window.removeEventListener('metis-automation-runtime',report)}},[]);
 useEffect(()=>{let live=true;void call<Page>('automations_list',owner,{offset,status,rule:historyRule}).then(v=>{if(live){setData(v);if(initialId&&initial.current!==initialId){const r=v.rules.find(r=>r.id===initialId);if(r){setSelected(r);setDraft(structuredClone(r.payload));initial.current=initialId}}}}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[owner.projectRef,owner.userId,refresh,offset,initialId,status,historyRule]);
 useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(dirty){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 async function abandon(){return !dirty||await confirmAction('Kaydedilmemiş otomasyon değişikliklerinden vazgeçilsin mi?',ui("Kaydetmeden devam et","Continue without saving"))}
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await fn()}catch(e){if(alive.current)setError(e instanceof Error?e.message:ui("İşlem tamamlanamadı.","Could not complete the action."))}finally{lock.current=false;if(alive.current){setBusy(false);setRefresh(n=>n+1)}}}
 async function edit(r:RecordRule){if(!await abandon())return;if(r.digest)remember(owner,'automation',r.id);setSelected(r);setDraft(structuredClone(r.payload));setPreview(null);setNotice('');setError('');focusEditor()}
 async function create(n:number){if(!await abandon())return;const payload=template(n);setSelected({id:crypto.randomUUID().replaceAll('-',''),digest:'',payload});setDraft(payload);setPreview(null);setNotice('');setError('');focusEditor()}
 function focusEditor(){requestAnimationFrame(()=>editor.current?.scrollIntoView({block:'nearest'}))}
 function clean(d:Rule){return {...d,title:d.title.trim(),actionTitle:d.actionTitle.trim(),timeZone:d.timeZone.trim()}}
 function copy(){
   if(!draft)return;
   const payload={...draft,enabled:false,lifecycle:'active' as const,title:(draft.title+' · Kopya').slice(0,200)};
   setSelected({id:crypto.randomUUID().replaceAll('-',''),digest:'',payload});setDraft(payload);setPreview(null);setNotice('');
 }
 async function save(){
   if(!selected||!draft)return;
   await run(async()=>{
     const r=await call<RecordRule>('automations_save',owner,{id:selected.id,digest:selected.digest,payload:clean(draft)});
     if(alive.current){setSelected(r);setDraft(structuredClone(r.payload));setTrash(r.payload.lifecycle==='trashed');setPreview(null);setNotice('Kural kaydedildi.')}
     changed();
   });
 }
 async function execute(mode:'simulate'|'preview'|'run'){
   if(!selected||!draft||(mode!=='simulate'&&dirty))return;
   const ticket=mode==='run'?preview?.ticket:undefined;
   setPreview(null);
   await run(async()=>{
     const r=await call<Report>('automations_run',owner,{id:selected.id,digest:selected.digest,preview:mode!=='run',automatic:false,
       draft:mode==='simulate'?clean(draft):undefined,ticket});
     if(!alive.current)return;
     if(mode==='run'){
       setNotice(r.created+ui(" oluşturuldu · "," created · ")+r.existing+' mevcut · '+r.blocked+' kontrol bekliyor.');
       setOffset(0);changed();window.dispatchEvent(new Event('metis-workspace-updated'));
     }else setPreview(r);
   });
 }
 const rules=data?.rules.filter(r=>(r.payload.lifecycle==='trashed')===trash&&
   (r.payload.title+' '+triggers[r.payload.trigger]).toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')))??[];
 return <section className="automations-board" data-workspace-dirty={dirty}>
   <div className="workspace-toolbar">
     <div><h2>{ui("Otomasyonlar","Automations")}</h2><p>Bir şablon seç, koşulu dene ve hazır olduğunda etkinleştir.</p></div>
     <button className="primary-button" disabled={busy} onClick={()=>create(0)}><Plus size={16}/> {ui("Yeni kural","New rule")}</button>
   </div>
   <div className="automation-consent">
     <label className="workspace-check"><input type="checkbox" disabled={busy||!data} checked={data?.automatic??false}
       onChange={e=>{const enabled=e.target.checked;void run(async()=>{
         await call('automations_settings',owner,{enabled});setData(v=>v?{...v,automatic:enabled}:v);
         changed();window.dispatchEvent(new Event('metis-automation-settings'));
       })}}/> Bu cihazda otomatik çalıştır</label>
     <small>Metis açıkken etkin kurallar her dakika denetlenir. Tek bir cihazda açman yeterli.</small>
     {runtime&&<p role="status">{runtime}</p>}
   </div>
   <div className="automation-templates">{templates.map((title,n)=>
     <button className="text-button" disabled={busy} key={title} aria-label={title+' şablonu'} onClick={()=>create(n)}>{title}</button>)}</div>
   <div className="automation-layout">
     <aside className="automation-library">
       <label>Kural ara<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
       <div className="work-actions"><label className="workspace-check"><input type="checkbox" checked={trash} onChange={e=>setTrash(e.target.checked)}/> {ui("Çöp kutusu","Trash")}</label>
         <small>{rules.length} kural</small></div>
       {rules.map(r=><button key={r.id} className={'automation-tile'+(selected?.id===r.id?' selected':'')} disabled={busy} onClick={()=>edit(r)}>
         <strong>{r.payload.title}</strong><small>{triggers[r.payload.trigger]}</small>
         <small>{r.payload.enabled?ui("Etkin","Enabled"):ui("Duraklatıldı","Paused")} · {r.payload.at} · {actionName(r.payload.action)}</small>
       </button>)}
     </aside>
     <article className="automation-editor" ref={editor}>
       {draft&&selected?<RuleEditor draft={draft} projects={data?.projects??[]} saved={!!selected.digest} busy={busy} dirty={dirty} preview={preview}
         change={value=>{setPreview(null);setDraft(value);setNotice('');setError('')}} save={save} copy={copy} execute={execute}
         close={async()=>{if(await abandon()){setSelected(null);setDraft(null);setPreview(null)}}}/>:
         <div className="workspace-editor-empty"><Workflow size={30}/><h3>Bir kural veya şablon seç</h3><p>Yeni kurallar duraklatılmış olarak başlar.</p></div>}
       {error&&<p role="alert" className="workspace-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
     </article>
   </div>
   <section className="automation-history">
     <div className="section-heading"><h3><HistoryIcon size={17}/> {ui("Çalışma geçmişi","Run history")}</h3><button className="text-button" disabled={busy} onClick={()=>setRefresh(n=>n+1)}>{ui("Yenile","Refresh")}</button></div>
     <div className="work-actions">
       <select aria-label="Geçmişi kurala göre filtrele" value={historyRule} onChange={e=>{filterRule(e.target.value);setOffset(0)}}>
         <option value="">Tüm kurallar</option>{data?.rules.map(r=><option value={r.id} key={r.id}>{r.payload.title}</option>)}
       </select>
       <select aria-label="Geçmişi sonuca göre filtrele" value={status} onChange={e=>{setStatus(e.target.value);setOffset(0)}}>
         <option value="">Tüm sonuçlar</option><option value="blocked">Kontrol bekleyenler</option><option value="done">{ui("Tamamlananlar","Completed")}</option><option value="existing">{ui("Zaten mevcut","Already exists")}</option>
       </select>
     </div>
     {data?.history.map(h=>{
       const rule=data.rules.find(r=>r.id===h.ruleId);
       return <article key={h.id}><div><strong>{h.title||rule?.payload.title}</strong>
         <small>{rule?.payload.title} · {new Date(h.at).toLocaleString('tr-TR')} · {h.status==='blocked'?'Kontrol bekliyor':h.status==='existing'?ui("Zaten mevcut","Already exists"):ui("Tamamlandı","Completed")}</small>
         <p>{h.message}</p></div>
         <div className="work-actions"><button className="text-button" disabled={busy||!rule} onClick={()=>rule&&edit(rule)}>{h.status==='blocked'?'Kuralı incele':'Kuralı aç'}</button>
           {h.status!=='blocked'&&<button className="text-button" onClick={()=>navigate(outputRoute(h.outputKind,h.outputId))}>Sonucu aç</button>}
         </div>
       </article>
     })}
     {!data?.history.length&&<p>Bu görünümde çalışma kaydı yok.</p>}
     <div className="work-actions"><button className="text-button" disabled={!offset||busy} onClick={()=>setOffset(v=>Math.max(0,v-50))}>{ui("Önceki","Previous")}</button>
       <button className="text-button" disabled={!data?.hasMore||busy} onClick={()=>setOffset(v=>v+50)}>{ui("Sonraki","Next")}</button></div>
   </section>
 </section>
}
