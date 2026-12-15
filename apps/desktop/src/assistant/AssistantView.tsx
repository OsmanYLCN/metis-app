import {confirmAction} from '../ui/Interactions';
import {historyIndex,preferences,readSegment} from './preferences';
import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
import {Sparkles,Plus,ArrowUp,Square,Copy,X} from 'lucide-react';
import {loginStore} from '../identity/login';import {loginSettings} from '../identity/config';import type {TaskOwner} from '../tasks/client';
import {call,id,status,answer,label,route,type Ref,type Context,type Turn,type Thread,type Action} from './client';
export function AssistantView({onAccount,navigate,initialId=""}:{initialId?:string;onAccount:()=>void;navigate:(s:string)=>void}){
 const s=useSyncExternalStore(loginStore.subscribe,loginStore.getSnapshot);
 if(!window.__TAURI__||s.phase!=='signedIn'||s.expiresAt<=Date.now()||loginSettings.kind!=='ready')return <section className="empty-state"><Sparkles size={32}/><h2>Asistan alanın için giriş yap.</h2><p>Sohbetlerin bu cihazdaki hesabında saklanır.</p><button className="primary-button" onClick={onAccount}>Hesabıma git</button></section>;
 const owner={projectRef:new URL(loginSettings.config.url).hostname.split('.')[0],userId:s.userId.toLowerCase()};return <AssistantBoard key={owner.projectRef+owner.userId} owner={owner} navigate={navigate} initialId={initialId}/>;
}
export function AssistantBoard({owner,navigate,initialId=""}:{initialId?:string;owner:TaskOwner;navigate:(s:string)=>void}){
 const [{provider,withHistory,includeArchived}]=useState(()=>preferences(owner));
 const [segments,setSegments]=useState<Thread[]>([]);
 const [older,setOlder]=useState<string[]>([]);
 const [loading,setLoading]=useState(true),[loadError,setLoadError]=useState('');
 const [prompt,setPrompt]=useState(''),[refresh,setRefresh]=useState(0);
 const [attaching,setAttaching]=useState(false),[review,setReview]=useState(false);
 const [pending,setPending]=useState('');
 const [refs,setRefs]=useState<Ref[]>([]),[context,setContext]=useState<{items:Context[];digest:string}|null>(null);
 const [query,setQuery]=useState(''),[kind,setKind]=useState<Ref['kind']>('task'),[results,setResults]=useState<Context[]>([]),[searchOffset,setSearchOffset]=useState(0),[searchMore,setSearchMore]=useState(false);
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
     .then(v=>{if(live)setContext(v)}).catch(e=>{if(live)setError(e.message)});
   return()=>{live=false};
 },[owner.projectRef,owner.userId,refs]);
 useEffect(()=>{
   let live=true;setResults([]);setSearchMore(false);if(!query.trim())return;
   const timer=setTimeout(()=>void call<{items:Context[];hasMore:boolean}>('workspace_search',owner,{query,kind,offset:searchOffset})
    .then(v=>{if(live){setResults(v.items);setSearchMore(v.hasMore)}}).catch(e=>{if(live)setError(e.message)}),250);
   return()=>{live=false;clearTimeout(timer)};
 },[owner.projectRef,owner.userId,query,kind,searchOffset]);
 useLayoutEffect(()=>{
   if(input.current){
     input.current.style.height='auto';
     input.current.style.height=input.current.scrollHeight+'px';
   }
 },[prompt,actionDraft]);
 async function run(fn:()=>Promise<void>){
   if(lock.current)return;
   lock.current=true;setBusy(true);setError('');setNotice('');
   try{await fn()}catch(e){if(alive.current)setError(e instanceof Error?e.message:'İşlem tamamlanamadı.')}
   finally{lock.current=false;if(alive.current){setBusy(false);setPending('')}}
 }
 async function complete(t:Thread,turn:Turn){
   const c=new AbortController();request.current=c;setPending(turn.id);
   try{
     const r=await answer(owner,turn,c.signal);
     if(!alive.current||c.signal.aborted)return;
     const updated=await call<Thread>('assistant_finish',owner,{id:t.id,request:turn.id,reply:r.text,model:r.model,input:r.inputTokens,output:r.outputTokens,truncated:r.truncated});
     if(alive.current){updateSegment(updated);requestAnimationFrame(()=>{scrollDown();input.current?.focus()})}
   }finally{request.current=null}
 }
 async function send(approved=false){
   if(!context||!prompt.trim()||loading||loadError||busy)return;
   if(provider==='openai'&&!approved){setAttaching(false);setReview(true);return}
   await run(async()=>{
     if(provider==='openai'){
       const c=new AbortController();request.current=c;
       try{
         const info=await status(owner,c.signal);
         if(!info.configured)throw new Error('Model bağlı değil. Asistan ayarlarını kontrol et.');
       }finally{request.current=null}
       if(!alive.current)return;
     }
     const t=await call<Thread>('assistant_begin',owner,{id:thread?.id??id(),digest:thread?.digest??'',request:id(),prompt,refs,contextDigest:context.digest,withHistory,provider});
     if(!alive.current)return;
     updateSegment(t);setPrompt('');setRefs([]);setQuery('');setReview(false);setAttaching(false);
     requestAnimationFrame(scrollDown);
     await complete(t,t.payload.turns.at(-1)!);
   });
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
       setNotice(result.replay?'Bu işlem daha önce tamamlandı.':label(draft.kind)+' oluşturuldu.');
     }
   });
 }
 async function draftFrom(segment:string,t:Turn,kind:'task'|'note'){
   if(actionDraft&&!await confirmAction('Açık işlem taslağından vazgeçilsin mi?','Taslağı sil'))return;
   setAttaching(false);setReview(false);
   setActionDraft({segment,turnId:t.id,kind,title:Array.from(t.prompt.replace(/[\u0000-\u001f\u007f]/g,' ')).slice(0,200).join('').trim(),body:t.reply,consent:false});
 }
 const turns=segments.flatMap(segment=>segment.payload.turns.map(turn=>({segment,turn})))
   .sort((a,b)=>Date.parse(a.turn.at)-Date.parse(b.turn.at));
 const disabled=busy||loading||!!loadError;
 return <section className="assistant-board" data-workspace-dirty={dirty}>
   <div className="chat-feed" role="log" aria-label="Mesaj geçmişi" ref={feed}>
     {older.length>0&&<button className="text-button chat-earlier" disabled={disabled} onClick={()=>void loadOlder()}>Önceki mesajları göster</button>}
     {loading?<p className="chat-wait">Geçmiş açılıyor…</p>:loadError?<p role="alert">{loadError} <button className="text-button" onClick={()=>setRefresh(n=>n+1)}>Tekrar dene</button></p>:
       !turns.length?<div className="chat-welcome">
         <Sparkles size={32} strokeWidth={1.45}/>
         <h3>Hoş geldin</h3>
         <p>Bugün sana nasıl yardımcı olabilirim?</p>
       </div>:turns.map(({segment,turn:t})=>
       <article className="chat-turn" data-segment={segment.id} key={segment.id+t.id}>
         <div className="chat-question"><p>{t.prompt}</p>
           {t.context.length>0&&<details><summary>{t.context.length} kayıt</summary>
             {t.context.map(c=><div key={c.kind+c.id}><button className="text-button" onClick={()=>navigate(route(c))}>{c.title}</button><pre>{c.text}</pre></div>)}
           </details>}
         </div>
         <div className="chat-answer">
           <small><Sparkles size={14}/> Metis{segment.payload.archived?' · Arşiv':''}{t.provider==='demo'?' · Demo':''} · {new Date(t.at).toLocaleString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small>
           {t.state==='done'?<>
             <p>{t.reply}</p>
             {t.truncated&&<small>Yanıt sınıra ulaştığı için eksik olabilir.</small>}
             <div className="chat-tools">
               <button className="icon-button" title="Yanıtı kopyala" aria-label="Yanıtı kopyala" onClick={()=>void navigator.clipboard.writeText(t.reply).then(()=>setNotice('Yanıt kopyalandı.')).catch(()=>setError('Kopyalanamadı.'))}><Copy size={15}/></button>
               {!segment.payload.archived&&(['task','note'] as const).map(k=><button key={k} className="text-button" disabled={busy||segment.payload.actions?.some(a=>a.turnId===t.id&&a.kind===k)} onClick={()=>draftFrom(segment.id,t,k)}>{k==='task'?'Göreve dönüştür':'Nota dönüştür'}</button>)}
             </div>
             {segment.payload.actions?.filter(a=>a.turnId===t.id).map(a=><details className="assistant-action-receipt" key={a.kind}>
               <summary>{label(a.kind)} oluşturuldu · {a.title}</summary><pre>{a.body}</pre>
               <button className="text-button" onClick={()=>navigate(route({kind:a.kind,id:a.targetId}))}>Oluşturulan kaydı aç</button>
             </details>)}
           </>:pending===t.id?<p>Yanıt hazırlanıyor…</p>:<>
             <p>Yanıt henüz alınamadı. Mesajın kaydedildi.</p>
             <button className="text-button" disabled={busy} onClick={()=>void run(()=>complete(segment,t))}>{t.provider==='demo'?'Demo yanıtını tamamla':'Aynı isteğin sonucunu kontrol et'}</button>
           </>}
         </div>
       </article>)}
   </div>
   <div className="chat-footer">
     {error&&<div role="alert" className="workspace-error">{error} <button className="text-button" disabled={busy} onClick={()=>{setRefs([...refs]);setRefresh(n=>n+1);setError('')}}>Yenile</button></div>}
     {notice&&<small role="status">{notice}</small>}
 {actionDraft&&<form className="panel assistant-action-editor" onSubmit={e=>{e.preventDefault();void applyDraft();}}><h3>{actionDraft.kind==='task'?'Görev oluşturma önizlemesi':'Not oluşturma önizlemesi'}</h3><p>Yalnızca aşağıdaki başlık ve içerikle yeni bir kayıt oluşturulur. Var olan kayıtlar değiştirilmez. Yanıttaki talimatlar çalıştırılmaz.</p><fieldset disabled={busy}><label>Oluşacak başlık<input maxLength={200} required value={actionDraft.title} onChange={e=>setActionDraft({...actionDraft,title:e.target.value,consent:false})}/></label><label>Oluşacak içerik<textarea rows={6} maxLength={6000} value={actionDraft.body} onChange={e=>setActionDraft({...actionDraft,body:e.target.value,consent:false})}/></label><label className="workspace-check"><input type="checkbox" checked={actionDraft.consent} onChange={e=>setActionDraft({...actionDraft,consent:e.target.checked})}/> İncelediğim başlık ve içerikle bu kaydın oluşturulmasını onaylıyorum.</label><div className="work-actions"><button className="primary-button" type="submit" disabled={!actionDraft.consent||!actionDraft.title.trim()}>Onayla ve oluştur</button><button className="secondary-button" type="button" onClick={()=>setActionDraft(null)}>Vazgeç</button></div></fieldset></form>}
     {!actionDraft&&<form className="chat-form" onSubmit={e=>{e.preventDefault();void send()}}>
       {attaching&&<div className="chat-options">
         <div className="assistant-search">
           <label>Kayıt türü<select disabled={disabled} value={kind} onChange={e=>{setKind(e.target.value as Ref['kind']);setSearchOffset(0)}}>
             {(['task','note','project','goal','event'] as const).map(k=><option key={k} value={k}>{label(k)}</option>)}
           </select></label>
           <label>Kayıt ara<input autoFocus type="search" maxLength={100} disabled={disabled} value={query} onChange={e=>{setQuery(e.target.value);setSearchOffset(0)}}/></label>
         </div>
         <div className="assistant-results">{results.map(r=>
           <button type="button" key={r.kind+r.id} disabled={disabled||refs.length>=5||refs.some(v=>v.kind===r.kind&&v.id===r.id)}
             onClick={()=>{setRefs([...refs,{kind:r.kind,id:r.id}]);setAttaching(false);input.current?.focus()}}>
             {label(r.kind)} · {r.title} <Plus size={14}/>
           </button>)}
         </div>
         {(searchOffset>0||searchMore)&&<div className="work-actions">
           <button type="button" className="text-button" disabled={!searchOffset} onClick={()=>setSearchOffset(n=>n-50)}>Önceki</button>
           <button type="button" className="text-button" disabled={!searchMore} onClick={()=>setSearchOffset(n=>n+50)}>Sonraki</button>
         </div>}
         <small>En fazla 5 kayıt ekleyebilirsin. Eklenen metinler mesajla birlikte saklanır.</small>
       </div>}
       {review&&<div className="chat-options assistant-preview">
         <strong>OpenAI ile paylaşılacak metinler</strong>
         <p>Bu gönderim ücretli olabilir. Yalnızca aşağıdaki mesajı ve eklerini göndereceğiz.</p>
         <pre>{prompt}</pre>
         {context?.items.map(c=><div key={c.kind+c.id}><strong>{c.title}</strong><pre>{c.text}</pre></div>)}
         {previous.map(t=><div key={t.id}><strong>Önceki mesajlaşma</strong><pre>{t.prompt+'\n\n'+t.reply}</pre></div>)}
         <div className="work-actions">
           <button className="secondary-button" type="button" disabled={disabled} onClick={()=>setReview(false)}>Vazgeç</button>
           <button className="primary-button" type="button" disabled={disabled||!context} onClick={()=>void send(true)}>Onayla ve gönder</button>
         </div>
       </div>}
       {refs.length>0&&<div className="chat-links">{refs.map(r=>
         <button type="button" key={r.kind+r.id} className="text-button" disabled={disabled}
           onClick={()=>{setReview(false);setRefs(refs.filter(x=>x!==r))}}>
           {context?.items.find(c=>c.id===r.id&&c.kind===r.kind)?.title??label(r.kind)} <X size={13}/>
         </button>)}</div>}
       <div className="chat-input">
         <button type="button" className="icon-button" title="Kayıt ekle" aria-label="Kayıt ekle" aria-expanded={attaching} disabled={disabled}
           onClick={()=>{setReview(false);setAttaching(!attaching)}}>{attaching?<X size={18}/>:<Plus size={19}/>}</button>
         <textarea required aria-label="Mesajın" placeholder="Metis’e yaz…" maxLength={4000} ref={input} disabled={disabled} rows={1} value={prompt}
           onChange={e=>{setPrompt(e.target.value);setReview(false);setNotice('')}}
           onKeyDown={e=>{
             if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){
               e.preventDefault();if(!e.repeat&&!review)void send();
             }
           }}/>
         {pending?<button className="chat-submit" type="button" title="Beklemeyi durdur" aria-label="Beklemeyi durdur"
           onClick={()=>{request.current?.abort();setNotice('Bekleme durduruldu. İstek işlenmiş olabilir.')}}><Square size={14}/></button>:
           <button className="chat-submit" type="submit" title="Gönder" aria-label="Gönder" disabled={disabled||!context||!prompt.trim()||review}><ArrowUp size={19}/></button>}
       </div>
       <small className="chat-hint">{provider==='demo'?'Yerel demo':'OpenAI · Göndermeden önce onay istenir'}{thread?.shared?' · Eşitleme açık':''}</small>
     </form>}
   </div>
 </section>;
}
