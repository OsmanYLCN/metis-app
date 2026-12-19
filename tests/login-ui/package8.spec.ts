import {test,expect} from '@playwright/test';

async function workspace(page:import('@playwright/test').Page,calendar=false,tracking=false,welcome=false){
 const events:any[]=[];
 const task={id:'a'.repeat(32),title:'Dosyaları düzenle',priority:2,dueDate:'2026-12-15',projectId:null,
   completed:false,createdAt:'2026-12-01T09:00:00Z',updatedAt:'2026-12-01T09:00:00Z'};
 if(calendar){
   for(const [i,title] of ['Haftalık plan','Sunum hazırlığı','Kitap kulübü','Yüzme','Tasarım toplantısı','Kahve','Rapor teslimi'].entries()){
     events.push({id:String(i+1).repeat(32),title,details:'',eventDate:'2026-12-'+[14,15,15,16,18,19,22][i],revision:1,
       startTime:['09:00','10:00','10:30','12:00','14:00','09:30',null][i],endTime:['10:00','11:00','11:30','13:00','15:30','10:00',null][i],
       plan:{timeZone:'Europe/Istanbul',category:i===1?'block':'event',recurrence:{frequency:'none',interval:1,weekdays:[],count:null,until:null},exceptions:[],taskId:null}});
   }
 }
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const directory=new Map<string,any>();
 const captures=new Map<string,any>();
 const expenses:any[]=[],projects:any[]=[];
 let failArchive=false;
 const details=new Map<string,any>();
 const times=new Map<string,any>();
 const changedTasks=new Map<string,any>();
 const created:any[]=[];
 const journal=new Map<string,any>();
 const goals:any[]=[];
 let financePlan:any=null;
 let scans=0,enabled=false,receiving=false;
 await page.exposeFunction('workspaceFixture',(command:string,args:any)=>{
   if(calendar){
     if(command==='events_occurrences')return {items:events.filter(e=>e.eventDate>=args.from&&e.eventDate<=args.to),truncated:false};
     if(command==='events_get')return events.find(e=>e.id===args.id);
     if(command==='events_overlaps')return 0;
     if(command==='events_commit'){const event={...args,revision:args.expectedRevision+1};const index=events.findIndex(e=>e.id===args.id);if(index<0)events.push(event);else events[index]=event;return event}
     if(command==='tasks_scheduled')return task.dueDate>=args.from&&task.dueDate<=args.to?[task]:[];
     if(command==='tasks_set_completed'){task.completed=args.completed;return task}
   }
   if(tracking){
     if(command==='goals_page')return {items:goals,total:goals.length,hasMore:false};
     if(command==='goals_create'){
       const goal={...args,revision:1,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
       goals.push(goal);return goal;
     }
     if(command==='goal_plan_get')return {digest:'plan',plan:{mode:'manual',taskIds:[],projectId:null}};
     if(command==='cadence_list'&&args.mode==='habit'){
       const items=['Su iç','Kitap oku','Yürüyüş','Günlük yaz'].map((title,i)=>{
         const target=[8,20,30,1][i];
         const history=Array.from({length:30},(_,n)=>{
           const day=new Date(Date.parse(args.day)-(29-n)*86400000).toISOString().slice(0,10);
           const value=n===29?[5,20,10,1][i]:(i+n)%4?target:0;
           return {day,value,target,scheduled:true,done:value>=target};
         });
         return {id:String(i+1).repeat(32),digest:'plan',revision:1,today:args.day,history,logs:[],scheduled:true,streak:2+i,
           payload:{mode:'habit',title,details:'',target,unit:['bardak','sayfa','dk','kez'][i],steps:[],recurrence:{frequency:'daily',interval:1,weekdays:[]}}};
       }).filter(item=>item.payload.title.includes(args.query));
       return {items,total:items.length,hasMore:false,automatic:false};
     }
   }
   switch(command){
     case 'desktop_config':return {digest:'fixture',history:[],preferences:{notifications:false,reminders:true,preview:false,quiet:true,quietStart:'22:00',quietEnd:'07:00',dailyAt:'08:00',leadMinutes:15,automationMessages:false,timeZone:'Europe/Istanbul',closeToTray:false}};
     case 'sync_status':return {enabled,receiving,paused:false,pending:0,rejected:0,mergeConflicts:0};
     case 'merge_receive':receiving=args.enabled;return;
     case 'sync_enable':enabled=args.enabled;return;
     case 'delivery_status':return {pending:0,uncertain:0,conflicts:0};
     case 'inbox_status':case 'inbox_stage':return {cursor:''};
     case 'merge_run':return {applied:0,conflicts:0,nextOffset:0};
     case 'merge_conflicts':case 'outbound_list':case 'sync_pending':case 'outbox_pending':case 'task_actions_pending':return [];
     case 'sync_scan':scans++;return {nextOffset:0,queued:0};
     case 'outbox_count':return 0;
     case 'backup_list':return {items:[],directory:'fixture',unreadable:0};
     case 'notes_list':{
       const items=[...captures.values()].filter(n=>n.payload.library.lifecycle===args.lifecycle&&
         (!args.collection||n.payload.library.collection===args.collection)&&n.payload.title.includes(args.query))
         .map(n=>({...n.payload,id:n.id,updatedAt:new Date().toISOString(),excerpt:n.payload.body}));
       return {items,total:items.length,hasMore:false,collections:[],tags:[]};
     }
     case 'notes_get':return captures.get(args.id);
     case 'notes_save':{
       if(failArchive&&args.payload.library.lifecycle==='archived'){failArchive=false;throw Error('conflict')}
       const row={...args,digest:'version-'+Math.random()};
       captures.set(row.id,row);return row;
     }
     case 'workspace_create':{
       const project={...args,revision:1,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
       projects.push(project);return project;
     }
     case 'money_save':expenses.push(args);return {...args,digest:'expense'};
     case 'work_catalog':return {items:[],hasMore:false};
     case 'outbox_statuses':return args.taskIds.map((taskId:string)=>({taskId,phase:'localOnly',revision:null}));
     case 'tasks_set_completed':{
       const saved=changedTasks.get(args.id);
       if(args.expectedUpdatedAt&&args.expectedUpdatedAt!==saved.updatedAt)throw Error('stale');
       const next={...saved,completed:args.completed,updatedAt:new Date().toISOString()};
       changedTasks.set(args.id,next);return next;
     }
     case 'time_entries':
       if(args.entry)times.set(args.entry.id,args.entry);
       if(args.remove)times.delete(args.remove);
       return [...times.values()];
     case 'tasks_list':{
       const f=args.filters;
       if(f?.date==='all'||f?.date==='range'){
         const today=new Date();
         const day=(offset:number)=>new Date(today.getTime()-today.getTimezoneOffset()*60000+offset*86400000).toISOString().slice(0,10);
         const rows=[
           ['Randevuyu teyit et',-1,3],['Haftalık alışveriş listesini hazırla',0,2],
           ['Kitap kulübü için notları düzenle',0,0],['Kütüphaneye kitapları bırak',1,1],
           ['Aylık bütçeyi gözden geçir',4,0],['Fotoğrafları yedekle',null,0]
         ].map(([title,d,priority],i)=>({id:(i+1).toString().repeat(32),title:String(title),dueDate:d===null?null:day(Number(d)),
           priority,completed:false,projectId:null,createdAt:day(-5),updatedAt:day(-2)}));
         for(const row of rows)if(!changedTasks.has(row.id))changedTasks.set(row.id,row);
         const items=rows.map(row=>changedTasks.get(row.id)).filter(t=>t.title.toLowerCase().includes(f.query.toLowerCase())&&
           (f.date==='all'||t.dueDate&&t.dueDate>=f.today&&t.dueDate<=f.week)&&
           (f.priority==='all'||f.priority==='critical'&&t.priority===3));
         if(f.sort==='latestDue')items.sort((a,b)=>(b.dueDate||'').localeCompare(a.dueDate||''));
         return {items,hasMore:false};
       }
       const items=created.filter(t=>!f||f.date==='today'&&t.dueDate===f.today||f.date==='overdue'&&t.dueDate<f.today||f.date==='week'&&t.dueDate>=f.today&&t.dueDate<=f.week);
       return {items,hasMore:false};
     }
     case 'tasks_create':{
       const stamp='2026-12-12T10:00:00Z';
       const task={...args,createdAt:stamp,updatedAt:stamp,completed:false,projectId:null};
       created.push(task);return task;
     }
     case 'workspace_summary':return {total:18+created.length,completed:12,weekTotal:14,weekCompleted:9,weekDays:[[2,2],[3,2],[2,1],[4,3],[2,1],[1,0],[0,0]],today:0,upcoming:0,overdue:0,unscheduled:0,activeProjects:0,pausedProjects:1,doneProjects:2,todayEvents:0};
     case 'goals_summary':return {total:5,active:2,paused:0,done:3,overdue:0,averageProgress:0,upcoming:[]};
     case 'tasks_get':return changedTasks.get(args.id)??task;
     case 'work_get':return {digest:'version',related:[],history:[],work:details.get(args.id)??{
       stage:'todo',description:'',estimateMinutes:0,parentId:null,lifecycle:'active',fields:[],labels:[],links:[],dependencies:[],milestones:[]
     }};
     case 'work_save':{
       details.set(args.id,args.work);
       const row=changedTasks.get(args.id),plan=args.work.taskPlan;
       if(row&&args.schedule)row.dueDate=args.schedule.after.dueDate||null;
       if(row)row.planning={stage:args.work.stage,group:plan?.group,status:plan?.status,steps:plan?.checklist.length,done:plan?.checklist.filter((s:any)=>s.done).length};
       return null;
     }
     case 'workspace_search':
       if(args.filters?.library){
         const items=[...captures.values()].filter(r=>r.payload.title.includes(args.query)).map(({id,payload:p})=>({
           id,kind:'note',route:'Notes',title:p.title,date:'2026-12-15',links:[],pinned:p.pinned,...p.library
         }));
         return {items,total:items.length,hasMore:false};
       }
       if(args.query==='Dosya')return {items:[{kind:'task',route:'Tasks',title:task.title,text:'',date:'',id:task.id}],total:1,hasMore:false};
       return {items:[{kind:'assistant',route:'Assistant',title:'Seyahat fikri',text:'',date:'',id:'a'.repeat(32)}],total:1,hasMore:false};
     case 'assistant_get':return {id:args.id,shared:false,digest:'fixture',payload:{title:'Seyahat fikri',turns:[{id:'b'.repeat(32),at:'2026-12-01T11:00:00Z',prompt:'Seyahat fikri',context:[],state:'done',provider:'demo',reply:'Örnek plan'}],actions:[],archived:false}};
     case 'assistant_context':return {items:[],digest:'context'};
     case 'finance_plan':financePlan=args.plan??financePlan;return {plan:financePlan,ledger:[],digest:'fixture'};
     case 'money_page':return {items:[],accounts:[],total:0,hasMore:false,incomeCents:0,expenseCents:0,transferCents:0,movementCount:0,unassignedCents:0,missingAccounts:0,balanced:true,expenseCategories:{}};
     case 'budgets_list':return [];
     case 'automations_list':return {rules:[],projects:[],history:[],hasMore:false};
     case 'automations_messages':return {items:[],total:0,hasMore:false};
     case 'tracking_data':{
       if(args.id){
         if(args.payload)journal.set(args.id,{id:args.id,digest:JSON.stringify(args.payload),payload:args.payload});
         else journal.delete(args.id);
       }
       return {rows:[...journal.values()],activity:{practices:[],logs:[],facts:[]}};
     }
     case 'directory_items':{
       if(args.id){
         if(args.payload)directory.set(args.id,{...args.payload,digest:'test'});
         else directory.delete(args.id);
       }
       return Array.from(directory.values());
     }
     case 'files_list':{
       const file={kind:'file',id:'b'.repeat(32),payload:{title:'Örnek belge',bytes:0,chunks:[],lifecycle:'active'},parts:[],uploaded:[]};
       const items=args.trashed||args.orderedIds&&!args.orderedIds.includes(file.id)?[]:[file];
       return {items,total:items.length,hasMore:false,folders:[]};
     }
     case 'events_occurrences':return {items:[{id:'e'.repeat(32),title:'Kitap kulübü',details:'',eventDate:args.to,startTime:'14:00',revision:1}],truncated:false};
     case 'workspace_list':return {items:args.kind==='note'&&args.sort==='recent'?[{kind:'note',id:'c'.repeat(32),title:'Okuma listem',body:'',pinned:false,state:'active',revision:1,createdAt:'2026-12-01T12:00:00Z',updatedAt:'2026-12-01T12:00:00Z'}]:[],hasMore:false};
     case 'assistant_list':case 'notifications_page':case 'cadence_list':return {items:[],hasMore:false,total:0,unread:0,truncated:false};
     case 'tasks_scheduled':case 'project_progress':return [];
     case 'finance_totals':return [{kind:'expense',category:'Örnek kategori',count:1,amountCents:1000}];
     default:return {};
   }
 });
 await page.addInitScript(()=>{(window as any).__TAURI__={core:{invoke:(cmd:string,args:any)=>(window as any).workspaceFixture(cmd,args)}};localStorage.setItem('metis-theme','dark')});
 await page.route('https://**/*',r=>r.abort());
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));
 await page.route('**/src/identity/login.ts*',async route=>{
   const response=await route.fetch();
   await route.fulfill({response,body:(await response.text())+'\nconst fixtureSession={welcome:'+welcome+',phase:"signedIn",profile:{firstName:"Deniz",lastName:"Kaya"},userId:"11111111-1111-4111-8111-111111111111",expiresAt:Date.now()+3600000,remembered:false};loginStore.readChanges=async()=>({items:[],hasMore:false});loginStore.start=()=>{};loginStore.getSnapshot=()=>fixtureSession;\n'});
 });
 await page.goto('/');
 return {errors,created,captures,expenses,events,projects,goals,failNextArchive(){failArchive=true},get scans(){return scans},get active(){return enabled&&receiving}};
}

test('personal layout, account-scoped search, quick capture, history and analytics',async({page})=>{
 const fixture=await workspace(page);
 const {errors,created}=fixture;
 await expect(page.locator('.widget-today')).toBeVisible();
 await page.setViewportSize({width:1140,height:740});
 await expect(page.locator('.release-mark')).toHaveText(/^Pre \d+\.\d+\.\d+$/);
 await expect(page.locator('.widget-progress')).toContainText('3 / 5');
 await expect(page.locator('.widget-recentNotes')).toContainText('Okuma listem');
 await expect(page.locator('.widget-files')).toContainText('Örnek belge');
 await expect(page.locator('.widget-agenda')).toContainText('Kitap kulübü');
 const dateButton=page.locator('.agenda-strip button').nth(6);
 const day=await dateButton.locator('strong').innerText();
 await dateButton.click();
 await expect(page.locator('.calendar-agenda h2')).toHaveText(new RegExp('^'+day+' '));
 await page.locator('.sidebar').getByText('Genel bakış').click();
 const inline=page.getByRole('combobox',{name:'Metis’te ara'});
 await inline.click();
 await expect(page.locator('.command-palette, .instant-search')).toHaveCount(0);
 await inline.fill('seyahat');
 await expect(page.locator('.instant-search')).toContainText('Seyahat fikri');
 await page.getByRole('button',{name:'Ayrıntılı arama'}).click();
 await expect(page.locator('.command-palette input')).toHaveValue('seyahat');
 await page.keyboard.press('Escape');
 await expect(page.locator('.command-palette')).toHaveCount(0);
 await inline.click();
 await expect(inline).toHaveValue('seyahat');
 await expect(page.locator('.instant-search')).toContainText('Seyahat fikri');
 await inline.press('Enter');
 await expect(page.locator('.chat-question')).toContainText('Seyahat fikri');
 await page.keyboard.press('Escape');
 await expect(page.locator('.assistant-drawer')).toHaveCount(0);
 await expect(page.locator('.sidebar .nav-item')).toHaveCount(8);
 await page.locator('.inbox-trigger').click();
 await expect(page.locator('.inbox-popup .notifications-board')).toBeVisible();
 await page.keyboard.press('Escape');
 await page.locator('.theme-switch').click();
 await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await page.locator('.theme-switch').click();
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 for(const [name,selector,file] of [['Notlar','.notes-library','notes'],['Projeler','.workspace-list-panel','projects'],['Takvim','.calendar-grid','calendar'],['Genel bakış','.widget-grid','overview']]){
   await page.locator('.sidebar').getByRole('button',{name:file==='projects'?'Görevler':name,exact:true}).click();
   if(file==='projects')await page.locator('.section-tabs').getByText('Projeler').click();
   await expect(page.locator(selector)).toBeVisible();
   if(file==='overview'){
     const chart=page.locator('.widget-completion');
     const week=page.locator('.widget-weekly');
     expect((await chart.boundingBox())!.y).toBe((await week.boundingBox())!.y);
     await page.setViewportSize({width:1140,height:1060});
     await page.screenshot({path:'test-results/previews.png',animations:'disabled'});
     await page.setViewportSize({width:760,height:620});
     await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
     expect((await week.boundingBox())!.y).toBeGreaterThan((await chart.boundingBox())!.y);
     await page.setViewportSize({width:1140,height:740});
   }
   if(file==='notes')await expect(page.getByText('İlk notunu yaz')).toBeVisible();
   if(file==='projects')await expect(page.locator('.workspace-list-empty')).toBeVisible();
   if(file==='calendar')await expect(page.locator('.calendar-layout')).toHaveAttribute('aria-busy','false');
   await expect(page.locator('main [role=alert]')).toHaveCount(0);
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   await page.screenshot({path:'test-results/'+file+'.png',animations:'disabled'});
   if(file==='projects'||file==='notes'){
     if(file==='notes')await page.getByRole('button',{name:'Filtrele ve sırala'}).click();
     else await page.locator('.list-options summary').click();
     await expect(page.locator(file==='notes'?'.note-filter-options select':'.list-options select').first()).toBeVisible();
     await page.locator('.library-actions .primary-button').click();
     await expect(page.locator(file==='projects'?'#workspace-title':'.notes-editor form')).toBeVisible();
     if(file==='notes'){
       await page.getByRole('button',{name:'Yaz',exact:true}).click();
       await page.getByLabel('Not başlığı').fill('Hafta sonu planı');
       await page.getByLabel('Not içeriği').fill('Cumartesi sabahı sahilde yürüyüş.\n\n');
       await page.getByLabel('Not içeriği').press('/');
       await expect(page.getByRole('listbox',{name:'Blok ekle'})).toBeVisible();
       await page.screenshot({path:'test-results/notes-writing.png',animations:'disabled'});
       await page.keyboard.press('ArrowDown');
       await page.keyboard.press('Enter');
       const body=page.getByLabel('Not içeriği');
       await expect(body).toHaveValue(/## $/);
       await body.fill('## Cumartesi\n- [x] Sahilde yürüyüş\n- [ ] Kütüphaneye uğra\n\n## Pazar\nYeni haftayı planla.');
       await page.getByRole('button',{name:'Yan yana'}).click();
       await expect(page.locator('.note-preview .note-check')).toHaveCount(2);
       await page.screenshot({path:'test-results/notes-split.png',animations:'disabled'});
       await page.setViewportSize({width:760,height:620});
       await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
       await page.setViewportSize({width:1140,height:740});
     }
     await page.getByRole('button',{name:'Kapat',exact:true}).first().click();
     if(file==='notes')await page.locator('.metis-confirm .primary-button').click();
     await expect(page.locator(selector)).toBeVisible();
   }
 }
 const menu=page.locator('.sidebar');
 const sections=page.locator('.section-tabs');
 await menu.getByText('Takip').click();
 await sections.getByText('Rutinler').click();
 await page.getByRole('button',{name:'Rutin ekle'}).click();
 await expect(page.getByRole('dialog',{name:'Rutin ekle'})).toBeVisible();
 await page.keyboard.press('Escape');
 await sections.getByText('İstatistikler').click();
 await expect(page.getByText('Planlanan günler')).toBeVisible();
 await menu.getByText('Dosyalar').click();
 await page.getByRole('button',{name:'Örnek belge · Favori'}).click();
 await sections.getByText('Favoriler').click();
 await expect(page.locator('.file-row')).toContainText('Örnek belge');
 await page.getByRole('button',{name:'Örnek belge · Favori'}).click();
 await expect(page.locator('.files-list')).toContainText('Henüz favori yok');
 await menu.getByText('Genel bakış').click();
 await expect(page.locator('.widget-finance')).toHaveCount(0);
 await expect(page.locator('.sync-indicator')).toContainText('Eşitleme etkin');
 expect(fixture.active).toBe(true);
 await expect(page.locator('.sidebar')).not.toContainText(/Kişisel alan|Veri ve eşitleme|Oturum açık/);
 await page.getByRole('button',{name:'Menüyü daralt'}).click();
 await expect(page.locator('.brand')).toBeHidden();
 await page.reload();
 await expect(page.getByRole('button',{name:'Menüyü genişlet'})).toBeVisible();
 await page.keyboard.press('Control+b');
 await expect(page.locator('.brand')).toBeVisible();
 await page.getByRole('button',{name:'Ayarlar',exact:true}).click();
 const tabs=page.getByRole('navigation',{name:'Ayar bölümleri'});
 await page.setViewportSize({width:1140,height:740});
 await page.mouse.move(0,0);
 await page.screenshot({path:'test-results/settings.png',animations:'disabled'});
 await tabs.getByText('Sol menü').click();
 await page.getByRole('switch',{name:'Takip'}).click();
 await tabs.getByText('Otomasyonlar').click();
 await expect(page.locator('.automations-board')).toBeVisible();
 await tabs.getByText('Bildirimler').click();
 await expect(page.getByLabel('Saat dilimi')).toHaveValue('Europe/Istanbul');
 await page.reload();
 await expect(page.locator('.sidebar').getByText('Takip')).toHaveCount(0);
 await page.getByRole('button',{name:'Ayarlar',exact:true}).click();
 await tabs.getByText('Görünüm').click();
 await page.getByLabel('İçerik boyutu').selectOption('120');
 await page.setViewportSize({width:760,height:620});
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByLabel('İçerik boyutu').selectOption('100');
 await page.setViewportSize({width:1140,height:740});
 await tabs.getByText('Veri ve yedekler').click();
 await expect(page.locator('h1')).toHaveText('Ayarlar');
 await expect(page.getByText('Şimdi yerel yedek al')).toBeVisible();
 await page.locator('.sidebar').getByRole('button',{name:'Genel bakış'}).click();
 await page.getByRole('button',{name:'Bölümleri düzenle'}).click();
 await page.getByRole('checkbox',{name:'Aylık finans özeti'}).check();
 await expect(page.locator('.completion-ring')).toContainText('%67');
 await expect(page.locator('.week-day')).toHaveCount(7);
 await page.getByRole('checkbox',{name:'Görev durumu',exact:true}).uncheck();
 await page.getByRole('checkbox',{name:'Kişisel karşılama'}).uncheck();
 await page.getByRole('button',{name:'Bugünün planı yukarı'}).click();
 await page.reload();
 await expect(page.locator('.widget-completion')).toHaveCount(0);
 await expect(page.locator('h1')).toHaveText('Genel bakış');
 await expect(page.locator('.widget-today + .widget-files')).toHaveCount(1);
 await expect(page.locator('.widget-finance')).toContainText('Gider');
 const connect=(online:boolean)=>page.evaluate(value=>{
   Object.defineProperty(navigator,'onLine',{configurable:true,value});
   window.dispatchEvent(new Event(value?'online':'offline'));
 },online);
 await expect(page.locator('.sync-indicator')).toContainText('Eşitleme etkin');
 await connect(false);
 const before=fixture.scans;
 await page.keyboard.press('Control+Shift+A');
 const quick=page.locator('.quick-add');await quick.getByLabel('Başlık').fill('Yeni görev');
 await page.keyboard.press('Escape');
 await page.locator('.metis-confirm .secondary-button').click();
 await expect(quick.getByLabel('Başlık')).toHaveValue('Yeni görev');
 await quick.getByLabel('Son tarih').fill('2026-12-18');await quick.getByLabel('Öncelik').selectOption('2');
 await quick.getByRole('button',{name:'Kaydet'}).click();await expect(quick.getByRole('status')).toContainText('kaydedildi');
 await expect(page.locator('.sync-indicator')).toContainText('Çevrimdışı');
 expect(fixture.scans).toBe(before);
 await connect(true);
 await expect.poll(()=>fixture.scans).toBeGreaterThan(before);
 expect(created).toHaveLength(1);expect(created[0]).toMatchObject({dueDate:'2026-12-18',priority:2,title:'Yeni görev'});
 await page.keyboard.press('Escape');
 await page.keyboard.press('Control+k');
 const palette=page.locator('.command-palette');await palette.getByLabel('Arama metni').fill('seyahat');
 await expect(palette.locator('.search-results')).toContainText('Seyahat fikri');await page.keyboard.press('Enter');
 await expect(page.locator('.chat-question')).toContainText('Seyahat fikri');
 await page.keyboard.press('Escape');await expect(page.locator('.widget-today')).toBeVisible();
 await menu.getByText('Görevler').click();
 const tasks=page.locator('.tasks-panel');
 await expect(tasks.locator('.task-open')).toHaveCount(6);
 await expect(tasks.locator('#task-filters')).toHaveCount(0);
 await page.screenshot({path:'test-results/tasks-list.png',animations:'disabled'});
 await tasks.getByRole('button',{name:/^Filtre/}).click();
 await tasks.getByRole('combobox',{name:'Öncelik',exact:true}).selectOption('critical');
 await page.screenshot({path:'test-results/tasks-filter.png',animations:'disabled'});
 await tasks.getByRole('button',{name:'Uygula'}).click();
 await expect(tasks.locator('.task-open')).toHaveCount(1);
 await tasks.getByLabel('Görevlerde ara').fill('Randevu');
 await tasks.getByRole('button',{name:'Ajanda'}).click();
 await expect(tasks.locator('summary')).toHaveCount(1);
 await expect(tasks.getByLabel('Görevlerde ara')).toHaveValue('Randevu');
 await tasks.getByRole('button',{name:'Tümünü temizle'}).click();
 await expect(tasks.locator('summary')).toHaveCount(5);
 await page.screenshot({path:'test-results/tasks-agenda.png',animations:'disabled'});
 await tasks.locator('.task-agenda button[title="Görev ekle"]').first().click();
 await expect(tasks.getByLabel('Son tarih')).toHaveValue(/^[0-9]{4}-/);
 await tasks.getByRole('button',{name:'Taslağı kapat'}).click();
 await page.locator('.metis-confirm .primary-button').click();
 await tasks.getByRole('button',{name:'Tablo'}).click();
 await expect(tasks.getByRole('table')).toBeVisible();
 await tasks.getByRole('button',{name:'Son tarih',exact:true}).click();
 await expect(tasks.locator('th').nth(2)).toHaveAttribute('aria-sort','descending');
 await expect(tasks.locator('.task-open').first()).toHaveText('Aylık bütçeyi gözden geçir');
 await page.screenshot({path:'test-results/tasks-table.png',animations:'disabled'});
 await tasks.getByRole('button',{name:/^Filtre/}).click();
 await tasks.locator('#task-filters').getByRole('combobox',{name:'Tarih',exact:true}).selectOption('range');
 await tasks.getByLabel('Başlangıç',{exact:true}).fill('2026-12-15');
 await tasks.getByLabel('Bitiş',{exact:true}).fill('2026-12-14');
 await expect(tasks.getByRole('button',{name:'Uygula'})).toBeDisabled();
 await page.setViewportSize({width:760,height:620});
 expect(await tasks.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(2);
 await page.setViewportSize({width:1140,height:740});
 await tasks.getByRole('button',{name:'Vazgeç'}).click();
 await tasks.getByRole('button',{name:'Randevuyu teyit et: düzenle'}).click();
 await expect(tasks.locator('#task-edit-title')).toHaveValue('Randevuyu teyit et');
 await tasks.getByRole('button',{name:'İptal'}).click();
 await sections.getByText('Pano',{exact:true}).click();
 await expect(page.locator('#board-filters')).toHaveCount(0);
 await page.locator('.task-board').getByRole('button',{name:'Filtre'}).click();
 await expect(page.locator('#board-filters').getByRole('combobox',{name:'Alan'})).toBeVisible();
 await sections.getByText('Görevlerim',{exact:true}).click();
 await sections.getByText('İstatistikler').click();
 await expect(page.getByText('Görev ve proje ilerlemesi')).toBeVisible();
 await page.keyboard.press('Alt+ArrowLeft');await expect(page.locator('.section-tabs [aria-current]')).toHaveText('Görevlerim');
 await expect(tasks.getByRole('button',{name:'Tablo'})).toHaveAttribute('aria-pressed','true');
 await page.keyboard.press('Alt+ArrowRight');await expect(page.locator('.section-tabs [aria-current]')).toHaveText('İstatistikler');
 await page.keyboard.press('Control+k');await palette.getByLabel('Arama metni').fill('> ayarlar');await page.keyboard.press('Enter');
 await page.getByLabel('Varsayılan analiz dönemi').selectOption('3');
 await page.getByLabel('Açılış sayfası').selectOption('Finance');await page.reload();
 await expect(page.locator('.finance-metrics')).toBeVisible();
 const selectedMonth=await page.getByLabel('Görüntülenen ay').selectOption({index:3});
 await sections.getByText('İşlemler').click();
 await expect(page.getByLabel('Görüntülenen ay')).toHaveValue(selectedMonth[0]);
 await expect(page.locator('.money-movements')).toBeVisible();
 await sections.getByText('Bütçeler').click();
 await expect(page.locator('.budget-panel')).toBeVisible();
 await sections.getByText('Raporlar').click();
 await expect(page.getByLabel('Bitiş ayı')).toHaveValue(selectedMonth[0]);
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

test('finance plan links salaries, debt payments, monthly charts and skipped occurrences',async({page})=>{
 const {errors}=await workspace(page);
 await page.setViewportSize({width:1140,height:820});
 await page.locator('.sidebar').getByText('Finans',{exact:true}).click();
 const sections=page.locator('.section-tabs');
 const dialog=page.getByRole('dialog');
 const save=async()=>{
   await dialog.getByText('Kaydet',{exact:true}).click();
   await expect(dialog).toHaveCount(0);
 };
 await sections.getByText('Maaşlar').click();
 await page.getByText('Net maaş gir',{exact:true}).click();
 await dialog.getByLabel('Yeni net maaş').fill('1000');
 await save();
 await sections.getByText('Borçlar').click();
 await page.getByText('Borç ekle',{exact:true}).click();
 await dialog.getByLabel('Borç adı').fill('Test kredi');
 await dialog.getByLabel('Başlangıç borcu').fill('450');
 await save();
 await page.getByText('Ödeme planla').click();
 await dialog.getByLabel('Tutar').fill('150');
 await dialog.getByLabel('Tekrar').selectOption('times');
 await dialog.getByLabel('Kaç ay').fill('3');
 await save();
 await expect(page.locator('.fp-debt-row')).toContainText('300,00');
 await sections.getByText('Özet').click();
 await expect(page.locator('.fp-metrics')).toContainText('850,00');
 await page.getByText('Hareket planla',{exact:true}).click();
 await dialog.getByLabel('Hareket adı').fill('Deneme');
 await dialog.getByRole('combobox',{name:'Tür',exact:true}).selectOption('daily');
 await dialog.getByLabel('Tutar').fill('30,25');
 await save();
 await expect(page.locator('.fp-metrics')).toContainText('819,75');
 await expect(page.locator('.fp-plot button')).toHaveCount(12);
 await page.getByLabel('Grafik dönemi').selectOption('future');
 await expect(page.locator('.fp-plot button')).toHaveCount(36);
 await page.getByLabel('Grafik dönemi').selectOption('past');
 await page.screenshot({path:'test-results/finance-overview.png'});
 await page.getByText('36 aylık tablo',{exact:true}).click();
 await expect(page.locator('.fp tbody tr')).toHaveCount(36);
 await sections.getByText('İşlemler').click();
 await page.getByText('Planlananlar',{exact:true}).click();
 await page.locator('.fp-rule').filter({hasText:'Deneme'}).getByText('Bu ayı atla').click();
 await expect(page.getByText('Bu aya geri al')).toBeVisible();
 await sections.getByText('Özet').click();
 await expect(page.locator('.fp-metrics')).toContainText('850,00');
 await page.getByRole('button',{name:'Önceki ay',exact:true}).click();
 await page.getByRole('button',{name:'Önceki ay',exact:true}).click();
 const previous=await page.getByLabel('Görüntülenen ay').inputValue();
 await sections.getByText('Borçlar').click();
 await page.getByText('Borç ekle',{exact:true}).click();
 await dialog.getByLabel('Borç adı').fill('Eski kredi');
 await expect(dialog.getByLabel('Borç başlangıç tarihi')).toHaveValue(previous+'-01');
 await dialog.getByLabel('Başlangıç borcu').fill('800');
 await dialog.getByLabel('Taksit planı ekle').check();
 await dialog.getByLabel('İlk taksit tarihi').fill(previous+'-02');
 await dialog.getByLabel('Taksit tutarı').fill('100');
 await dialog.getByLabel('Taksit sayısı').fill('8');
 await save();
 const oldLoan=page.locator('.fp-debt-row').filter({hasText:'Eski kredi'});
 await expect(oldLoan.locator('dl')).toContainText('700,00');
 await page.getByRole('button',{name:'Bu ay',exact:true}).click();
 await expect(oldLoan.locator('dl')).toContainText('500,00');
 await oldLoan.locator('summary').click();
 await expect(oldLoan.locator('tbody tr')).toHaveCount(36);
 await page.setViewportSize({width:760,height:620});
 expect(await page.locator('.finance-space').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 expect(errors).toEqual([]);
});

test('calendar switches dates, filters, completes tasks and adds a timed event',async({page})=>{
 const {errors}=await workspace(page,true);
 await page.setViewportSize({width:1140,height:760});
 await page.locator('.sidebar').getByText('Takvim',{exact:true}).click();
 const cal=page.locator('.calendar-layout');
 const button=(name:string)=>cal.getByRole('button',{name,exact:true});
 await page.getByLabel('Tarihe git').fill('2026-12-15');
 await expect(cal.locator('.cal-plan')).toContainText('Sunum hazırlığı');
 await page.screenshot({path:'test-results/calendar-month.png'});
 await button('Dosyaları düzenle görevini tamamla').click();
 await expect(button('Dosyaları düzenle görevini yeniden aç')).toBeVisible();
 await button('Hafta').click();
 await expect(cal.locator('.cal-track')).toHaveCount(7);
 await expect(cal.locator('.cal-timed')).toHaveCount(6);
 await page.screenshot({path:'test-results/calendar-week.png'});
 await cal.locator('.cal-track[data-selected=true] .cal-slot').nth(26).click();
 const dialog=page.getByRole('dialog');
 await expect(dialog.getByLabel('Başlangıç')).toHaveValue('13:00');
 await dialog.getByLabel('Başlık').fill('Görüşme');
 await dialog.getByText('30 dk',{exact:true}).click();
 await expect(dialog.getByLabel('Bitiş')).toHaveValue('13:30');
 await page.screenshot({path:'test-results/calendar-editor.png'});
 await button('Kaydet').click();
 await button('Gün').click();
 await expect(cal.locator('.cal-track')).toHaveCount(1);
 await expect(cal.locator('.cal-plan')).toContainText('Görüşme');
 const slot=cal.locator('.cal-timed').filter({hasText:'Görüşme'});
 await slot.scrollIntoViewIfNeeded();
 const handle=(await slot.locator('.cal-resize').boundingBox())!;
 await page.mouse.move(handle.x+5,handle.y+4);
 await page.mouse.down();
 await page.mouse.move(handle.x+5,handle.y+34,{steps:5});
 await page.mouse.up();
 await expect(slot).toHaveAttribute('title',/14:00/);
 await button('Yıl').click();
 await expect(cal.locator('.year-title')).toHaveCount(12);
 await button('Takvimler · ICS').click();
 await cal.getByText('ICS aktarımı',{exact:false}).click();
 await cal.locator('input[type=file]').setInputFiles({name:'plan.ics',mimeType:'text/calendar',buffer:Buffer.from('BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Deneme\nDTSTART;VALUE=DATE:20261217\nEND:VEVENT\nEND:VCALENDAR')});
 await expect(cal.locator('.ics-preview')).toContainText('Deneme');
 await button('Kişisel takvime ekle').click();
 await expect(cal.locator('.calendar-tools')).toContainText('1 eklendi');
 await button('Takvimler · ICS').click();
 await button('Ajanda').click();
 await button('Takvimde ara').click();
 await cal.getByLabel('Görünen tarihlerde ara').fill('gorusme');
 await expect(cal.locator('.cal-list .cal-item')).toHaveCount(1);
 await button('Aramayı kapat').click();
 await button('Takvim filtreleri').click();
 await cal.getByLabel('Odak zamanları').uncheck();
 await expect(cal.locator('.cal-list')).not.toContainText('Sunum hazırlığı');
 await button('Ay').click();
 await button('Sonraki ay').click();
 await expect(cal.getByLabel('Tarihe git')).toHaveValue('2027-01-15');
 await page.setViewportSize({width:760,height:620});
 expect(await cal.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 expect(errors).toEqual([]);
});

test('tracking views, goal creation and statistics',async({page})=>{
 const {errors}=await workspace(page,false,true);
 await page.setViewportSize({width:1140,height:760});
 await page.locator('.sidebar').getByText('Takip',{exact:true}).click();
 const tabs=page.locator('.section-tabs');
 const board=page.locator('.cadence-board');
 await expect(board.locator('.tr-row')).toHaveCount(4);
 await expect(board.locator('.tr-meter i').first()).toBeVisible();
 await page.screenshot({path:'test-results/tracking-day.png'});
 await board.getByText('30 gün',{exact:true}).click();
 await expect(board.locator('.tr-heat button')).toHaveCount(120);
 await page.screenshot({path:'test-results/tracking-history.png'});
 const historyDate=await board.getByLabel('Gün seç').inputValue();
 await board.locator('.tr-heat button').first().click();
 await expect(board.getByLabel('Gün seç')).not.toHaveValue(historyDate);
 await board.getByLabel('Plan ara').click();
 await board.getByRole('searchbox').fill('Kitap');
 await expect(board.locator('.tr-row')).toHaveCount(1);
 await tabs.getByText('Rutinler').click();
 await board.getByText('Rutin ekle').click();
 await page.getByRole('dialog').getByText('Sabah rutini').click();
 await expect(page.getByLabel('Rutin adımı')).toHaveCount(3);
 await page.getByRole('combobox',{name:'Tekrar',exact:true}).selectOption('weekly');
 await page.getByText('Hafta içi',{exact:true}).click();
 await expect(page.locator('dialog [aria-pressed=true]')).toHaveCount(5);
 await page.screenshot({path:'test-results/tracking-routine.png'});
 await page.keyboard.press('Escape');
 await page.locator('.metis-confirm .primary-button').click();
 await tabs.getByText('Hedefler').click();
 await page.getByText('Yeni hedef',{exact:true}).click();
 await page.getByLabel('Hedef adı',{exact:true}).fill('İlk yürüyüş rotam');
 await page.getByText('+%10',{exact:true}).click();
 await page.getByRole('dialog').getByText('Kaydet',{exact:true}).click();
 await expect(page.locator('.tr-goal')).toContainText('%10');
 await page.locator('.tr-goal').first().click();
 const goal=page.getByRole('dialog');
 await goal.getByText('Hedef adımları',{exact:true}).click();
 await goal.getByLabel('Yeni adım',{exact:true}).fill('İlk adım');
 await goal.getByText('Adım ekle',{exact:true}).click();
 await goal.getByLabel('İlk adım',{exact:true}).check();
 await expect(goal.locator('.jr-progress')).toContainText('%100');
 await goal.getByLabel('Kapat',{exact:true}).click();
 await tabs.getByText('Ölçümler').click();
 await page.getByRole('button',{name:'Ölçüm ekle'}).click();
 await page.getByLabel('Ölçüm adı').fill('Yürüyüş');
 await page.getByLabel('Hedef dönemi').selectOption('week');
 await page.getByLabel('Birim').fill('km');
 await page.getByLabel('Hedef miktar').fill('2,5');
 await page.getByRole('dialog').getByText('Kaydet',{exact:true}).click();
 await page.getByLabel('Yürüyüş günlük değer').fill('3');
 const journal=page.locator('.jr');
 await journal.getByText('Kaydet',{exact:true}).click();
 await expect(journal).toContainText('3 / 2,5 km');
 await expect(journal.locator('.jr-heat [data-level=done]')).toHaveCount(1);
 await tabs.getByText('Değerlendirme').click();
 await journal.getByLabel('Neler iyi gitti?').fill('İlk adım tamamlandı');
 await journal.getByText('Kaydet',{exact:true}).click();
 await expect(journal.getByText('Kaydet',{exact:true})).toBeDisabled();
 await tabs.getByText('İstatistikler').click();
 await journal.getByText('Yıllık',{exact:true}).click();
 await expect(journal.locator('.jr-bars')).toHaveCount(8);
 await journal.getByText('Raporu düzenle').click();
 await journal.getByLabel('Eklenen aktif not',{exact:true}).uncheck();
 await expect(journal.locator('.jr-bars')).toHaveCount(7);
 await journal.getByText('Ayrıntılar',{exact:true}).click();
 await expect(page.locator('.tr-bars [role=img]')).toHaveCount(7);
 await page.getByLabel('Takip dönemi').selectOption('30');
 await expect(page.locator('.tr-bars [role=img]')).toHaveCount(30);
 expect(errors).toEqual([]);
});

test('guided setup, local favorites and dashboard preferences survive reload',async({page})=>{
 await page.setViewportSize({width:760,height:620});
 const {errors,created}=await workspace(page,false,false,true);
 const dialog=page.locator('.setup-dialog');
 await expect(dialog).toBeVisible();
 await expect(dialog.locator('.setup-options button')).toHaveCount(7);
 expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 if(process.env.METIS_SETUP_CAPTURE)await page.screenshot({path:'test-results/setup.png'});
 await dialog.getByRole('button',{name:/Minimal/}).click();
 await dialog.getByText('Devam et').click();
 await dialog.getByLabel('Görünen ad').fill('Duru');
 await dialog.getByRole('button',{name:'Örnek bir gün dene'}).click();
 await dialog.getByText('Yürüyüşe çık').click();
 await expect(dialog.locator('progress')).toHaveAttribute('value','2');
 expect(created).toHaveLength(0);
 await dialog.getByText('Düzeni uygula').click();
 await expect(page.locator('h1')).toContainText('Duru');
 await expect(page.locator('.sidebar .nav-item')).toHaveCount(4);
 await expect(page.locator('.widget-today')).toBeVisible();
 await page.getByRole('button',{name:'Favorileri düzenle'}).click();
 await page.getByLabel('Favorilere kayıt ekle').fill('Dosya');
 await page.locator('.favorite-picker button').first().click();
 await page.locator('.favorite-list').getByText('Bitti').click();
 await expect(page.locator('.widget-favorites')).toContainText('Dosyaları düzenle');
 await page.getByRole('button',{name:'Bölümleri düzenle'}).click();
 await page.getByLabel('Karşılama yazısı').fill('Hoş geldin');
 await page.getByRole('button',{name:'Bugünün planı tam genişlik'}).click();
 await page.reload();
 await expect(page.locator('h1')).toHaveText('Hoş geldin, Duru');
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('.widget-today')).toHaveAttribute('data-wide','true');
 await expect(page.locator('.widget-favorites')).toContainText('Dosyaları düzenle');
 await page.locator('.sidebar').getByRole('button',{name:'Ayarlar',exact:true}).click();
 await page.getByText('Kurulumu aç →').click();
 await dialog.getByRole('button',{name:/Öğrenci/}).click();
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('.sidebar .nav-item')).toHaveCount(4);
 expect(errors).toEqual([]);
});

test('shared controls support keyboard, undo, nested pickers and draft protection',async({page})=>{
 const {errors}=await workspace(page);
 await page.setViewportSize({width:1120,height:740});
 const menu=page.locator('.sidebar');
 const tasks=menu.getByRole('button',{name:'Görevler',exact:true});
 await tasks.focus();
 await page.keyboard.press('Shift+F10');
 await page.getByRole('menuitem',{name:'Menüden gizle'}).click();
 await expect(tasks).toHaveCount(0);
 await page.keyboard.press('Control+z');
 await tasks.click();
 const title=page.getByRole('button',{name:'Randevuyu teyit et',exact:true});
 await title.click({button:'right'});
 await page.getByRole('menuitem',{name:'Tamamla'}).click();
 await expect(page.getByLabel('Randevuyu teyit et: yeniden aç')).toBeChecked();
 await page.locator('.metis-feedback').getByText('Geri al').click();
 await expect(page.getByLabel('Randevuyu teyit et: tamamla')).not.toBeChecked();
 await page.getByRole('button',{name:'Kayıt türü seç'}).click();
 await page.getByRole('menuitem',{name:'Etkinlik'}).click();
 const quick=page.locator('.quick-add');
 await quick.getByLabel('Başlık').fill('Deneme');
 await quick.getByRole('button',{name:'Tarih seç'}).click();
 await page.locator('.metis-days button:enabled').first().click();
 await expect(quick.locator('input[type=date]')).toHaveValue(/-01$/);
 await quick.getByRole('button',{name:'Saat seç'}).first().click();
 await page.locator('.metis-clock select').first().selectOption('09');
 await page.locator('.metis-clock select').last().selectOption('15');
 await page.locator('.metis-picker').getByText('Uygula').click();
 await expect(quick.locator('input[type=time]').first()).toHaveValue('09:15');
 await page.keyboard.press('Escape');
 await page.locator('.metis-confirm .secondary-button').click();
 await expect(quick.getByLabel('Başlık')).toHaveValue('Deneme');
 await page.keyboard.press('Escape');
 await page.locator('.metis-confirm .primary-button').click();
 await expect(quick).toHaveCount(0);
 await page.keyboard.press('Control+/');
 await expect(page.locator('.metis-shortcuts')).toBeVisible();
 await page.locator('.preferences').getByRole('button',{name:'Görünüm',exact:true}).click();
 await page.getByLabel('Tema',{exact:true}).selectOption('dark');
 await page.getByLabel('İçerik boyutu').selectOption('120');
 await page.getByLabel('Satır aralığı').selectOption('compact');
 await page.getByRole('switch',{name:'Hareketi azalt'}).click();
 await expect(page.locator('.app-shell')).toHaveAttribute('data-scale','120');
 await expect(page.locator('.app-shell')).toHaveAttribute('data-density','compact');
 await expect(page.locator('.app-shell')).toHaveAttribute('data-reduced-motion','true');
 await page.setViewportSize({width:780,height:610});
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(errors).toEqual([]);
});

test('capture inbox converts expenses, reminders and bookmarks with editable previews',async({page})=>{
 const state=await workspace(page,true,true);
 await page.getByRole('button',{name:'Kayıt türü seç'}).click();
 await page.getByRole('menuitem',{name:'Gelen kutusu'}).click();
 const dialog=page.locator('.quick-add');
 const capture=async(text:string)=>{
   await dialog.getByLabel('Aklında ne var?').fill(text);
   await dialog.getByText('Kutuya ekle',{exact:true}).click();
   await dialog.locator('.capture-row').filter({hasText:text}).getByText('Dönüştür').click();
 };
 await capture('Dün market 1.250,50 TL');
 await expect(dialog.getByLabel('Tutar (₺)')).toHaveValue('1250,50');
 await dialog.getByLabel('Kaydedilecek ad').fill('Market alışverişi');
 await dialog.getByLabel('Tutar (₺)').fill('320,50');
 await expect(dialog.locator('.capture-preview')).toContainText('320,50');
 state.failNextArchive();
 await dialog.getByText('Dönüştür ve kaydet').click();
 await dialog.getByText('Yalnızca arşivlemeyi dene').click();
 await expect(dialog.locator('.capture-inbox')).toContainText('Kutun boş');
 expect(state.expenses).toHaveLength(1);
 expect(state.expenses[0].payload).toMatchObject({title:'Market alışverişi',amountCents:32050,direction:'expense'});
 await capture('Her salı 09:30 kitap oku');
 await expect(dialog.getByLabel('Hatırlatma saati')).toHaveValue('09:30');
 await dialog.getByText('Dönüştür ve kaydet').click();
 await expect(dialog.locator('.capture-inbox')).toContainText('Kutun boş');
 expect(state.events.at(-1)).toMatchObject({title:'kitap oku',startTime:'09:30',plan:{category:'reminder',recurrence:{frequency:'weekly',weekdays:[2]}}});
 await capture('Kaynak https://example.org/rehber');
 await dialog.getByText('Dönüştür ve kaydet').click();
 await expect(dialog.locator('.capture-inbox')).toContainText('Kutun boş');
 expect([...state.captures.values()].at(-1).payload).toMatchObject({title:'Kaynak',body:'https://example.org/rehber',library:{collection:'Bağlantılar'}});
 for(const kind of ['Görev','Not','Proje','Hedef','Etkinlik']){
   await capture('Örnek '+kind);
   await dialog.getByRole('button',{name:kind,exact:true}).click();
   await dialog.getByText('Dönüştür ve kaydet').click();
   await expect(dialog.locator('.capture-inbox')).toContainText('Kutun boş');
 }
 expect(state.created.at(-1).title).toBe('Örnek Görev');
 expect(state.goals.at(-1).title).toBe('Örnek Hedef');
 expect(state.projects.at(-1).title).toBe('Örnek Proje');
 expect(state.events.at(-1).title).toBe('Örnek Etkinlik');
 expect([...state.captures.values()].find(n=>n.payload.title==='Örnek Not').payload.library).toMatchObject({collection:'',lifecycle:'active'});
 await page.keyboard.press('Escape');
 await page.keyboard.press('Control+Shift+i');
 await expect(dialog.getByLabel('Aklında ne var?')).toBeVisible();
 expect(state.errors).toEqual([]);
});

test('library tools preserve notes across bulk changes and restore',async({page})=>{
 const state=await workspace(page);
 for(const [letter,title] of [['c','Plan'],['d','Özet']]){
   const id=letter.repeat(32);
   state.captures.set(id,{id,digest:'1',payload:{title,body:'Taslak',state:'active',pinned:false,library:{tags:[],collection:'',lifecycle:'active'}}});
 }
 await expect(page.locator('.widget-today')).toBeVisible();
 await page.getByRole('button',{name:'Ayrıntılı arama',exact:true}).click();
 await page.locator('.global-search').getByRole('button',{name:'Kayıtları düzenle ↗'}).click();
 const lib=page.locator('section.library');
 const button=(name:string)=>lib.getByRole('button',{name,exact:true});
 const all=lib.getByRole('checkbox',{name:'Bu sayfadakileri seç'});
 await expect(lib.locator('.lib-rows li')).toHaveCount(2);
 await button('Plan favori').click();
 await button('Favoriler').click();
 await expect(lib.locator('.lib-rows li')).toHaveCount(1);
 await button('Tümü').click();
 await all.check();
 await button('Etiket').click();
 await lib.getByLabel('Etiket adı').fill('Ev');
 await button('Etiket ekle').click();
 await expect(lib.getByText('#Ev',{exact:true})).toHaveCount(2);
 await all.check();
 await button('Taşı').click();
 await lib.getByLabel('Koleksiyon adı').fill('Kişisel');
 await button('Buraya taşı').click();
 await expect(lib.locator('.lib-name small').filter({hasText:'Kişisel'})).toHaveCount(2);
 await all.check();
 state.failNextArchive();
 await button('Arşivle').click();
 await expect(lib.locator('.lib-rows li')).toHaveCount(1);
 await expect(lib.getByText('1 seçili')).toBeVisible();
 await button('Arşivle').click();
 await expect(lib.locator('.lib-rows li')).toHaveCount(0);
 await button('Arşiv').click();
 await all.check();
 await lib.locator('.lib-selection').getByText('Geri yükle').click();
 await expect(lib.locator('.lib-rows li')).toHaveCount(0);
 await button('Tümü').click();
 await button('Plan bağlantıları').click();
 await button('Not · Özet').click();
 await expect(button('Özet bağlantısını kaldır')).toBeVisible();
 await button('Kapat').click();
 await button('Filtreler').click();
 await lib.getByLabel('Kayıtlarda ara').fill('Plan');
 await button('Aramayı kaydet').click();
 await button('Temizle').click();
 await lib.locator('.lib-saved').getByText('Plan',{exact:true}).click();
 await expect(lib.locator('.lib-rows li')).toHaveCount(1);
 await button('Temizle').click();
 await all.check();
 await button('Çöpe taşı').click();
 await page.getByRole('dialog').getByRole('button',{name:'Çöpe taşı'}).click();
 await expect(lib.locator('.lib-empty')).toBeVisible();
 await button('Çöp kutusu').click();
 await all.check();
 await lib.locator('.lib-selection').getByText('Geri yükle').click();
 await expect(lib.locator('.lib-empty')).toBeVisible();
 await page.reload();
 await expect(page.locator('.widget-today')).toBeVisible();
 await page.keyboard.press('Control+Shift+k');
 await expect(lib.locator('.lib-rows li')).toHaveCount(2);
 await button('Filtreler').click();
 await expect(lib.locator('.lib-saved').getByText('Plan',{exact:true})).toBeVisible();
 for(const note of state.captures.values()){
   expect(note.payload.body).toBe('Taslak');
   expect(note.payload.library).toEqual({tags:['Ev'],collection:'Kişisel',lifecycle:'active'});
 }
 expect(state.errors).toEqual([]);
});

test('C1 task planning and saved visual filters',async({page})=>{
 const state=await workspace(page);
 await page.setViewportSize({width:1140,height:760});
 await page.locator('.sidebar').getByRole('button',{name:'Görevler',exact:true}).click();
 const root=page.locator('.tasks-panel');
 const button=(name:string)=>root.getByRole('button',{name,exact:true});
 await button('Randevuyu teyit et').click();
 const dialog=page.getByRole('dialog',{name:'Görev ayrıntıları'});
 await dialog.getByLabel('Grup',{exact:true}).fill('Okul');
 await dialog.getByLabel('Özel durum').fill('Kontrol');
 await dialog.locator('summary').filter({hasText:'Kontrol listesi'}).click();
 await button('Adım ekle').click();
 await dialog.getByLabel('Adım 1',{exact:true}).fill('Saati kontrol et');
 await dialog.getByLabel('Adım 1 tamamlandı').check();
 await button('Ayrıntıları kaydet').click();
 await expect(dialog.getByText('Ayrıntılar kaydedildi.')).toBeVisible();
 await dialog.getByText('Şablon olarak sakla').click();
 await button('Şablonu kaydet').click();
 await expect(dialog.getByText('Yeni görev menüsünde kullanabilirsin.')).toBeVisible();
 await button('Ayrıntıları kapat').click();
 await expect(root.locator('.c1-hints').first()).toContainText('1/1');
 await root.getByLabel('Gruba göre filtrele').selectOption('Okul');
 await button('Eisenhower').click();
 await expect(root.locator('.c1-matrix section').first()).toContainText('Randevuyu teyit et');
 await button('Görünümler').click();
 await root.getByLabel('Görünüm adı').fill('Okul işleri');
 await button('Görünümü kaydet').click();
 await button('Açık').click();
 await button('Takvim').click();
 await expect(root.locator('.c1-month .c1-day')).toHaveCount(42);
 const current=root.locator('.c1-month [data-c1-drop]').filter({has:page.locator('[aria-current="date"]')});
 const next=current.locator('xpath=following-sibling::div[1]');
 await current.getByText('Haftalık alışveriş listesini hazırla').dragTo(next);
 await expect(next.getByText('Haftalık alışveriş listesini hazırla')).toBeVisible();
 await button('Zaman çizelgesi').click();
 await expect(root.locator('.c1-bar').first()).toBeVisible();
 await button('Görünümler').click();
 await button('Okul işleri').click();
 await expect(root.locator('.c1-matrix .c1-record')).toHaveCount(1);
 await button('Seç').click();
 await root.getByLabel('Randevuyu teyit et seç').check();
 await root.getByLabel('Toplu işlem').selectOption('group');
 await root.getByLabel('Yeni değer').fill('Ev');
 await button('Uygula').click();
 await expect(root.locator('.c1-matrix .c1-record')).toHaveCount(0);
 await button('Yeni görev').click();
 await root.getByLabel('Görev şablonu').selectOption('Randevuyu teyit et');
 await expect(root.locator('#task-title')).toHaveValue('Randevuyu teyit et');
 expect(state.errors).toEqual([]);
});

test('C2 focus logs manual time and keeps a running stopwatch across tabs',async({page})=>{
 await workspace(page);
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 await page.locator('.sidebar').getByRole('button',{name:'Görevler',exact:true}).click();
 await button('Odak').click();
 await button('Elle ekle').click();
 await page.getByLabel('Süre (dk)').fill('17');
 await button('Süreyi kaydet').click();
 await expect(page.locator('.c2-line b')).toHaveText('00:17:00');
 await button('Kronometre').click();
 await button('Başlat').click();
 await button('Görevlerim').click();
 await page.locator('.clock-return').click();
 await button('Bitir ve kaydet').click();
 await expect(page.locator('.c2-line b')).toHaveCount(2);
});

test('E2 finance comparison, report and spreadsheet preview',async({page})=>{
 const {errors}=await workspace(page);
 await page.locator('.sidebar').getByText('Finans',{exact:true}).click();
 await page.locator('.section-tabs').getByText('Raporlar').click();
 await page.getByText('Yıllık',{exact:true}).click();
 await page.getByText('PDF raporu',{exact:true}).click();
 await expect(page.locator('.fp-print')).toBeVisible();
 await page.locator('.fp-print').getByText('Kapat').click();
 await page.getByText('Dosya aktarımı',{exact:true}).click();
 const {workbook,columns}=await import('../../apps/desktop/src/finance/exchange');
 const file=workbook([columns,['2026-01-01','Gider','Test','Deneme','12.50']]);
 await page.getByLabel('Excel veya CSV seç').setInputFiles({name:'test.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(file)});
 await expect(page.getByText(/1 yeni kayıt · 0/)).toBeVisible();
 await page.getByText('Onayla ve ekle').click();
 await expect(page.getByText('1 hareket kaydedildi.')).toBeVisible();
 expect(errors).toEqual([]);
});

test('F1 contacts and reading list',async({page})=>{
 const {errors}=await workspace(page);
 await page.locator('.sidebar').getByText('Dosyalar',{exact:true}).click();
 const tabs=page.locator('.section-tabs');
 await tabs.getByText('Rehber').click();
 await page.getByText('Kişi ekle',{exact:true}).click();
 const form=page.locator('form.dir-form');
 await form.getByLabel('Ad soyad').fill('Test');
 await form.getByText('Kaydet').click();
 await expect(page.locator('.dir-row')).toContainText('Test');
 await tabs.getByText('Okuma listesi').click();
 await page.getByText('Bağlantı ekle',{exact:true}).click();
 await form.getByLabel('Başlık').fill('Kitap');
 await form.getByLabel('Web adresi').fill('example.org');
 await form.locator('select').selectOption({label:'Test'});
 await form.getByText('Kaydet').click();
 await expect(page.locator('.dir-row')).toContainText('example.org');
 await page.getByText('Okundu işaretle').click();
 await expect(page.getByText('Okundu ✓')).toBeVisible();
 expect(errors).toEqual([]);
});
