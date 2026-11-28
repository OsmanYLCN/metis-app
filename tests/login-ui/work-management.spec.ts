import {test,expect} from '@playwright/test';
test('work board saves typed details and restores a trashed project',async({page})=>{
 const id='a'.repeat(32),owner={projectRef:'test-project',userId:'11111111-1111-4111-8111-111111111111'};
 let work:any={description:'',stage:'todo',parentId:null,dependencies:[],labels:[],fields:[],milestones:[],links:[],lifecycle:'active',estimateMinutes:0},revision=0;
 const title='Release project';
 await page.exposeFunction('workTestBridge',(command:string,args:any)=>{
  if(command==='work_catalog'){const matches=args.filter.lifecycle==='all'||args.filter.lifecycle===work.lifecycle;return {items:matches?[{id,kind:'project',title,completed:false,projectId:'',dueDate:'',priority:0,stage:'todo',work}]:[],hasMore:false};}
  if(command==='work_get')return {work,digest:String(revision),related:[],history:[]};
  if(command==='work_save'){if(args.digest!==String(revision))throw 'conflict';work=structuredClone(args.work);revision++;return null;}
  return null;
 });
 await page.addInitScript(()=>{(window as any).__TAURI__={core:{invoke:(c:string,a:any)=>(window as any).workTestBridge(c,a)}};localStorage.setItem('metis-theme','dark')});
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));await page.route('**/health',r=>r.fulfill({json:{status:'Healthy',service:'personal-os-api',scope:'process-only'}}));await page.route('https://**/*',r=>r.abort());
 await page.goto('/');
 await page.evaluate(async(owner)=>{
  // Mount the production component with a deterministic IPC fixture; no real account or data.
  await import('/src/styles.css');document.documentElement.dataset.theme='dark';
  const root=document.getElementById('root')!;root.style.display='none';const host=document.createElement('div');host.style.padding='24px';document.body.append(host);
  const reactModule=await import('/node_modules/.vite/deps/react.js');const React=reactModule.default??reactModule;const dom=await import('/node_modules/.vite/deps/react-dom_client.js');const createRoot=(dom.default??dom).createRoot;const {WorkBoard}=await import('/src/work/WorkBoard.tsx');
  createRoot(host).render(React.createElement(WorkBoard,{owner,kind:'project'}));
 },owner);
 await page.getByRole('button',{name:'Release project ayrıntıları'}).click();
 await page.getByLabel('Proje çalışma notları').fill('Ready for release');
 await page.getByRole('button',{name:'Kilometre taşı ekle'}).click();await page.getByLabel('Kilometre taşı başlığı').fill('First release');await page.getByLabel('Kilometre taşı tarihi').fill('2026-12-10');
 await page.getByText('Özel alanlar · 0',{exact:true}).click();await page.getByRole('button',{name:'Özel alan ekle'}).click();await page.getByLabel('Alan adı').fill('Owner');await page.getByLabel('Owner',{exact:true}).fill('Personal');
 await page.getByRole('button',{name:'Ayrıntıları kaydet'}).click();await expect(page.getByRole('status').filter({hasText:'Ayrıntılar kaydedildi'})).toBeVisible();
 expect(work.milestones[0].title).toBe('First release');expect(work.fields[0].value).toBe('Personal');
 await page.getByRole('combobox',{name:'Kayıt alanı',exact:true}).selectOption('trashed');await page.getByRole('button',{name:'Ayrıntıları kaydet'}).click();await expect(page.getByText('Bu görünümde kayıt yok.',{exact:false})).toBeVisible();
 await page.getByRole('combobox',{name:'Alan',exact:true}).selectOption('trashed');await expect(page.getByRole('button',{name:'Release project ayrıntıları'})).toBeVisible();
 await page.getByRole('combobox',{name:'Kayıt alanı',exact:true}).selectOption('active');await page.getByRole('button',{name:'Ayrıntıları kaydet'}).click();await expect.poll(()=>work.lifecycle).toBe('active');
 await page.getByRole('combobox',{name:'Alan',exact:true}).selectOption('active');await expect(page.getByRole('button',{name:'Release project ayrıntıları'})).toBeVisible();
 await expect(page.locator('body')).toHaveCSS('background-color','rgb(33, 33, 33)');
 await page.screenshot({path:'test-results/package-2-work-board.png',fullPage:true});
});
