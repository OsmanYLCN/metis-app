import {test,expect} from '@playwright/test';
test('notes editor, metadata, safe Markdown, history, trash and import/export',async({page})=>{
 const owner={projectRef:'test-project',userId:'11111111-1111-4111-8111-111111111111'},records:any[]=[];let exported:any=null;
 await page.exposeFunction('notesBridge',(cmd:string,a:any)=>{
  if(cmd==='notes_save'){let r=records.find(v=>v.id===a.id);if(!r){r={id:a.id,digest:'0',history:[]};records.push(r)}r.payload=structuredClone(a.payload);r.digest=String(Number(r.digest)+1);r.history.unshift({id:r.digest,version:Number(r.digest),payload:structuredClone(a.payload),at:'2026-12-01T12:00:00Z'});return r}
  if(cmd==='notes_get')return records.find(v=>v.id===a.id);
  if(cmd==='notes_list'){const items=records.filter(v=>(a.lifecycle==='all'||a.lifecycle===v.payload.library.lifecycle)&&(!a.collection||a.collection===v.payload.library.collection)&&(!a.tag||v.payload.library.tags.includes(a.tag))&&(!a.pinned||v.payload.pinned)&&JSON.stringify(v.payload).toLowerCase().includes(a.query.toLowerCase())).map(v=>({id:v.id,title:v.payload.title,excerpt:v.payload.body,pinned:v.payload.pinned,library:v.payload.library,updatedAt:'2026-12-01T12:00:00Z'}));return {items,total:items.length,hasMore:false,collections:['Araştırma'],tags:['kaynak']}}
  if(cmd==='notes_import')return {title:'Dosyadan gelen',body:'# İçe aktarılan\nMetin',state:'active',pinned:false,library:{collection:'',tags:[],lifecycle:'active'}};
  if(cmd==='notes_export'){exported=a.payload;return true}return null;
 });
 await page.addInitScript(()=>{(window as any).__TAURI__={core:{invoke:(c:string,a:any)=>(window as any).notesBridge(c,a)}}});
 await page.route('**/api/v1/**',r=>r.fulfill({status:503,json:{code:'test_only'}}));await page.route('https://**/*',r=>r.abort());await page.goto('/');
 await page.evaluate(async(owner)=>{await import('/src/styles.css');document.documentElement.dataset.theme='dark';document.getElementById('root')!.style.display='none';const host=document.createElement('div');host.style.padding='24px';document.body.append(host);const rm=await import('/node_modules/.vite/deps/react.js'),React=rm.default??rm,dm=await import('/node_modules/.vite/deps/react-dom_client.js'),createRoot=(dm.default??dm).createRoot;const {NotesBoard}=await import('/src/notes/NotesBoard.tsx');createRoot(host).render(React.createElement(NotesBoard,{owner}));},owner);
 await page.getByRole('button',{name:'Yeni not',exact:true}).click();const form=page.locator('.notes-editor form');await form.getByLabel('Not başlığı',{exact:true}).fill('Araştırma defteri');await form.getByRole('button',{name:'Not özellikleri'}).click();
 await form.getByLabel('Koleksiyon',{exact:true}).fill('Araştırma');await form.getByLabel('Etiketler',{exact:true}).fill('kaynak, fikir');
 const body='# Başlık\n## Bulgular\n**Kalın** ve *italik*.\n\n| Konu | Durum |\n| --- | --- |\n| Notlar | Hazır |\n\n> Bir alıntı\n\n```js\n<script>alert(1)</script>\n- [ ] kodda checkbox yok\n```\n- [ ] İncele\n[Tehlikeli](javascript:alert)\n<img src="https://invalid.test/pixel" onerror="alert(1)">';
 const content=form.getByLabel('Not içeriği');
 await content.fill('/yap');
 await page.getByRole('option',{name:'Yapılacaklar'}).click();
 await expect(content).toHaveValue('- [ ] ');
 await content.pressSequentially('Oku');await content.press('Enter');
 await expect(content).toHaveValue('- [ ] Oku\n- [ ] ');
 await content.press('Enter');await expect(content).toHaveValue('- [ ] Oku\n');
 await form.getByRole('button',{name:'Yan yana'}).click();
 await form.getByLabel('Not içeriği').fill(body);await expect(form.locator('.note-preview table')).toBeVisible();await expect(form.locator('.note-preview img')).toHaveCount(0);await expect(form.locator('.note-preview a')).toHaveCount(0);await expect(form.locator('.note-preview input[type=checkbox]')).toHaveCount(1);
 await form.getByRole('button',{name:'Kaydet',exact:true}).click();await expect.poll(()=>records.length).toBe(1);expect(records[0].payload.library.tags).toEqual(['kaynak','fikir']);
 await form.getByRole('button',{name:'Not özellikleri'}).click();
 await form.getByLabel('Not içeriği').fill('İkinci sürüm');await expect.poll(()=>records[0].history.length).toBe(2);
 await form.locator('.notes-versions summary').click();await form.getByLabel('Geçmiş sürüm').selectOption('1');await form.getByRole('button',{name:'Bu sürümü taslağa al'}).click();await expect(form.getByLabel('Not içeriği')).toHaveValue(body);expect(records[0].payload.body).toBe('İkinci sürüm');await form.getByRole('button',{name:'Kaydet',exact:true}).click();
 const more=form.locator('.note-menu summary');
 await more.click();
 await form.getByRole('button',{name:'Çöp kutusu',exact:true}).click();await form.getByRole('button',{name:'Kaydet',exact:true}).click();await form.getByRole('button',{name:'Kapat'}).click();
 await page.getByRole('button',{name:'Filtrele ve sırala'}).click();
 await expect(page.locator('.note-tile')).toHaveCount(0);await page.locator('.notes-library').getByLabel('Görünüm').selectOption('trashed');await expect(page.locator('.note-tile')).toHaveCount(1);
 await page.locator('.note-tile').click();
 await form.getByRole('button',{name:'Not özellikleri'}).click();
 await form.getByLabel('Not durumu').selectOption('active');await form.getByRole('button',{name:'Kaydet',exact:true}).click();await more.click();await form.getByRole('button',{name:'Markdown dışa aktar'}).click();await expect.poll(()=>exported?.body).toBe(body);
 await form.getByRole('button',{name:'Kapat'}).click();
 await page.locator('.note-create summary').click();
 await page.getByRole('button',{name:'Markdown içe aktar',exact:true}).click();await expect(form.getByLabel('Not başlığı')).toHaveValue('Dosyadan gelen');expect(records.length).toBe(1);await form.getByRole('button',{name:'Kaydet',exact:true}).click();await expect.poll(()=>records.length).toBe(2);
 await form.getByRole('button',{name:'Kapat'}).click();await page.locator('.notes-library').getByLabel('Görünüm').selectOption('active');await page.locator('.note-tile').filter({hasText:'Araştırma defteri'}).click();await page.screenshot({path:'test-results/package-5-notes.png',fullPage:true});
});
