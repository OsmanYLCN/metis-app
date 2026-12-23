import {test,expect} from '@playwright/test';

async function workspace(page:import('@playwright/test').Page,calendar=true,tracking=true){
 const events:any[]=[];
 const sample=[
   [1,'Aylık plan',9],[2,'Yüzme',10],[3,'Okuma',14],[4,'Sunum',11],[5,'Yürüyüş',10],
   [7,'Ekip',9],[7,'Rapor',11],[9,'Diş hekimi',10],[10,'Atölye',13],[11,'Yüzme',11],[12,'Kitap fuarı',9],
   [14,'Haftalık plan',9],[14,'Tasarım',11],[15,'Sunum',10],[15,'Öğle arası',12],[16,'Atölye',9],[16,'Proje',13],
   [17,'Toplantı',9],[17,'Hazırlık',11],[17,'Kitap kulübü',15],[18,'Yüzme',10],[18,'Rapor',13],[19,'Kahvaltı',11],[20,'Gezi',10],
   [21,'Alışveriş',11],[22,'Okuma',12],[23,'Sinema',17],[24,'Atölye',11],[25,'Konser',19],[26,'Fotoğraf',10],[28,'Bütçe',12],[30,'Planlama',14],[31,'Aile yemeği',18]
 ];
 const pad=(n:number)=>String(n).padStart(2,'0');
 const salaries={'2026-01':3200000,'2026-07':3650000};
 const rules:any[]=[];
 function add(kind:string,date:string,amount:number,title:string,count=1,target=''){
   rules.push({id:(1000+rules.length).toString().padStart(32,'0'),date,kind,amount:amount*100,title,count,target,memo:'',skip:[]});
 }
 add('fixed','2026-01-02',14800,'Kira',0);
 add('payment','2026-01-05',2500,'Taksit',0,'d'.repeat(32));
 [9400,11000,17400,8000,8950,19300,11700,11800,24000,12200,13500].forEach((n,i)=>add('daily','2026-'+pad(i+1)+'-08',n,'Günlük giderler'));
 [750,310,455,90,790,350,75,610,405,320,145,190,600,320,175,225,350].forEach((n,i)=>add('daily','2026-12-'+pad(i+1),n,'Harcama'));
 const samplePlan={start:'2026-01',opening:1100000,payday:1,cardDay:15,autoCard:true,salaries,rules,debts:[{id:'d'.repeat(32),startDate:'2026-01-01',title:'Kredi',kind:'loan',opening:3600000,limit:null,rate:0}]};
 const task={id:'a'.repeat(32),title:'Kitap kulübü için notları düzenle',priority:1,dueDate:'2026-12-17',projectId:null,
   completed:false,createdAt:'2026-12-01T09:00:00Z',updatedAt:'2026-12-01T09:00:00Z'};
 if(calendar){
   sample.forEach(([d,title,h],i)=>events.push({id:(i+10).toString().padStart(32,'0'),title,details:'',eventDate:'2026-12-'+pad(+d),revision:1,
         startTime:pad(+h)+':00',endTime:pad(+h+1)+':00',plan:{timeZone:'Europe/Istanbul',category:['Hazırlık','Tasarım','Rapor','Okuma','Proje','Sunum','Planlama'].includes(title)?'block':'event',recurrence:{frequency:'none',interval:1,weekdays:[],count:null,until:null},exceptions:[],taskId:null}}));
 }
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const created:any[]=[];
 const goals:any[]=[];
 let financePlan:any=samplePlan;
 let scans=0,enabled=true,receiving=true;
 await page.exposeFunction('workspaceFixture',(command:string,args:any)=>{
   if(command==='device_lock')return null;
   if(calendar){
     if(command==='events_occurrences')return {items:events.filter(e=>e.eventDate>=args.from&&e.eventDate<=args.to),truncated:false};
     if(command==='events_get')return events.find(e=>e.id===args.id);
     if(command==='events_overlaps')return 0;
     if(command==='events_commit'){const event={...args,revision:1};events.push(event);return event}
     if(command==='tasks_scheduled')return ['Sunum dosyasını paylaş','Haftalık alışveriş listesini hazırla',task.title,'Kütüphane','Bütçe','Yedekleme','Malzeme al','Gezi rotası'].map((title,i)=>({...task,id:String(i+1).repeat(32),title,priority:[3,2,1,1,2,1,2,0][i],dueDate:'2026-12-'+[17,17,17,18,21,22,23,24][i]})).filter(t=>t.dueDate>=args.from&&t.dueDate<=args.to);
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
           const value=n===29?[5,20,10,1][i]:((n*29+i*7+n*i)%17)<[3,6,7,4][i]?(n%2?0:Math.floor(target/2)):target;
           return {day,value,target,scheduled:true,done:value>=target};
         });
         return {id:String(i+1).repeat(32),digest:'plan',revision:1,today:args.day,history,logs:[],scheduled:true,streak:history.slice(0,history[29].done?30:29).reverse().findIndex(h=>!h.done),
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
     case 'notes_list':return {items:[],total:0,hasMore:false,collections:[],tags:[]};
     case 'work_catalog':return {items:[],hasMore:false};
     case 'outbox_statuses':return args.taskIds.map((taskId:string)=>({taskId,phase:'localOnly',revision:null}));
     case 'tasks_list':{
       const f=args.filters;
       if(f?.date==='all'||f?.date==='range'){

         const day=(offset:number)=>new Date(Date.parse('2026-12-17')+offset*86400000).toISOString().slice(0,10);
         const rows=[
           ['Sunum dosyasını paylaş',0,3],['Haftalık alışveriş listesini hazırla',0,2],
           ['Kitap kulübü için notları düzenle',0,1],['Kütüphaneye kitapları bırak',1,1],
           ['Aylık bütçeyi gözden geçir',4,2],['Fotoğrafları yedekle',5,1],['Atölye için malzeme al',6,2],['Gezi rotasını belirle',7,0]
         ].map(([title,d,priority],i)=>({id:(i+1).toString().repeat(32),title:String(title),dueDate:d===null?null:day(Number(d)),
           priority,completed:false,projectId:[1,2,3,3,2,4,1,4][i].toString().repeat(32),createdAt:day(i-8),updatedAt:day(0)}));
         const items=rows.filter(t=>t.title.toLowerCase().includes(f.query.toLowerCase())&&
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
     case 'workspace_summary':return {total:32,completed:24,weekTotal:23,weekCompleted:14,weekDays:[[3,3],[5,5],[4,4],[5,2],[3,0],[2,0],[1,0]],today:3,upcoming:5,overdue:0,unscheduled:0,activeProjects:4,pausedProjects:0,doneProjects:4,todayEvents:3};
     case 'goals_summary':return {total:5,active:2,paused:0,done:3,overdue:0,averageProgress:58,upcoming:[]};
     case 'workspace_search':return {items:[{kind:'assistant',route:'Assistant',title:'Seyahat fikri',text:'',date:'',id:'a'.repeat(32)}],total:1,hasMore:false};
     case 'assistant_get':return {id:args.id,shared:false,digest:'fixture',payload:{title:'Seyahat fikri',turns:[{id:'b'.repeat(32),at:'2026-12-01T11:00:00Z',prompt:'Seyahat fikri',context:[],state:'done',provider:'demo',reply:'Örnek plan'}],actions:[],archived:false}};
     case 'assistant_context':return {items:[],digest:'context'};
     case 'finance_plan':financePlan=args.plan??financePlan;return {plan:financePlan,ledger:[],digest:'fixture'};
     case 'money_page':return {items:[],accounts:[],total:0,hasMore:false,incomeCents:0,expenseCents:0,transferCents:0,movementCount:0,unassignedCents:0,missingAccounts:0,balanced:true,expenseCategories:{}};
     case 'budgets_list':return [];
     case 'automations_list':return {rules:[],projects:[],history:[],hasMore:false};
     case 'automations_messages':return {items:[],total:0,hasMore:false};
     case 'files_list':{
       const file={kind:'file',id:'b'.repeat(32),payload:{title:'Örnek belge',bytes:0,chunks:[],lifecycle:'active'},parts:[],uploaded:[]};
       const items=args.trashed||args.orderedIds&&!args.orderedIds.includes(file.id)?[]:[file];
       return {items,total:items.length,hasMore:false,folders:[]};
     }
     case 'events_occurrences':return {items:[{id:'e'.repeat(32),title:'Kitap kulübü',details:'',eventDate:args.to,startTime:'14:00',revision:1}],truncated:false};
     case 'workspace_list':return {items:args.kind==='project'?['Atölye','Ev','Kitap kulübü','Gezi'].map((title,i)=>({kind:'project',id:(i+1).toString().repeat(32),title,body:'',pinned:false,state:'active',revision:1,createdAt:'2026-12-01T12:00:00Z',updatedAt:'2026-12-01T12:00:00Z'})):args.kind==='note'&&args.sort==='recent'?[{kind:'note',id:'c'.repeat(32),title:'Okuma listem',body:'',pinned:false,state:'active',revision:1,createdAt:'2026-12-01T12:00:00Z',updatedAt:'2026-12-01T12:00:00Z'}]:[],hasMore:false};
     case 'assistant_list':case 'notifications_page':case 'cadence_list':return {items:[],hasMore:false,total:0,unread:0,truncated:false};
     case 'tasks_scheduled':case 'project_progress':return [];
     case 'finance_totals':return [{kind:'expense',category:'Örnek kategori',count:1,amountCents:1000}];
     default:return {};
   }
 });
 await page.addInitScript(()=>{(window as any).__TAURI__={window:{getCurrentWindow:()=>({isMaximized:async()=>false})},core:{invoke:(cmd:string,args:any)=>(window as any).workspaceFixture(cmd,args)}};localStorage.setItem('metis-theme','dark');localStorage.setItem('metis-layout-v1',JSON.stringify({order:['completion','weekly','metrics','agenda','progress','files'],hidden:['files','today','recentNotes','notes','goals','overdue','habits','reminders','projects','finance','upcoming']}))});
 await page.route('https://**/*',r=>r.abort());
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));
 await page.route('**/src/identity/login.ts*',async route=>{
   const response=await route.fetch();
   await route.fulfill({response,body:(await response.text())+'\nconst fixtureSession={phase:"signedIn",profile:{firstName:"Deniz",lastName:"Kaya"},userId:"11111111-1111-4111-8111-111111111111",expiresAt:Date.now()+3600000,remembered:false};loginStore.readChanges=async()=>({items:[],hasMore:false});loginStore.start=()=>{};loginStore.getSnapshot=()=>fixtureSession;\n'});
 });
 await page.route('**/showcase',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:markup}));
 await page.clock.setFixedTime(new Date('2026-12-17T11:05:00+03:00'));
 await page.goto('/showcase');
 return {errors,created,get scans(){return scans},get active(){return enabled&&receiving}};
}


import fs from 'node:fs';
import {version} from '../../apps/desktop/src-tauri/tauri.conf.json';
const markup=`<!doctype html><html lang="tr"><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;background:#101114;color:#fafafa;font-family:'Segoe UI',sans-serif;overflow:hidden;--rgb:158,193,252;--ink:rgb(var(--rgb))}
main{position:absolute;inset:0;background:
 radial-gradient(ellipse 66% 85% at 93% -22%,rgba(var(--rgb),.68),transparent 76%),
 radial-gradient(ellipse 41% 72% at 35% 112%,rgba(var(--rgb),.49),transparent 76%),
 radial-gradient(ellipse 22% 60% at 101% 54%,rgba(var(--rgb),.3),transparent),
 linear-gradient(118deg,#101114 0%,#12141b 50%,#1c2029 100%)}
#ribbon{position:absolute;inset:0;color:var(--ink);width:100%;height:100%}
header,footer,.copy{position:absolute;left:70px}
header{display:flex;align-items:center;gap:14px;top:75px;font-size:42px;letter-spacing:-2px;font-weight:650}
header svg{width:52px;height:52px;margin-left:-4px}
.copy{width:421px;top:47.3%;transform:translateY(-50%)}
.category{display:flex;align-items:center;gap:17px;font-size:16px;font-weight:650;letter-spacing:3.2px;text-transform:uppercase;color:var(--ink)}
.category:before{content:"";background:currentColor;width:39px;height:2px}
h1{font-weight:600;letter-spacing:-4px;font-size:76px;line-height:1.07;margin:30px 0 32px}
em{font-family:Georgia;display:block;letter-spacing:-3.6px;font-weight:400;color:var(--ink)}
p{color:#d0d1d8;line-height:1.54;margin:0;width:376px;font-size:24px;letter-spacing:-.38px;font-weight:400;text-wrap:pretty}
footer{bottom:75px;display:flex;gap:14px;align-items:center;color:#e3e4ec;font-size:15px;font-weight:500;letter-spacing:1px}
footer b{width:103px;height:2px;background:#ffffff32}
footer i{display:block;height:100%;width:20%;background:var(--ink)}
footer span:last-child{opacity:.68}
.frame{position:absolute;right:64px;top:75px;width:1160px;height:822px;overflow:hidden;background:#212121;border-radius:16px;box-shadow:0 0 0 1px #ffffff51,0 46px 100px -28px #000a,0 10px 30px #0004}
iframe{border:0;display:block;width:100%;height:100%;transform-origin:top left}
</style><main></main>
<svg id="ribbon" viewBox="0 0 1728 972" fill="none" stroke="currentColor" stroke-width=".95"></svg>
<header><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55"><path d="M2.5 6 12 2l9.5 4L12 10 2.5 6ZM2.5 11.5l9.5 4 9.5-4M2.5 17l9.5 4 9.5-4"/></svg>Metis<small style="font-size:17px;letter-spacing:0;opacity:.65">Pre ${version}</small></header>
<div class="copy"><div class="category"></div><h1></h1><p></p></div>
<footer><span id="n"></span><b><i></i></b><span>05</span></footer>
<div class="frame"><iframe src="/"></iframe></div></html>`;
const slides=[
 ['01-genel-bakis','Genel bakış','Gününe','göz at.','Bugünkü planını, haftalık ilerlemeni ve hedeflerini tek ekranda gör.','175,193,255',1],
 ['02-gorevler','Görevler','Önceliğini','belirle.','Görevlerini projelere ayır. Son tarihe veya önceliğe göre sırala.','255,185,139',1],
 ['03-takvim','Takvim','Haftanı','düzenle.','Toplantılarını ve görevlerini bir arada gör. Odaklanacağın saatleri takvimde ayır.','193,171,255',.96],
 ['04-takip','Takip','Her gün','bir adım.','Alışkanlıklarını işaretle, rutinlerini düzenle. Son 30 gündeki ilerlemeni gör.','146,203,255',.935],
 ['05-finans','Finans','Bütçeni','planla.','Günlük harcamalarını izle. Taksitlerinin gelecek aylara etkisini gör.','149,225,204',1],
] as const;
test('Metis desktop gallery',async({page})=>{
 const {errors}=await workspace(page);
 const app=page.frameLocator('iframe');
 const output='work/gallery';
 fs.mkdirSync(output,{recursive:true});
 await expect(app.locator('.week-plot')).toBeVisible().catch(async error=>{
   console.log(errors, (await app.locator('body').innerText()).slice(0,180));
   throw error;
 });
 for(const [index,slide] of slides.entries()){
   const [file,category,headline,em,copy,rgb,scale]=slide;
   await page.evaluate(({index,category,headline,em,copy,rgb,scale})=>{
     const $=(sel:string)=>document.querySelector<HTMLElement>(sel)!;
     document.body.style.setProperty('--rgb',rgb);
     $('.category').textContent=category;
     $('h1').textContent=headline;
     const italic=document.createElement('em');italic.textContent=em;$('h1').append(italic);
     $('p').textContent=copy;
     $('#n').textContent='0'+(index+1);
     $('footer i').style.marginLeft=index*20+'%';
     const fr=$('iframe');fr.style.transform='scale('+scale+')';fr.style.width=fr.style.height=100/scale+'%';
     let paths='';
     for(let i=0;i<38;i++){
       const a=i/37;
       const d='M -40 '+(704+142*a+index*6)+' C 190 '+(710-100*a)+' 310 '+(1190-305*a)+' 690 '+(853-126*a)+' S 1570 '+(1350-a*450)+' 1850 '+(250+480*a);
       paths+='<path d="'+d+'" opacity="'+(.12+.23*Math.sin(Math.PI*a))+'"/>';
       paths+='<path d="M 860 -80 Q 1540 '+(-79+7*i)+' 1800 '+(384-10*i)+'" opacity=".17"/>';
     }
     $('#ribbon').innerHTML=paths;
   },{index,category,headline,em,copy,rgb,scale});
   if(index===3)await app.locator('.sidebar-toggle').click();
   if(index)await app.locator('.sidebar').getByText(category,{exact:true}).click();
   if(index===1){
     await app.locator('.tasks-panel').getByRole('button',{name:'Tablo'}).click();
     await expect(app.locator('.task-sheet tbody tr').first()).toBeVisible();
   }
   if(index===2){
     await expect(app.locator('.cal-grid')).toBeVisible();
     await app.locator('.sidebar-toggle').click();
   }
   if(index===3){
     await app.locator('.cadence-board').getByText('30 gün',{exact:true}).click();
     await expect(app.locator('.tr-heat button')).toHaveCount(120);
   }
   if(index===4)await expect(app.locator('.fp-plot button')).toHaveCount(12);
   await page.mouse.move(0,0);
   await page.evaluate(()=>document.fonts.ready);
   await page.waitForTimeout(750);
   console.log(file,await app.locator('main').innerText().then(s=>s.substring(0,95)));
   await page.screenshot({path:output+'/'+file+'.png',animations:'disabled'});
 }
 expect(errors).toEqual([]);
});
