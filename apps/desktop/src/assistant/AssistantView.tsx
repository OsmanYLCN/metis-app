import {ui} from '../ui/language';
import {Search} from 'lucide-react';
import {device,providers} from './device';
import {categories,recipes,summary,search,interpret} from './tools';
import './assistant.css';
import {confirmAction} from '../ui/Interactions';
import {historyIndex,preferences,readSegment} from './preferences';
import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
import {Sparkles,Plus,ArrowUp,Square,Copy,X} from 'lucide-react';
import {loginStore} from '../identity/login';import {loginSettings} from '../identity/config';import type {TaskOwner} from '../tasks/client';
import {call,id,status,answer,label,route,type Ref,type Context,type Turn,type Thread,type Action} from './client';
export function AssistantView({onAccount,navigate,initialId=""}:{initialId?:string;onAccount:()=>void;navigate:(s:string)=>void}){
 const s=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
 if(!window.__TAURI__||s.phase!=='signedIn'||s.expiresAt<=Date.now()||loginSettings.kind!=='ready')return <section className="empty-state"><Sparkles size={32}/><h2>{ui("Asistan alanın için giriş yap.","Sign in to use the assistant.")}</h2><p>{ui("Sohbetlerin bu cihazdaki hesabında saklanır.","Chats are saved under your account on this device.")}</p><button className="primary-button" onClick={onAccount}>{ui("Hesabıma git","My account")}</button></section>;
 const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:s.userId.toLowerCase()};return <AssistantBoard key={owner.projectRef+owner.userId} owner={owner} navigate={navigate} initialId={initialId}/>;
}
export function AssistantBoard({owner,navigate,initialId=""}:{initialId?:string;owner:TaskOwner;navigate:(s:string)=>void}){
 const [options]=useState(()=>preferences(owner));
 const {provider,withHistory,includeArchived,allow}=options;
 const allowed=categories.filter(k=>allow.includes(k));
 const model=provider==='personal'||provider==='ollama'?options[provider]:'';
 const [lookup,setLookup]=useState(''),[finding,setFinding]=useState(false);
 const [hideHistory,hide]=useState(options.hideHistory&&!initialId);
 const [newIds]=useState(()=>new Set<string>());
 const [segments,setSegments]=useState<Thread[]>([]);
 const [older,setOlder]=useState<string[]>([]);
 const [loading,setLoading]=useState(true),[loadError,setLoadError]=useState('');
 const [prompt,setPrompt]=useState(''),[refresh,setRefresh]=useState(0);
 const [attaching,setAttaching]=useState(false),[review,setReview]=useState(false);
 const [pending,setPending]=useState('');
 const [refs,setRefs]=useState<Ref[]>([]),[context,setContext]=useState<{items:Context[];digest:string}|null>(null);
 const [query,setQuery]=useState(''),[kind,setKind]=useState<Ref['kind']>(allowed[0]??'task'),[results,setResults]=useState<Context[]>([]),[searchOffset,setSearchOffset]=useState(0),[searchMore,setSearchMore]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const lock=useRef(false),alive=useRef(true),request=useRef<AbortController|null>(null);
 const input=useRef<HTMLTextAreaElement>(null),feed=useRef<HTMLDivElement>(null);
 const [actionDraft,setActionDraft]=useState<{segment:string;turnId:string;kind:'task'|'note';title:string;body:string;consent:boolean}|null>(null);
 const thread=segments.find(s=>!s.payload.archived);
 const previous=withHistory?thread?.payload.turns.filter(t=>t.state==='done').slice(-3)??[]:[];
 const dirty=!!actionDraft||!!prompt.trim()||busy;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current?.abort()}},[]);
 useEffect(()=>{
   let live=true;
   setLoading(true);setLoadError('');setReview(false);
   async function load(){
     const ids=await historyIndex(owner);
     const archived=includeArchived?await historyIndex(owner,true):[];
     const all=[...ids,...archived];
     const visible=all.slice(0,2);
     if(archived.length&&!visible.includes(archived[0]))visible.push(archived[0]);
     if(initialId&&!visible.includes(initialId))visible.push(initialId);
     const rows=await Promise.all(visible.map(key=>readSegment(owner,key)));
     if(!live)return;
     setSegments(rows);setOlder(all.filter(key=>!visible.includes(key)));setLoading(false);
     requestAnimationFrame(()=>{
       const target=initialId&&feed.current?.querySelector('[data-segment="'+initialId+'"]');
       if(target)target.scrollIntoView({block:'start'});
       else scrollDown();
       input.current?.focus({preventScroll:true});
     });
   }
   void load().catch(e=>{if(live){setLoadError(e.message);setLoading(false)}});
   return ()=>{live=false};
 },[owner.projectRef,owner.userId,initialId,refresh,includeArchived]);
 function scrollDown(){if(feed.current)feed.current.scrollTop=feed.current.scrollHeight}
 function updateSegment(value:Thread){
   setSegments(all=>all.some(t=>t.id===value.id)?all.map(t=>t.id===value.id?value:t):[value,...all]);
   window.dispatchEvent(new Event('metis-assistant-saved'));
 }
 async function loadOlder(){
   const first=feed.current?.querySelector<HTMLElement>('[data-segment]');
   const top=first?.getBoundingClientRect().top;
   await run(async()=>{
     const row=await readSegment(owner,older[0]);
     if(!alive.current)return;
     setSegments(all=>[...all,row]);setOlder(ids=>ids.slice(1));
     requestAnimationFrame(()=>{
       if(feed.current&&first&&top!==undefined)feed.current.scrollTop+=first.getBoundingClientRect().top-top;
     });
   });
 }
 useEffect(()=>{
   let live=true;setContext(null);setReview(false);
   void call<{items:Context[];digest:string}>('assistant_context',owner,{refs})
     .then(v=>{if(live){setContext(v);setError('')}}).catch(e=>{if(live)setError(refs.some(r=>r.kind==='file')?ui("Ek okunamadı. Dosyalar bölümünde belgenin aranabilir metnini çıkarıp tekrar dene.","Could not read attachment. Extract searchable text in Files and try again."):e.message)});
   return()=>{live=false};
 },[owner.projectRef,owner.userId,refs]);
 useEffect(()=>{
   let live=true;setResults([]);setSearchMore(false);setLookup('');setFinding(false);
   if(!attaching||!query.trim())return;
   setFinding(true);
   const timer=setTimeout(()=>void search(owner,query,kind,allow,searchOffset)
    .then(v=>{if(live){setResults(v.items);setSearchMore(v.hasMore);if(!v.items.length)setLookup(ui("Eşleşen kayıt bulunamadı.","No matching records."))}})
    .catch(e=>{if(live)setLookup(e.message)}).finally(()=>{if(live)setFinding(false)}),250);
   return()=>{live=false;clearTimeout(timer)};
 },[owner.projectRef,owner.userId,query,kind,searchOffset,allow,attaching]);
 useLayoutEffect(()=>{
   if(input.current){
     input.current.style.height='auto';
     input.current.style.height=input.current.scrollHeight+'px';
   }
 },[prompt,actionDraft]);
 async function run(fn:()=>Promise<void>){
   if(lock.current)return;
   lock.current=true;setBusy(true);setError('');setNotice('');
   try{await fn()}catch(e){if(alive.current)setError(e instanceof Error?e.message:ui("İşlem tamamlanamadı.","Could not complete the action."))}
   finally{lock.current=false;if(alive.current){setBusy(false);setPending('')}}
 }
 async function complete(t:Thread,turn:Turn){
   const c=new AbortController();request.current=c;setPending(turn.id);
   try{
     const r=await answer(owner,turn,c.signal,t.id);
     if(!alive.current||c.signal.aborted)return;
     const updated=await call<Thread>('assistant_finish',owner,{id:t.id,request:turn.id,reply:r.text,model:r.model,input:r.inputTokens,output:r.outputTokens,truncated:r.truncated});
     if(alive.current){updateSegment(updated);requestAnimationFrame(()=>{scrollDown();input.current?.focus()})}
   }finally{request.current=null}
 }
 async function send(approved=false){
   if(!context||!prompt.trim()||loading||loadError||busy)return;
   if((provider==='ollama'||provider==='personal')&&!model){setError(ui("Önce Asistan ayarlarında bir model seç.","Choose a model in Assistant settings first."));return}
   if(provider==='personal'&&!/^[a-zA-Z0-9._-]{1,100}$/.test(model)){setError(ui("Model adını kontrol et.","Check the model name."));return}
   if(provider!=='demo'&&!approved){setAttaching(false);setReview(true);return}
   await run(async()=>{
     if(provider==='openai'){
       const c=new AbortController();request.current=c;
       try{
         const info=await status(owner,c.signal);
         if(!info.configured)throw new Error(ui("Model bağlı değil. Asistan ayarlarını kontrol et.","Model unavailable. Check Assistant settings."));
       }finally{request.current=null}
       if(!alive.current)return;
     }
     if(provider==='personal'&&!await device<boolean>(owner,'status'))throw Error(ui("Kişisel API anahtarını Asistan ayarlarında kaydet.","Save your personal API key in Assistant settings."));
     if(!alive.current)return;
     const t=await call<Thread>('assistant_begin',owner,{id:thread?.id??id(),digest:thread?.digest??'',request:id(),prompt,refs,contextDigest:context.digest,withHistory,provider:model?provider+':'+model:provider});
     if(!alive.current)return;
     newIds.add(t.payload.turns.at(-1)!.id);updateSegment(t);setPrompt('');setRefs([]);setQuery('');setReview(false);setAttaching(false);
     requestAnimationFrame(scrollDown);
     await complete(t,t.payload.turns.at(-1)!);
   });
 }
 function find(){
   setReview(false);setAttaching(true);setSearchOffset(0);setQuery(prompt.trim().slice(0,100));
 }
 function prepare(text:string,source?:Ref['kind']){
   const next=prompt.trim()?prompt.trim()+'\n\n'+text:text;
   if(next.length>4000){setError(ui("Özeti eklemek için mesajı kısalt.","Shorten the message to attach the summary."));return}
   setPrompt(next);setReview(false);setNotice('');setError('');
   if(source&&allow.includes(source)){setKind(source);setQuery('');setSearchOffset(0);setAttaching(true)}
   else{setAttaching(false);requestAnimationFrame(()=>input.current?.focus())}
 }
 async function include(k:'week'|'finance'){
   if(k==='finance'&&!await confirmAction(ui("Bu ayın gelir, gider ve kategori toplamları mesaj taslağına eklenecek. Gönderirsen tutarlar sohbet geçmişinde ve yerel yedekte saklanır.","Add this month’s income, expenses and category totals to the draft. If sent, amounts will be saved in chat history and local backups.")+(thread?.shared?ui(" Bu sohbet bulutla eşitleniyor."," This chat syncs to the cloud."):''),ui("Taslağa ekle","Add to draft")))return;
   await run(async()=>{const text=await summary(owner,k,allow);if(alive.current)prepare(text)});
 }
 async function applyDraft(){
   if(!actionDraft?.consent)return;
   const draft=actionDraft,source=segments.find(t=>t.id===draft.segment);
   if(!source)return;
   await run(async()=>{
     const result=await call<{thread:Thread;action:Action;replay:boolean}>('assistant_action',owner,{id:source.id,digest:source.digest,turn:draft.turnId,kind:draft.kind,title:draft.title.trim(),body:draft.body,consent:true});
     if(alive.current){
       updateSegment(result.thread);setActionDraft(null);
       window.dispatchEvent(new Event('metis-workspace-updated'));
       setNotice(result.replay?ui("Bu işlem daha önce tamamlandı.","Already completed."):label(draft.kind)+ui(" oluşturuldu."," created."));
     }
   });
 }
 async function draftFrom(segment:string,t:Turn,kind:'task'|'note'){
   if(actionDraft&&!await confirmAction(ui("Açık işlem taslağından vazgeçilsin mi?","Discard the current action draft?"),ui("Taslağı sil","Delete draft")))return;
   setAttaching(false);setReview(false);
   setActionDraft({segment,turnId:t.id,kind,title:Array.from(t.prompt.replace(/[\u0000-\u001f\u007f]/g,' ')).slice(0,200).join('').trim(),body:t.reply,consent:false});
 }
 const turns=segments.flatMap(segment=>segment.payload.turns.map(turn=>({segment,turn})))
   .filter(({turn})=>!hideHistory||newIds.has(turn.id))
   .sort((a,b)=>Date.parse(a.turn.at)-Date.parse(b.turn.at));
 const disabled=busy||loading||!!loadError;
 return <section className="assistant-board" data-workspace-dirty={dirty}>
   <div className="chat-feed" role="log" aria-label={ui("Mesaj geçmişi","Message history")} ref={feed}>
     {hideHistory&&segments.some(t=>t.payload.turns.some(r=>!newIds.has(r.id)))&&<button type="button" className="text-button chat-earlier" disabled={disabled} onClick={()=>{hide(false);requestAnimationFrame(scrollDown)}}>{ui("Geçmişi göster","Show history")}</button>}
     {!hideHistory&&older.length>0&&<button className="text-button chat-earlier" disabled={disabled} onClick={()=>void loadOlder()}>{ui("Önceki mesajları göster","Show earlier messages")}</button>}
     {loading?<p className="chat-wait">{ui("Geçmiş açılıyor…","Opening history…")}</p>:loadError?<p role="alert">{loadError} <button className="text-button" onClick={()=>setRefresh(n=>n+1)}>{ui("Tekrar dene","Try again")}</button></p>:
       !turns.length?<div className="chat-welcome">
         <Sparkles size={32} strokeWidth={1.45}/>
         <h3>{ui("Hoş geldin","Welcome")}</h3>
         <p>{ui("Bugün sana nasıl yardımcı olabilirim?","How can I help today?")}</p>
         <div className="ai-recipes">
           <button disabled={disabled} onClick={()=>prepare(recipes.plan,allow.includes('task')?'task':undefined)}>{ui("Günümü planla","Plan my day")}</button>
           <button disabled={disabled} onClick={()=>prepare(recipes.task)}>{ui("Görev hazırla","Prepare task")}</button>
           {allow.includes('note')&&<button disabled={disabled} onClick={()=>prepare(recipes.note,'note')}>{ui("Not özetle","Summarize note")}</button>}
         </div>
       </div>:turns.map(({segment,turn:t})=>
       <article className="chat-turn" data-segment={segment.id} key={segment.id+t.id}>
         <div className="chat-question"><p>{t.prompt}</p>
           {t.context.length>0&&<details><summary>{t.context.length} {ui("kayıt","items")}</summary>
             {t.context.map(c=><div key={c.kind+c.id}><button className="text-button" onClick={()=>navigate(route(c))}>{c.title}</button><pre>{c.text}</pre></div>)}
           </details>}
         </div>
         <div className="chat-answer">
           <small><Sparkles size={14}/> Metis{segment.payload.archived?ui(" · Arşiv"," · Archive"):''}{t.provider==='demo'?' · Demo':' · '+(t.model||providers[t.provider])} · {new Date(t.at).toLocaleString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small>
           {t.state==='done'?<>
             <p>{t.reply}</p>
             {t.truncated&&<small>{ui("Yanıt sınıra ulaştığı için eksik olabilir.","The response may be incomplete because it reached the limit.")}</small>}
             <div className="chat-tools">
               <button className="icon-button" title={ui("Yanıtı kopyala","Copy reply")} aria-label={ui("Yanıtı kopyala","Copy reply")} onClick={()=>void navigator.clipboard.writeText(t.reply).then(()=>setNotice(ui("Yanıt kopyalandı.","Response copied."))).catch(()=>setError(ui("Kopyalanamadı.","Could not copy.")))}><Copy size={15}/></button>
               {!segment.payload.archived&&(['task','note'] as const).map(k=><button key={k} className="text-button" disabled={busy||segment.payload.actions?.some(a=>a.turnId===t.id&&a.kind===k)} onClick={()=>draftFrom(segment.id,t,k)}>{k==='task'?ui("Göreve dönüştür","Turn into task"):ui("Nota dönüştür","Turn into note")}</button>)}
             </div>
             {segment.payload.actions?.filter(a=>a.turnId===t.id).map(a=><details className="assistant-action-receipt" key={a.kind}>
               <summary>{label(a.kind)} {ui("oluşturuldu ·","created ·")} {a.title}</summary><pre>{a.body}</pre>
               <button className="text-button" onClick={()=>navigate(route({kind:a.kind,id:a.targetId}))}>{ui("Oluşturulan kaydı aç","Open created item")}</button>
             </details>)}
           </>:pending===t.id?<p>{ui("Yanıt hazırlanıyor…","Preparing reply…")}</p>:<>
             <p>{ui("Yanıt henüz alınamadı. Mesajın kaydedildi.","No response yet. Your message was saved.")}</p>
             {t.provider==='personal'||t.provider==='ollama'?
               <button className="text-button" disabled={busy||!!prompt} onClick={()=>{setPrompt(t.prompt);setNotice(ui("Metni taslağa aldım. Ekleri tekrar seç. Önceki istek işlenmiş olabilir.","Text copied to draft. Select attachments again. The previous request may have been processed."))}}>{ui("Metni taslağa al","Copy text to draft")}</button>:
               <button className="text-button" disabled={busy} onClick={()=>void run(()=>complete(segment,t))}>{t.provider==='demo'?ui("Demo yanıtını tamamla","Complete demo response"):ui("Aynı isteğin sonucunu kontrol et","Check this request’s result")}</button>}
           </>}
         </div>
       </article>)}
   </div>
   <div className="chat-footer">
     {error&&<div role="alert" className="workspace-error">{error} <button className="text-button" disabled={busy} onClick={()=>{setRefs([...refs]);setRefresh(n=>n+1);setError('')}}>{ui("Yenile","Refresh")}</button></div>}
     {notice&&<small role="status">{notice}</small>}
 {actionDraft&&<form className="panel assistant-action-editor" onSubmit={e=>{e.preventDefault();void applyDraft();}}><h3>{actionDraft.kind==='task'?ui("Görev oluşturma önizlemesi","Task preview"):ui("Not oluşturma önizlemesi","Note preview")}</h3><p>{ui("Yalnızca aşağıdaki başlık ve içerikle yeni bir kayıt oluşturulur. Var olan kayıtlar değiştirilmez. Yanıttaki talimatlar çalıştırılmaz.","Creates a new item using only the title and content below. Existing items stay unchanged. Instructions in the response are never executed.")}</p><fieldset disabled={busy}><label>{ui("Oluşacak başlık","New title")}<input maxLength={200} required value={actionDraft.title} onChange={e=>setActionDraft({...actionDraft,title:e.target.value,consent:false})}/></label><label>{ui("Oluşacak içerik","New content")}<textarea rows={6} maxLength={6000} value={actionDraft.body} onChange={e=>setActionDraft({...actionDraft,body:e.target.value,consent:false})}/></label><label className="workspace-check"><input type="checkbox" checked={actionDraft.consent} onChange={e=>setActionDraft({...actionDraft,consent:e.target.checked})}/> {ui("İncelediğim başlık ve içerikle bu kaydın oluşturulmasını onaylıyorum.","I approve creating this item with the reviewed title and content.")}</label><div className="work-actions"><button className="primary-button" type="submit" disabled={!actionDraft.consent||!actionDraft.title.trim()}>{ui("Onayla ve oluştur","Confirm and create")}</button><button className="secondary-button" type="button" onClick={()=>setActionDraft(null)}>{ui("Vazgeç","Cancel")}</button></div></fieldset></form>}
     {!actionDraft&&<form className="chat-form" onSubmit={e=>{e.preventDefault();void send()}}>
       {attaching&&<div className="chat-options">
         <div className="ai-recipes">
           <button type="button" disabled={disabled} onClick={()=>prepare(recipes.plan,allow.includes('task')?'task':undefined)}>{ui("Günümü planla","Plan my day")}</button>
           <button type="button" disabled={disabled} onClick={()=>prepare(recipes.task)}>{ui("Görev hazırla","Prepare task")}</button>
           {allow.includes('note')&&<button type="button" disabled={disabled} onClick={()=>prepare(recipes.note,'note')}>{ui("Not özetle","Summarize note")}</button>}
           {allow.includes('file')&&<button type="button" disabled={disabled} onClick={()=>prepare(recipes.file,'file')}>{ui("Belge incele","Review document")}</button>}
           {allow.includes('week')&&<button type="button" disabled={disabled} onClick={()=>include('week')}>{ui("Haftayı değerlendir","Review week")}</button>}
           {allow.includes('finance')&&<button type="button" disabled={disabled} onClick={()=>include('finance')}>{ui("Finansı incele","Review finances")}</button>}
           <button type="button" disabled={disabled} onClick={()=>navigate('Settings:assistant')}>{ui("Erişim izinleri","Permissions")}</button>
         </div>
         {!!allowed.length&&<>
         <div className="assistant-search">
           <label>{ui("Kayıt türü","Item type")}<select disabled={disabled} value={kind} onChange={e=>{setKind(e.target.value as Ref['kind']);setSearchOffset(0)}}>
             {allowed.map(k=><option key={k} value={k}>{label(k)}</option>)}
           </select></label>
           <label>{ui("Kayıt ara","Find a record")}<input autoFocus type="search" maxLength={100} disabled={disabled} placeholder={ui("Örn. bu haftaki görevlerim","Example: tasks this week")} value={query} onChange={e=>{setQuery(e.target.value);setSearchOffset(0)}}/></label>
         </div>
         {query&&<small>{label(interpret(query,kind).kind)} · {finding?ui("Aranıyor…","Searching…"):lookup||ui("Eklemek için bir kayıt seç.","Choose an item to add.")}</small>}
         {interpret(query,kind).kind==='file'&&<small> {ui("Yalnızca Dosyalar’da metni çıkarılmış belgeler eklenebilir.","Only documents with extracted text in Files can be attached.")}</small>}
         <div className="assistant-results">{results.map(r=>
           <div className="ai-result" key={r.kind+r.id}><button type="button" disabled={disabled||refs.length>=5||refs.some(v=>v.kind===r.kind&&v.id===r.id)}
             onClick={()=>{setRefs([...refs,{kind:r.kind,id:r.id}]);setAttaching(false);input.current?.focus()}}>
             {label(r.kind)} · {r.title} <Plus size={14}/>
           </button><button type="button" disabled={disabled} aria-label={r.title+ui(" kaydını aç"," open record")} onClick={()=>navigate(route(r))}>{ui("Aç","Open")}</button></div>)}
         </div>
         {(searchOffset>0||searchMore)&&<div className="work-actions">
           <button type="button" className="text-button" disabled={!searchOffset} onClick={()=>setSearchOffset(n=>n-50)}>{ui("Önceki","Previous")}</button>
           <button type="button" className="text-button" disabled={!searchMore} onClick={()=>setSearchOffset(n=>n+50)}>{ui("Sonraki","Next")}</button>
         </div>}
         <small>{ui("Görevler son güne, etkinlikler başlangıca, not ve projeler son güncellemeye göre aranır. En fazla 5 kayıt ekleyebilirsin. Her kaydın ilk 3.000 karakteri mesajla saklanır.","Search by task deadline, event start or last update for notes and projects. Attach up to 5 items. The first 3,000 characters of each are saved with the message.")}</small></>}
       </div>}
       {review&&<div className="chat-options assistant-preview">
         <strong>{providers[provider]}{model?' · '+model:''}</strong>
         <p>{provider==='ollama'?ui("Aşağıdaki metinler yerel Ollama servisine iletilecek.","This text will go to local Ollama."):ui("Aşağıdaki metinler OpenAI’a iletilecek. Kullanım ücretli olabilir.","This text will go to OpenAI. Charges may apply.")} {thread?.shared&&ui("Sohbet eşitlemesi açık.","Chat sync enabled.")}</p>
         <pre>{prompt}</pre>
         {context?.items.map(c=><div key={c.kind+c.id}><strong>{c.title}</strong><pre>{c.text}</pre></div>)}
         {previous.map(t=><div key={t.id}><strong>{ui("Önceki mesajlaşma","Previous exchange")}</strong><pre>{t.prompt+'\n\n'+t.reply}</pre></div>)}
         <div className="work-actions">
           <button className="secondary-button" type="button" disabled={disabled} onClick={()=>setReview(false)}>{ui("Vazgeç","Cancel")}</button>
           <button className="primary-button" type="button" disabled={disabled||!context} onClick={()=>void send(true)}>{ui("Onayla ve gönder","Confirm and send")}</button>
         </div>
       </div>}
       {refs.length>0&&<div className="chat-links">{refs.map(r=>
         <button type="button" key={r.kind+r.id} className="text-button" disabled={disabled}
           onClick={()=>{setReview(false);setRefs(refs.filter(x=>x!==r))}}>
           {context?.items.find(c=>c.id===r.id&&c.kind===r.kind)?.title??label(r.kind)} <X size={13}/>
         </button>)}</div>}
       {prompt.trim()&&!review&&!attaching&&!!allowed.length&&<button className="text-button ai-find" disabled={disabled} type="button" onClick={find}><Search size={14}/> {ui("Mesajı kayıtlarımda ara","Search my records for this message")}</button>}
       <div className="chat-input">
         <button type="button" className="icon-button" title={ui("Kayıt ekle","Add entry")} aria-label={ui("Kayıt ekle","Add entry")} aria-expanded={attaching} disabled={disabled}
           onClick={()=>{setReview(false);setAttaching(!attaching)}}>{attaching?<X size={18}/>:<Plus size={19}/>}</button>
         <textarea required aria-label={ui("Mesajın","Your message")} placeholder={ui("Metis’e yaz…","Message Metis…")} maxLength={4000} ref={input} disabled={disabled} rows={1} value={prompt}
           onChange={e=>{setPrompt(e.target.value);setReview(false);setNotice('')}}
           onKeyDown={e=>{
             if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){
               e.preventDefault();if(!e.repeat&&!review)void send();
             }
           }}/>
         {pending?<button className="chat-submit" type="button" title={ui("Beklemeyi durdur","Stop waiting")} aria-label={ui("Beklemeyi durdur","Stop waiting")}
           onClick={()=>{request.current?.abort();setNotice(ui("Bekleme durduruldu. İstek işlenmiş olabilir.","Stopped waiting. The request may have been processed."))}}><Square size={14}/></button>:
           <button className="chat-submit" type="submit" title={ui("Gönder","Send")} aria-label={ui("Gönder","Send")} disabled={disabled||!context||!prompt.trim()||review}><ArrowUp size={19}/></button>}
       </div>
       <small className="chat-hint">{providers[provider]}{model&&' · '+model}{provider!=='demo'&&' · Onay gerekli'}{thread?.shared?ui(" · Eşitleme açık"," · Sync on"):''}</small>
     </form>}
   </div>
 </section>;
}
