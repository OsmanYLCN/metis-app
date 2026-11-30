import {test,expect} from '@playwright/test';
test('accounts, exact cents, transfer and reasoned cancellation',async({page})=>{
 const owner={projectRef:'test-project',userId:'11111111-1111-4111-8111-111111111111'},records:any[]=[];
 await page.exposeFunction('moneyTestBridge',(command:string,args:any)=>{
  if(command==='money_save'){let r=records.find(v=>v.id===args.id);if(!r){r={id:args.id,kind:args.kind,history:[],digest:'0'};records.push(r)}r.history.unshift({before:r.payload??null,after:args.payload,at:'2026-11-30T10:00:00Z'});r.payload=structuredClone(args.payload);r.digest=String(Number(r.digest)+1);return r}
  if(command==='money_get')return records.find(v=>v.id===args.id);
  if(command==='money_page')return {items:records.filter(v=>v.kind!=='account'&&(args.showVoid||!(v.payload.book?.voided??v.payload.voided))),accounts:records.filter(v=>v.kind==='account').map(v=>({...v,balanceCents:v.payload.openingCents})),total:records.filter(v=>v.kind!=='account').length,hasMore:false,incomeCents:0,expenseCents:0,transferCents:0,movementCount:0,unassignedCents:0,missingAccounts:0,balanced:true};
  if(['finance_totals','budgets_list'].includes(command))return [];
  return null;
 });
 await page.addInitScript(()=>{(window as any).__TAURI__={core:{invoke:(c:string,a:any)=>(window as any).moneyTestBridge(c,a)}}});
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));await page.route('https://**/*',r=>r.abort());await page.goto('/');
 await page.evaluate(async(owner)=>{
  await import('/src/styles.css');document.documentElement.dataset.theme='dark';document.getElementById('root')!.style.display='none';const host=document.createElement('div');host.style.padding='24px';document.body.append(host);
  const rm=await import('/node_modules/.vite/deps/react.js'),React=rm.default??rm,dm=await import('/node_modules/.vite/deps/react-dom_client.js'),createRoot=(dm.default??dm).createRoot;const {MoneyBoard}=await import('/src/finance/MoneyBoard.tsx');createRoot(host).render(React.createElement(MoneyBoard,{owner}));
 },owner);
 const form=page.locator('form.money-editor');
 for(const title of ['Banka hesabı','Cüzdan']){await page.getByRole('button',{name:'Hesap ekle',exact:true}).click();await form.getByLabel('Başlık',{exact:true}).fill(title);await form.getByRole('button',{name:'Kaydet',exact:true}).click();await expect.poll(()=>records.filter(v=>v.kind==='account'&&v.payload.title===title).length).toBe(1);await expect(page.locator('.money-account').filter({hasText:title})).toBeVisible();}
 await page.getByRole('button',{name:'Gelir / gider',exact:true}).click();await form.getByLabel('Başlık',{exact:true}).fill('Kitap');await form.getByLabel('Kategori',{exact:true}).fill('Eğitim');await form.getByLabel('Tutar (₺)',{exact:true}).fill('123,45');await form.getByRole('combobox',{name:'İşlemin hesabı'}).selectOption(records[0].id);await form.getByRole('button',{name:'Kaydet',exact:true}).click();await expect.poll(()=>records.find(v=>v.kind==='finance')?.payload.amountCents).toBe(12345);
 await form.getByLabel('Düzeltme nedeni').fill('Çift kayıt');await form.getByRole('checkbox',{name:'Kaydı iptal et (geçmişi korunur)'}).check();await form.getByRole('button',{name:'Kaydet',exact:true}).click();await expect.poll(()=>records.find(v=>v.kind==='finance')?.payload.book.voided).toBe(true);
 await page.getByRole('button',{name:'Transfer',exact:true}).click();await form.getByLabel('Başlık',{exact:true}).fill('Nakit ayır');await form.getByRole('combobox',{name:'Gönderen hesap'}).selectOption(records[0].id);await form.getByRole('combobox',{name:'Alan hesap'}).selectOption(records[1].id);await form.getByLabel('Tutar (₺)',{exact:true}).fill('500');await form.getByRole('button',{name:'Kaydet',exact:true}).click();await expect.poll(()=>records.find(v=>v.kind==='transfer')?.payload.amountCents).toBe(50000);
 await expect(page.locator('.money-rows').getByText('Nakit ayır',{exact:true})).toBeVisible();await form.getByRole('button',{name:'Kapat',exact:true}).click();await page.screenshot({path:'test-results/package-4-money.png',fullPage:true});
});
