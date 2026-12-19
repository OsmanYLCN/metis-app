import {test,expect} from '@playwright/test';
test('assistant demo, explicit context preview, provider consent, recovery, history and settings',async({page})=>{
 const threads:any[]=[],post:any[]=[];let changed=false,fail=false;
 const source={kind:'note',id:'a'.repeat(32),title:'Örnek fikir',text:'Sadece bu seçili metin paylaşılır.'};
 await page.exposeFunction('assistantBridge',(cmd:string,a:any)=>{
  if(cmd==='assistant_device'){
    if(a.op==='models')return ['example:1b'];
    if(a.op==='reply'&&a.consent)return {text:'Yerel model yanıtı',model:'example:1b',inputTokens:1,outputTokens:1,truncated:false};
    throw Error('unexpected device operation');
  }
  if(cmd==='assistant_list')return {items:threads.filter(t=>t.payload.archived===a.archived).map(t=>({id:t.id,title:t.payload.title,turns:t.payload.turns.length,at:null})),hasMore:false};

  if(cmd==='assistant_get')return threads.find(t=>t.id===a.id);
  if(cmd==='assistant_share'){if(!a.consent)throw new Error('consent');const t=threads.find(t=>t.id===a.id);t.shared=true;return t;}
  if(cmd==='assistant_action'){if(!a.consent)throw new Error('consent');const t=threads.find(t=>t.id===a.id);const action={turnId:a.turn,kind:a.kind,targetId:'d'.repeat(32),title:a.title,body:a.body,at:'2026-12-06T12:00:00Z'};t.payload.actions.push(action);t.digest=String(+t.digest+1);return {thread:t,action,replay:false};}
  if(cmd==='assistant_context')return {items:a.refs.length?[source]:[],digest:'context'};
  if(cmd==='workspace_search')return {items:[source],total:1,hasMore:false};
  if(cmd==='assistant_begin'){
    if(changed)throw new Error('conflict');
    if(!threads.length)threads.push({id:a.id,digest:'0',shared:false,payload:{title:'Metis',archived:false,turns:[],actions:[]}});
    const t=threads.find(t=>t.id===a.id);t.payload.turns.push({id:a.request,day:'2026-12-06',prompt:a.prompt,provider:a.provider.split(':')[0],context:a.refs.length?[source]:[],history:a.withHistory?t.payload.turns.filter(t=>t.state==='done').slice(-3).flatMap(t=>[{role:'user',content:t.prompt},{role:'assistant',content:t.reply}]):[],state:'pending',reply:'',model:a.provider.split(':').slice(1).join(':'),inputTokens:0,outputTokens:0,truncated:false,at:'2026-12-06T10:00:00Z'});t.digest=String(+t.digest+1);return t;}
  if(cmd==='assistant_finish'){const t=threads.find(t=>t.id===a.id),r=t.payload.turns.find(t=>t.id===a.request);Object.assign(r,{state:'done',reply:a.reply,model:a.model,inputTokens:a.input,outputTokens:a.output,truncated:a.truncated});t.digest=String(+t.digest+1);return t;}
  if(cmd==='workspace_summary')return {total:0,completed:0,weekTotal:0,weekCompleted:0,today:0,upcoming:0,overdue:0,unscheduled:0,activeProjects:0,pausedProjects:0,doneProjects:0,todayEvents:0};
  if(cmd==='goals_summary')return {total:0,active:0,paused:0,done:0,overdue:0,averageProgress:0,upcoming:[]};
  if(['workspace_list','tasks_list','events_occurrences','cadence_list'].includes(cmd))return {items:[],total:0,hasMore:false,truncated:false};
  if(cmd==='notifications_page'||cmd==='automations_messages')return {items:[],unread:0,hasMore:false,total:0};
  return null;
 });
 await page.exposeFunction('assistantApi',(body:any)=>{if(body===null)return {configured:true,provider:'OpenAI',model:'fixture-model',requestsUsed:post.length,allowanceUsed:1000,dailyRequests:20,dailyTokenAllowance:100000,maxOutputTokens:1200};post.push(body);if(fail)throw new Error('Bağlantı kesildi; kayıt korundu.');return {requestId:body.requestId,provider:'OpenAI',model:'fixture-model',text:'Sentetik sağlayıcı yanıtı; hiçbir işlem yapılmadı.',inputTokens:10,outputTokens:8,truncated:false};});
 await page.addInitScript(()=>{localStorage.setItem('metis-theme','dark');(window as any).__TAURI__={core:{invoke:async(c:string,a:any)=>{try{return await (window as any).assistantBridge(c,a);}catch{throw 'conflict';}}}};});
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));
 await page.route('https://**/*',r=>r.abort());
 await page.route('**/src/identity/login.ts*',async route=>{
   const response=await route.fetch();
   await route.fulfill({response,body:(await response.text())+`
const fixtureSession={phase:"signedIn",userId:"11111111-1111-4111-8111-111111111111",expiresAt:Date.now()+3600000,remembered:false};
    loginStore.start=()=>{};loginStore.getSnapshot=()=>fixtureSession;
    loginStore.assistantRequest=async(_o,body)=>window.assistantApi(body);`});
 });
 await page.setViewportSize({width:1120,height:650});
 await page.goto('/');
 await page.locator('.assistant-trigger').click();
 const drawer=page.locator('.assistant-drawer'), board=drawer.locator('.assistant-board');
 await expect(board.getByText('Hoş geldin')).toBeVisible();
 await expect(board.getByLabel('Mesajın')).toBeInViewport();
 await expect(board.locator('select')).toHaveCount(0);
 expect(threads).toHaveLength(0);
 await expect(page.locator('.widget-today')).toBeVisible();
 await page.screenshot({path:'test-results/assistant-welcome.png'});
 const message=board.getByLabel('Mesajın');
 await message.fill('Bir plan oluşturalım.');
 await message.press('Shift+Enter');
 expect(threads).toHaveLength(0);
 await message.press('Enter');
 await expect(board.locator('.chat-answer')).toContainText('yerel demo');
 expect(post).toHaveLength(0);
 await board.getByRole('button',{name:'Göreve dönüştür'}).click();
 const editor=board.locator('.assistant-action-editor');
 const approve=editor.getByRole('button',{name:'Onayla ve oluştur'});
 await expect(approve).toBeDisabled();
 await editor.getByLabel('İncelediğim başlık').check();
 await editor.getByLabel('Oluşacak içerik').fill('Düzenlenmiş açıklama');
 await expect(approve).toBeDisabled();
 await editor.getByLabel('İncelediğim başlık').check();
 await approve.click();
 await expect(board.locator('.assistant-action-receipt')).toContainText('Görev oluşturuldu');
 await drawer.getByRole('button',{name:'Asistan ayarları'}).click();
 const settings=page.locator('.pref-content');
 await settings.getByLabel('Yanıt kaynağı').selectOption('openai');
 await expect(settings).toContainText('fixture-model');
 await settings.getByText('Eşitlemeye aç').click();
 await page.locator('.metis-confirm .primary-button').click();
 await expect(settings).toContainText('Son kayıt eşitlemeye açık');
 await page.reload();
 await page.locator('.assistant-trigger').click();
 await expect(board.locator('.chat-question')).toContainText('Bir plan oluşturalım.');
 await board.getByRole('button',{name:'Kayıt ekle'}).click();
 await board.getByLabel('Kayıt türü').selectOption('note');
 await board.getByLabel('Kayıt ara').fill('fikir');
 await board.getByText('Not · Örnek fikir').click();
 await message.fill('Seçili notumu özetle.');
 await board.getByRole('button',{name:'Gönder',exact:true}).click();
 await expect(board.locator('.assistant-preview')).toContainText(source.text);
 expect(post).toHaveLength(0);
 fail=true;
 await board.getByText('Onayla ve gönder').click();
 await expect(board.getByRole('alert')).toContainText('Bağlantı kesildi');
 expect(post[0].context).toEqual([source]);
 expect(post[0].history).toEqual([]);
 fail=false;
 await board.getByText('Aynı isteğin sonucunu kontrol et').click();
 await expect(board.locator('.chat-answer').last()).toContainText('Sentetik sağlayıcı yanıtı');
 expect(post[1].requestId).toBe(post[0].requestId);
 expect(threads).toHaveLength(1);
 await expect(message).toBeInViewport();
 await page.screenshot({path:'test-results/assistant-conversation.png'});
 await drawer.getByRole('button',{name:'Asistan ayarları'}).click();
 await settings.getByRole('switch',{name:'Önceki mesajları kullan'}).click();
 await page.locator('.assistant-trigger').click();
 await message.fill('Devam edelim');
 await message.press('Enter');
 await expect(board.locator('.assistant-preview')).toContainText('Önceki mesajlaşma');
 expect(post).toHaveLength(2);
 await board.getByText('Vazgeç',{exact:true}).click();
 await message.fill('');
 await drawer.getByRole('button',{name:'Asistan ayarları'}).click();
 await settings.getByLabel('Yanıt kaynağı').selectOption('ollama');
 await settings.getByLabel('Ollama modeli').selectOption('example:1b');
 await settings.getByText(/Kayıt erişimi/).click();
 await settings.getByRole('checkbox',{name:'Notlar',exact:true}).uncheck();
 await page.locator('.assistant-trigger').click();
 await message.fill('fikir notlarımı bul');
 await board.getByText('Mesajı kayıtlarımda ara').click();
 await expect(board.locator('.chat-options')).toContainText('izin ver');
 await board.getByRole('button',{name:'Kayıt ekle'}).click();
 await message.fill('Bir taslak hazırla');
 await message.press('Enter');
 await expect(board.locator('.assistant-preview')).toContainText('example:1b');
 await board.getByText('Onayla ve gönder').click();
 await expect(board.locator('.chat-answer').last()).toContainText('Yerel model yanıtı');
 expect(post).toHaveLength(2);
});
