// Exercise a freshly extracted preview with synthetic Auth replies and real native storage.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, readdir, readFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium, expect} from '@playwright/test';

const folder = resolve(process.argv[2]);
const data = await mkdtemp(join(folder, 'qa-'));
const title = 'Ön izleme deneme görevi';
const user = {id:'11111111-1111-4111-8111-111111111111'};
const unexpected = [];

async function check(first) {
  const profile = join(data, first ? 'first' : 'second');
  const child = spawn(join(folder, 'Metis.exe'), [], {
    cwd: folder, windowsHide:true, env: {
      ...process.env, PERSONAL_OS_DATA_DIR: data, WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port=0 --remote-debugging-address=127.0.0.1',
    },
  });
  const exited = once(child,'exit');
  let browser;
  try {
    for(let attempt=0;attempt<80&&!browser;attempt++) {
      if (child.exitCode !== null) throw Error('Preview exited before showing the login screen');
      const port = await readFile(join(profile,'EBWebView','DevToolsActivePort'),'utf8')
        .catch(()=>readFile(join(profile,'DevToolsActivePort'),'utf8')).catch(()=>null);
      if (port) browser = await chromium.connectOverCDP('http://127.0.0.1:'+parseInt(port,10),{timeout:1500});
      else await wait(200);
    }
    if(!browser) throw Error('WebView2 did not start');
    const context = browser.contexts()[0];
    const page = context.pages()[0] ?? await context.waitForEvent('page',{timeout:10000});
    await context.route(/^https?:\/\/(?!tauri\.localhost|ipc\.localhost)/, route => {
      const url = new URL(route.request().url());
      if (url.hostname.endsWith('.supabase.co')) {
        if (url.pathname === '/auth/v1/token') return route.fulfill({json:{
          access_token:'sample',token_type:'bearer',expires_in:3600,user,
        }});
        if (url.pathname === '/auth/v1/user') return route.fulfill({json:user});
      }
      unexpected.push(url.pathname);
      return route.abort();
    });
    page.setDefaultTimeout(8000);
    await page.getByText('Ön izleme · Kayıtların yalnızca bu cihazda saklanır.').waitFor();
    await page.locator('#account-email').fill('preview@example.invalid');
    await page.locator('#account-password').fill('Synthetic-Example-Only');
    await page.locator('.auth-submit').click();
    await page.getByText('Yalnızca bu cihaz',{exact:true}).waitFor();
    if (first) {
      await page.getByRole('button',{name:'Hızlı ekle',exact:true}).click();
      await page.locator('dialog[open] input[placeholder]').first().fill(title);
      await page.locator('dialog[open] button[type=submit]').click();
      await page.locator('.quick-receipt').waitFor();
      await page.getByRole('button',{name:'Hızlı eklemeyi kapat'}).click();
    }
    await page.locator('.sidebar').getByRole('button',{name:'Görevler',exact:true}).click();
    await page.getByText(title,{exact:true}).first().waitFor();
    await page.locator('.sync-indicator').click();
    await page.getByText(/Ön izleme sürümünde yalnızca hesap işlemleri/).waitFor();
    expect(unexpected).toEqual([]);
    expect(await readdir(data)).not.toContain('runtime');
    await page.locator('.window-close').click();
    await Promise.race([exited, wait(6000,undefined,{ref:false}).then(()=>{throw Error('Close timed out');})]);
    console.log(first ? 'Fresh profile: task saved' : 'Relaunch: task persisted');
  } finally {
    if(child.exitCode===null) child.kill();
    await browser?.close();
  }
}

await check(true);
await check(false);
