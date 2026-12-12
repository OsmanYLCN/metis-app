import {test,expect} from '@playwright/test';

test('personal layout, account-scoped search, quick capture, history and analytics',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const created:any[]=[];
 await page.exposeFunction('workspaceFixture',(command:string,args:any)=>{
   switch(command){
     case 'tasks_list':{
       const f=args.filters;
       const items=created.filter(t=>!f||f.date==='today'&&t.dueDate===f.today||f.date==='overdue'&&t.dueDate<f.today||f.date==='week'&&t.dueDate>=f.today&&t.dueDate<=f.week);
       return {items,hasMore:false};
     }
     case 'tasks_create':{
       const stamp='2026-12-12T10:00:00Z';
       const task={...args,createdAt:stamp,updatedAt:stamp,completed:false,projectId:null};
       created.push(task);return task;
     }
     case 'workspace_summary':return {total:created.length,completed:0,today:0,upcoming:0,overdue:0,unscheduled:0,activeProjects:0,pausedProjects:0,doneProjects:0,todayEvents:0};
     case 'goals_summary':return {total:0,active:0,paused:0,done:0,overdue:0,averageProgress:0,upcoming:[]};
     case 'workspace_search':return {items:[{kind:'assistant',route:'Assistant',title:'Seyahat fikri',text:'',date:'',id:'a'.repeat(32)}],total:1,hasMore:false};
     case 'assistant_get':return {id:args.id,shared:false,digest:'fixture',payload:{title:'Seyahat fikri',turns:[],actions:[],archived:false}};
     case 'assistant_context':return {items:[],digest:'context'};
     case 'assistant_list':case 'workspace_list':case 'notifications_page':case 'cadence_list':case 'events_occurrences':return {items:[],hasMore:false,total:0,unread:0,truncated:false};
     case 'project_progress':return [];
     case 'finance_totals':return [{kind:'expense',category:'Örnek kategori',count:1,amountCents:1000}];
     default:return {};
   }
 });
 await page.addInitScript(()=>{(window as any).__TAURI__={core:{invoke:(cmd:string,args:any)=>(window as any).workspaceFixture(cmd,args)}};localStorage.setItem('metis-theme','dark')});
 await page.route('https://**/*',r=>r.abort());
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));
 await page.route('**/src/identity/login.ts*',async route=>{
   const response=await route.fetch();
   await route.fulfill({response,body:(await response.text())+'\nconst fixtureSession={phase:"signedIn",userId:"11111111-1111-4111-8111-111111111111",expiresAt:Date.now()+3600000,remembered:false};loginStore.start=()=>{};loginStore.getSnapshot=()=>fixtureSession;\n'});
 });
 await page.goto('/');
 await expect(page.locator('.widget-today')).toBeVisible();
 await expect(page.locator('.widget-finance')).toHaveCount(0);
 await page.getByRole('button',{name:'Kartları düzenle'}).click();
 await page.getByRole('checkbox',{name:'Aylık finans özeti'}).check();
 await page.getByRole('button',{name:'Bugünün planı yukarı'}).click();
 await page.reload();
 await expect(page.locator('.widget').first()).toHaveClass(/widget-today/);
 await expect(page.locator('.widget-finance')).toContainText('Gider');
 await page.keyboard.press('Control+Shift+A');
 const quick=page.locator('.quick-add');await quick.getByLabel('Başlık').fill('Yeni görev');
 page.once('dialog',dialog=>dialog.dismiss());
 await page.keyboard.press('Escape');
 await expect(quick.getByLabel('Başlık')).toHaveValue('Yeni görev');
 await quick.getByLabel('Son tarih').fill('2026-12-18');await quick.getByLabel('Öncelik').selectOption('2');
 await quick.getByRole('button',{name:'Kaydet'}).click();await expect(quick.getByRole('status')).toContainText('kaydedildi');
 expect(created).toHaveLength(1);expect(created[0]).toMatchObject({dueDate:'2026-12-18',priority:2,title:'Yeni görev'});
 await page.keyboard.press('Escape');
 await page.keyboard.press('Control+k');
 const palette=page.locator('.command-palette');await palette.getByLabel('Arama metni').fill('seyahat');
 await expect(palette.locator('.search-results')).toContainText('Seyahat fikri');await page.keyboard.press('Enter');
 await expect(page.getByLabel('Sohbet başlığı')).toHaveValue('Seyahat fikri');
 await page.keyboard.press('Alt+ArrowLeft');await expect(page.locator('.widget-today')).toBeVisible();
 await page.keyboard.press('Alt+ArrowRight');await expect(page.getByLabel('Sohbet başlığı')).toHaveValue('Seyahat fikri');
 await page.keyboard.press('Control+k');await palette.getByLabel('Arama metni').fill('> ayarlar');await page.keyboard.press('Enter');
 await page.getByLabel('Varsayılan analiz dönemi').selectOption('3');
 await page.getByLabel('Açılış sayfası').selectOption('Analytics');await page.reload();
 await expect(page.getByLabel('Finans dönemi')).toHaveValue('3');
 await expect(page.locator('.period-detail')).toContainText('3 işlem');await page.locator('.period-detail summary').click();
 await expect(page.locator('.period-detail')).toContainText('Örnek kategori');
 await page.getByLabel('Finans dönemi').selectOption('12');
 await expect(page.locator('.period-detail')).toContainText('12 işlem');
 await page.getByRole('button',{name:'Genel bakış',exact:true}).click();
 await expect(page.locator('.widget-grid')).toBeVisible();
 await page.screenshot({path:'test-results/package8.png',fullPage:true});
 expect(errors).toEqual([]);
});
