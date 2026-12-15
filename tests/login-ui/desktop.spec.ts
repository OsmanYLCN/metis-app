import {test,expect} from '@playwright/test';
test('device settings, save conflict, pause, quiet guard, uncertain retry and unsaved exit',async({page})=>{
 let prefs={notifications:false,reminders:true,automationMessages:true,quiet:true,quietStart:'22:00',quietEnd:'08:00',timeZone:'Europe/Istanbul',dailyAt:'09:00',leadMinutes:15,preview:false,closeToTray:false};
 let digest='1',paused=false,exits=0,tests=0,retries=0,conflict=false;
 const owner={projectRef:'test-project',userId:'11111111-1111-4111-8111-111111111111'};
 await page.exposeFunction('desktopBridge',(cmd:string,a:any)=>{
  if(cmd==='desktop_config'){if(a.payload){if(conflict||a.digest!==digest)throw new Error('conflict');prefs=structuredClone(a.payload);digest=String(Number(digest)+1);}return {preferences:prefs,digest,history:[{id:'a'.repeat(32),title:'Örnek hatırlatma',kind:'task',status:'attempting',attempts:'1',at:'1796198400'}]};}
  if(cmd==='desktop_status')return {paused,lastCheck:1796198400000,error:'',report:null,trayAvailable:true,development:true};
  if(cmd==='desktop_pause'){paused=a.paused;return null;}
  if(cmd==='desktop_test'){if(prefs.quiet)throw new Error('invalidInput');tests++;return null;}
  if(cmd==='desktop_retry'){retries++;return null;}
  if(cmd==='desktop_exit'){exits++;return null;}return null;
 });
 await page.addInitScript(()=>{(window as any).__TAURI__={core:{invoke:async(c:string,a:any)=>{try{return await (window as any).desktopBridge(c,a);}catch(e){throw String(e).includes('conflict')?'conflict':'invalidInput';}}}};});
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));await page.route('https://**/*',r=>r.abort());await page.goto('/');
 await page.evaluate(async(owner)=>{const style=document.createElement('style');style.textContent='#root > :not(.metis-popup,.metis-feedback){display:none}';document.head.append(style);document.documentElement.dataset.theme='dark';const host=document.createElement('div');host.style.padding='28px';document.body.append(host);const rm=await import('/node_modules/.vite/deps/react.js'),React=rm.default??rm,dm=await import('/node_modules/.vite/deps/react-dom_client.js'),createRoot=(dm.default??dm).createRoot;const {DesktopPreferences}=await import('/src/desktop/DesktopPreferences.tsx');createRoot(host).render(React.createElement(DesktopPreferences,{owner}));},owner);
 const panel=page.locator('.desktop-preferences');await expect(panel.getByRole('heading',{name:'Bildirimler ve arka planda çalışma'})).toBeVisible();await expect(panel.getByLabel('Windows bildirimlerini aç')).not.toBeChecked();await expect(panel.getByLabel('Bildirimde başlığı ve içeriği göster')).not.toBeChecked();await expect(panel.getByRole('button',{name:'Test bildirimi gönder'})).toBeDisabled();
 await panel.getByLabel('Windows bildirimlerini aç').check();await panel.getByLabel('Pencereyi kapatınca').check();await expect(panel).toHaveAttribute('data-workspace-dirty','true');
 await page.evaluate(()=>window.dispatchEvent(new Event('metis-request-exit')));
 await page.locator('.metis-confirm .secondary-button').click();expect(exits).toBe(0);
 await panel.getByRole('button',{name:'Ayarları kaydet'}).click();await expect(panel).toHaveAttribute('data-workspace-dirty','false');expect(prefs.closeToTray).toBe(true);
 await panel.getByRole('button',{name:'Test bildirimi gönder'}).click();await expect(panel.getByRole('alert')).toContainText('sessiz saatleri');expect(tests).toBe(0);
 await panel.getByLabel('Sessiz saatleri kullan').uncheck();conflict=true;await panel.getByRole('button',{name:'Ayarları kaydet'}).click();await expect(panel.getByRole('alert')).toContainText('ayarlar değişti');await expect(panel).toHaveAttribute('data-workspace-dirty','true');conflict=false;await panel.getByRole('button',{name:'Ayarları kaydet'}).click();await expect(panel).toHaveAttribute('data-workspace-dirty','false');
 await panel.getByRole('button',{name:'Test bildirimi gönder'}).click();await expect.poll(()=>tests).toBe(1);await panel.getByRole('button',{name:'Arka planı duraklat',exact:true}).click();await expect(panel.getByRole('button',{name:'Test bildirimi gönder'})).toBeDisabled();await panel.getByRole('button',{name:'Arka planı sürdür'}).click();
 await panel.getByText('Son bildirim denemeleri',{exact:true}).click();await panel.getByRole('button',{name:'Yeniden dene',exact:true}).click();
 await page.locator('.metis-confirm .secondary-button').click();expect(retries).toBe(0);await panel.getByRole('button',{name:'Yeniden dene',exact:true}).click();
 await page.locator('.metis-confirm .primary-button').click();await expect.poll(()=>retries).toBe(1);
 await page.screenshot({path:'test-results/package-6-desktop.png',fullPage:true});await page.evaluate(()=>window.dispatchEvent(new Event('metis-request-exit')));await expect.poll(()=>exits).toBe(1);
});
