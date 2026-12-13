import {test,expect} from '@playwright/test';
test('habits, routine steps and task generation use the selected plan',async({page})=>{
 const owner={projectRef:'test-project',userId:'11111111-1111-4111-8111-111111111111'};
 const records:any[]=[];let automatic=false,generated=0;
 await page.exposeFunction('cadenceTestBridge',(command:string,args:any)=>{
  if(command==='cadence_list')return {items:records.filter(r=>r.payload.mode===args.mode).map(r=>({...r,today:args.day,scheduled:true,history:[{day:args.day,scheduled:true,value:r.logs.reduce((n:number,l:any)=>n+l.payload.value,0),target:r.payload.mode==='routine'?r.payload.steps.length:r.payload.target,done:r.logs.reduce((n:number,l:any)=>n+l.payload.value,0)>=(r.payload.mode==='routine'?r.payload.steps.length:r.payload.target)}]})),total:records.length,hasMore:false,automatic};
  if(command==='cadence_save'){let r=records.find(v=>v.id===args.id);if(!r){r={id:args.id,revision:0,logs:[],streak:0,task:null,generated:false};records.push(r)}Object.assign(r,{payload:structuredClone(args.payload),digest:String(++r.revision)});return r}
  if(command==='cadence_check'){const r=records.find(v=>v.id===args.id),old=r.logs.find((v:any)=>v.payload.stepId===args.step);expect(args.expected).toBe(old?.digest??'');const log={id:args.step,digest:'checked',payload:{title:r.payload.title,ruleId:r.id,day:args.day,stepId:args.step,value:args.value,target:r.payload.mode==='routine'?r.payload.steps.length:r.payload.target}};if(old)Object.assign(old,log);else r.logs.push(log);return log}
  if(command==='cadence_auto'){automatic=args.enabled;return null}
  if(command==='cadence_generate'){const r=records.find(v=>v.id===args.id);r.task={id:'f'.repeat(32),title:r.payload.title,completed:false};r.generated=true;generated++;return {created:1,skipped:0,blocked:0}}
  if(command==='work_catalog')return {items:[],hasMore:false};
  return null;
 });
 await page.addInitScript(()=>{(window as any).__TAURI__={core:{invoke:(c:string,a:any)=>(window as any).cadenceTestBridge(c,a)}}});
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));await page.route('https://**/*',r=>r.abort());await page.goto('/');
 await page.evaluate(async(owner)=>{
  await import('/src/styles.css');document.documentElement.dataset.theme='dark';document.getElementById('root')!.style.display='none';
  const host=document.createElement('div');host.style.padding='24px';document.body.append(host);
  const rm=await import('/node_modules/.vite/deps/react.js'),React=rm.default??rm,dm=await import('/node_modules/.vite/deps/react-dom_client.js'),createRoot=(dm.default??dm).createRoot;
  const {CadenceBoard}=await import('/src/cadence/CadenceView.tsx');const root=createRoot(host);
  (window as any).showTracking=(initialMode:string)=>root.render(React.createElement(CadenceBoard,{owner,initialMode,key:initialMode}));
  (window as any).showTracking('habit');
 },owner);
 const form=page.locator('form.cadence-editor');
 await page.getByRole('button',{name:'Alışkanlık ekle',exact:true}).click();
 await form.getByLabel('Başlık',{exact:true}).fill('Kitap oku');await form.getByLabel('Günlük hedef').fill('2');
 await form.getByRole('button',{name:'Planı kaydet'}).click();await expect.poll(()=>records.length).toBe(1);
 const habit=page.locator('article').filter({has:page.getByRole('heading',{name:'Kitap oku',exact:true})});
 await habit.getByTitle('Miktar gir').click();
 await habit.getByLabel('Miktar').fill('1');await habit.getByText('Kaydet').click();
 await expect(habit).toContainText('1 / 2');
 await habit.getByRole('button',{name:'Tamamla',exact:true}).click();await expect(habit.getByRole('button',{name:'Geri al',exact:true})).toBeVisible();expect(records[0].logs[0].payload.value).toBe(2);
 await page.evaluate(()=>(window as any).showTracking('routine'));
 await page.getByRole('button',{name:'Rutin ekle',exact:true}).click();await form.getByLabel('Başlık',{exact:true}).fill('Sabah rutini');
 await form.getByRole('button',{name:'Adım ekle'}).click();await form.getByLabel('Rutin adımı').fill('Masayı hazırla');await form.getByRole('button',{name:'Planı kaydet'}).click();
 await page.getByRole('checkbox',{name:'Masayı hazırla',exact:true}).click();await expect(page.getByRole('checkbox',{name:'Masayı hazırla',exact:true})).toBeChecked();await expect.poll(()=>records[1]?.logs.length).toBe(1);expect(records[1].logs[0].payload.stepId).toBe(records[1].payload.steps[0].id);
 await page.evaluate(()=>(window as any).showTracking('task'));
 await page.getByRole('button',{name:'Tekrar ekle',exact:true}).click();await form.getByLabel('Başlık',{exact:true}).fill('Haftayı planla');await form.getByRole('button',{name:'Planı kaydet'}).click();
 await page.getByRole('button',{name:'Bu günün görevini oluştur'}).click();await expect(page.getByRole('button',{name:'Oluşturulan görevi aç'})).toBeVisible();expect(generated).toBe(1);
 await expect(form).toHaveCount(0);
 await page.screenshot({path:'test-results/package-3-cadence.png',fullPage:true});
});
