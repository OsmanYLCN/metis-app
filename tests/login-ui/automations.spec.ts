import {test,expect} from '@playwright/test';
test('automation editor, opt-in, preview, run history, trash and notification read state',async({page})=>{
 const owner={projectRef:'test-project',userId:'11111111-1111-4111-8111-111111111111'},rules:any[]=[],history:any[]=[],messages:any[]=[];let automatic=false,created=0;
 await page.exposeFunction('automationBridge',(cmd:string,a:any)=>{
  if(cmd==='automations_list')return {rules,history,projects:[],automatic,hasMore:false};
  if(cmd==='automations_save'){let r=rules.find(v=>v.id===a.id);if(!r){r={id:a.id,digest:'0'};rules.push(r)}r.payload=structuredClone(a.payload);r.digest=String(Number(r.digest)+1);return r}
  if(cmd==='automations_settings'){automatic=a.enabled;return null}
  if(cmd==='automations_run'){
    if(a.draft&&a.preview)return {simulation:true,candidates:[{id:'sample',title:a.draft.actionTitle,body:'Örnek plan',action:a.draft.action,problem:''}]};
    if(!a.preview&&a.ticket!=='reviewed')throw Error('missing preview');
    const r=rules.find(v=>v.id===a.id);const candidates=r?.payload.enabled&&!history.some(h=>h.ruleId===r.id)?[{id:'e'.repeat(32),title:'Günlük plan',action:r.payload.action,event:'day:2026-12-02',problem:''}]:[];if(!a.preview&&candidates.length){created++;history.push({id:'e'.repeat(32),ruleId:r.id,status:'done',outputKind:r.payload.action,outputId:'f'.repeat(32),title:'Günlük plan',message:'İşlem tamamlandı.',at:'2026-12-02T06:00:00Z',event:'day:2026-12-02'})}return {ticket:'reviewed',candidates,created:a.preview?0:candidates.length,blocked:0,existing:0}}
  if(cmd==='automations_messages')return {items:messages.filter(m=>!a.unread||!m.read),hasMore:false};
  if(cmd==='automations_read'){messages.find(m=>m.id===a.id).read=a.read;return null}return null;
 });
 await page.addInitScript(()=>{(window as any).__TAURI__={core:{invoke:(c:string,a:any)=>(window as any).automationBridge(c,a)}}});
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));await page.route('https://**/*',r=>r.abort());await page.goto('/');
 await expect(page.getByRole('heading',{name:'Metis',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Otomasyonlar',exact:true})).toHaveCount(0);
 await page.evaluate(async(owner)=>{await import('/src/styles.css');document.documentElement.dataset.theme='dark';document.getElementById('root')!.style.display='none';const host=document.createElement('div');host.style.padding='28px';document.body.append(host);const rm=await import('/node_modules/.vite/deps/react.js'),React=rm.default??rm,dm=await import('/node_modules/.vite/deps/react-dom_client.js'),createRoot=(dm.default??dm).createRoot;const {AutomationsBoard}=await import('/src/automations/AutomationsView.tsx');const {AutomationMessages}=await import('/src/automations/AutomationMessages.tsx');const root=createRoot(host);root.render(React.createElement(AutomationsBoard,{owner,navigate:()=>{}}));(window as any).showMessages=()=>root.render(React.createElement(AutomationMessages,{owner,navigate:()=>{}}));},owner);
 await expect(page.getByLabel('Bu cihazda otomatik çalıştır')).not.toBeChecked();await page.getByRole('button',{name:'Günlük görev şablonu'}).click();const form=page.locator('.automation-editor form');await expect(form.getByLabel('Kural etkin')).not.toBeChecked();await form.getByLabel('Kural adı',{exact:true}).fill('Sabah planı');await form.getByLabel('Kural etkin').check();await form.getByRole('button',{name:'Kaydet',exact:true}).click();await expect.poll(()=>rules.length).toBe(1);
 await form.getByRole('button',{name:'Önizle',exact:true}).click();await expect(form.locator('.automation-preview')).toContainText('Günlük plan');expect(created).toBe(0);await form.getByRole('button',{name:'Uygun işlemleri çalıştır'}).click();await expect(page.locator('.automation-history article')).toHaveCount(1);expect(created).toBe(1);await form.getByRole('button',{name:'Önizle',exact:true}).click();await expect(form.getByRole('button',{name:'Uygun işlemleri çalıştır'})).toBeDisabled();
 await page.getByLabel('Bu cihazda otomatik çalıştır').check();await expect.poll(()=>automatic).toBe(true);await form.getByRole('combobox',{name:'Durum',exact:true}).selectOption('trashed');await form.getByRole('button',{name:'Kaydet',exact:true}).click();const trash=page.locator('.automation-library').getByLabel('Çöp kutusu',{exact:true});await expect(trash).toBeChecked();await trash.uncheck();await expect(page.locator('.automation-tile')).toHaveCount(0);await trash.check();await expect(page.locator('.automation-tile')).toHaveCount(1);await form.getByRole('combobox',{name:'Durum',exact:true}).selectOption('active');await form.getByRole('button',{name:'Kaydet',exact:true}).click();await expect(trash).not.toBeChecked();
 await page.getByRole('button',{name:'Tarihi gelen görev bildirimi şablonu'}).click();await expect(form.getByRole('combobox',{name:'Eylem',exact:true}).locator('option')).toHaveCount(1);await form.getByLabel('Kural etkin').check();await form.getByRole('button',{name:'Kaydet',exact:true}).click();await expect(page.locator('.automation-tile')).toHaveCount(2);await page.screenshot({path:'test-results/package-6-automations.png',fullPage:true});
 await page.getByRole('button',{name:'Haftalık plan şablonu'}).click();
 await expect(form.getByLabel('Tetikleyici')).toHaveValue('weekly');
 await form.getByText('Hafta içi',{exact:true}).click();
 await expect(form.locator('.automation-week input:checked')).toHaveCount(5);
 await form.getByText('Koşulu dene').click();
 await expect(form.locator('.automation-preview')).toContainText('Örnek plan');
 await expect(form.getByText('Uygun işlemleri çalıştır')).toHaveCount(0);
 expect(created).toBe(1);expect(rules).toHaveLength(2);
 await form.getByLabel('Tetikleyici').selectOption('budget');
 await expect(form.getByRole('spinbutton')).toHaveValue('80');
 await expect(form.getByLabel('Eylem').locator('option')).toHaveCount(1);
 await expect(form.locator('.automation-preview')).toHaveCount(0);
 messages.push({id:'d'.repeat(32),title:'Görev hatırlatması',body:'Bugünkü planını kontrol et.',sourceKind:'task',sourceId:'c'.repeat(32),read:false,at:'2026-12-02T06:00:00Z'});await page.evaluate(()=>(window as any).showMessages());await expect(page.locator('.notification-card')).toHaveCount(1);await page.getByRole('button',{name:'Okundu',exact:true}).click();await expect(page.locator('.notification-card')).toHaveCount(0);await page.getByLabel('Yalnızca okunmamış').uncheck();await expect(page.locator('.notification-card')).toHaveCount(1);
});
