import {test,expect} from '@playwright/test';
test('calendar edits the series base and goal sources persist',async({page})=>{
 const id='e'.repeat(32),project='c'.repeat(32),goalId='f'.repeat(32),owner={projectRef:'test-project',userId:'11111111-1111-4111-8111-111111111111'};
 const now=new Date(),day=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`,seed=day.slice(0,8)+'01';
 let event:any={id,title:'Focus series',details:'',eventDate:seed,startTime:'09:00',endTime:'10:00',revision:1,createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z',plan:{timeZone:'Europe/Istanbul',recurrence:{frequency:'daily',interval:1,weekdays:[],until:null,count:null},exceptions:[],taskId:null,category:'event'}};
 let plan:any={mode:'manual',taskIds:[],projectId:null};
 const goal:any={id:goalId,title:'Release goal',description:'',state:'active',targetDate:null,progress:25,revision:1,createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z',source:{mode:'manual',percent:25,total:0,completed:0,missing:0}};
 await page.exposeFunction('planningTestBridge',(command:string,args:any)=>{
  if(command==='events_occurrences')return {items:[{...event,eventDate:day,occurrenceDate:day}],truncated:false};
  if(command==='events_get')return event;
  if(command==='events_commit'){event={...event,...args,revision:event.revision+1};return event}
  if(command==='tasks_scheduled')return [];
  if(command==='workspace_list')return {items:[],hasMore:false};
  if(command==='events_overlaps')return 0;
  if(command==='goals_page')return {items:[goal],total:1,hasMore:false};
  if(command==='goals_summary')return {total:1,active:1,paused:0,done:0,overdue:0,averageProgress:25,upcoming:[goal]};
  if(command==='goals_get')return goal;
  if(command==='goal_plan_get')return {plan,digest:'fixture'};
  if(command==='goal_plan_save'){plan=structuredClone(args.plan);goal.source={mode:plan.mode,percent:50,total:2,completed:1,missing:0};return null;}
  if(command==='work_catalog')return {items:[{id:project,kind:'project',title:'Launch project'}],hasMore:false};
  return null;
 });
 await page.addInitScript(()=>{(window as any).__TAURI__={core:{invoke:(c:string,a:any)=>(window as any).planningTestBridge(c,a)}}});
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));await page.route('https://**/*',r=>r.abort());await page.goto('/');
 await page.evaluate(async(owner)=>{
  await import('/src/styles.css');document.documentElement.dataset.theme='dark';document.getElementById('root')!.style.display='none';
  const host=document.createElement('div');host.style.padding='24px';document.body.append(host);
  const rm=await import('/node_modules/.vite/deps/react.js'),React=rm.default??rm,dm=await import('/node_modules/.vite/deps/react-dom_client.js'),createRoot=(dm.default??dm).createRoot;
  const {CalendarBoard}=await import('/src/calendar/CalendarView.tsx');const {GoalBoard}=await import('/src/goals/GoalsView.tsx');
  createRoot(host).render(React.createElement(React.Fragment,null,React.createElement(CalendarBoard,{owner,onTasks:()=>{},initialId:''}),React.createElement(GoalBoard,{owner,initialId:''})));
 },owner);
 await page.getByRole('button',{name:'Focus series',exact:true}).click();
 await expect(page.getByLabel('Tarih',{exact:true})).toHaveValue(seed);
 await page.getByRole('combobox',{name:'Tür',exact:true}).selectOption('block');
 await page.getByRole('button',{name:'Kaydet',exact:true}).click();
 await expect.poll(()=>event.plan.category).toBe('block');expect(event.eventDate).toBe(seed);
 await page.getByRole('button',{name:'Focus series',exact:true}).click();
 await page.getByRole('button',{name:'Bu tekrarı atla',exact:true}).click();
 await expect.poll(()=>event.plan.exceptions.length).toBe(1);expect(event.plan.exceptions[0].date).toBe(day);
 await page.getByRole('button').filter({hasText:'Release goal'}).first().click();
 await page.getByRole('combobox',{name:'Nasıl hesaplansın?'}).selectOption('project');
 await page.getByRole('combobox',{name:'Proje seç',exact:true}).selectOption(project);
 await page.getByRole('button',{name:'İlerleme kaynağını kaydet'}).click();
 await expect.poll(()=>plan.projectId).toBe(project);await expect(page.getByText('%50 · 1/2 görev',{exact:true})).toBeVisible();
 await page.screenshot({path:'test-results/package-3-planning.png',fullPage:true});
});
