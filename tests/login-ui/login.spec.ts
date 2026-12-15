import { test, expect, type Page } from '@playwright/test';

async function fixtures(page: Page) {
  // Every external/auth request is intercepted. Never use a real account in automated UI tests.
  await page.route('https://**/*', route => route.abort());
  await page.route('**/health', route => route.fulfill({ json: { status: 'Healthy', service: 'personal-os-api', scope: 'process-only' } }));
  await page.route('**/api/v1/auth/status', route => route.fulfill({ json: {
    status: 'verificationConfigured', provider: 'supabase', signInAvailable: false, sessionPersistence: 'none',
    issuer: 'https://test-project.supabase.co/auth/v1',
  } }));
  await page.route('https://test-project.supabase.co/auth/v1/token?grant_type=password', route => route.fulfill({ json: {
    user:{id:'11111111-1111-4111-8111-111111111111',user_metadata:{first_name:'Deniz',last_name:'Kaya'}},access_token: 'ui-test-token', refresh_token: 'unused-test-value', token_type: 'bearer', expires_in: 3600,
  } }));
  await page.route('**/api/v1/auth/session', route => route.fulfill({ json: {
    authenticated: true, state: 'signedIn', user: { id: '11111111-1111-4111-8111-111111111111', displayName: null },
  } }));
  await page.route('https://test-project.supabase.co/auth/v1/logout?scope=local', route => route.fulfill({ status: 204 }));
  await page.goto('/');
}

test('Metis login persists across navigation, clears on logout and never persists across reload', async ({ page }) => {
  await fixtures(page);
  await expect(page).toHaveTitle('Giriş yap · Metis');
  await expect(page.locator('.auth-input input[placeholder]')).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Control+Shift+A');
  await page.evaluate(()=>window.dispatchEvent(new Event('metis-open-notifications')));
  await expect(page.locator('.app-shell, .sidebar, .quick-add, .command-palette')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Metis', exact: true })).toBeVisible();
  await page.getByLabel('E-posta', { exact: true }).fill('test@example.test');
  await page.getByLabel('Parola', { exact: true }).fill('fake-test-password');
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Merhaba, Deniz', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Görevler' }).click();
  await page.getByRole('button', { name: 'Genel bakış', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Merhaba, Deniz', exact: true })).toBeVisible();
  await page.getByRole('button',{name:'Ayarlar',exact:true}).click();
  await page.getByRole('button',{name:'Hesap',exact:true}).click();
  await page.route('https://test-project.supabase.co/auth/v1/user',route=>{
    expect(route.request().method()).toBe('PUT');
    return route.fulfill({json:{id:'11111111-1111-4111-8111-111111111111',user_metadata:route.request().postDataJSON().data}});
  });
  await page.getByLabel('Ad',{exact:true}).fill('Ege');
  await page.locator('.profile-form button').click();
  await expect(page.locator('.profile-form')).toContainText('kaydedildi');
  await page.locator('.sidebar').getByText('Genel bakış').click();
  await expect(page.locator('h1')).toHaveText('Merhaba, Ege');
  await page.getByRole('button',{name:'Ayarlar',exact:true}).click();
  await page.getByRole('button',{name:'Hesap',exact:true}).click();
  await page.getByRole('button', { name: 'Bu cihazdan çıkış yap' }).click();
  await expect(page.getByRole('heading', { name: 'Metis', exact: true })).toBeVisible();
  await expect(page.getByLabel('Parola', { exact: true })).toHaveValue('');
  await page.getByLabel('E-posta', { exact: true }).fill('test@example.test');
  await page.getByLabel('Parola', { exact: true }).fill('fake-test-password');
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Merhaba, Deniz', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Metis', exact: true })).toBeVisible();
  expect(await page.evaluate(() => [Object.keys(localStorage).filter(k=>k!=='metis-theme'),sessionStorage.length])).toEqual([[],0]);
  await page.screenshot({ path: 'test-results/m0.5-login.png', fullPage: true });
});

test('pending login keeps the password masked until cancellation', async ({ page }) => {
  await fixtures(page);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/v1/auth/session', async route => {
    await pending;
    await route.abort();
  });
  const password = page.getByLabel('Parola', { exact: true });
  await page.getByLabel('E-posta', { exact: true }).fill('test@example.test');
  await password.fill('fake-test-password');
  await page.getByRole('button', { name: 'Parolayı göster' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  try {
    await page.getByRole('button', { name: 'Giriş yap', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Giriş yapılıyor…' })).toBeVisible();
    await expect(password).toBeDisabled();
    await expect(password).toHaveAttribute('type', 'password');
    await expect(password).toHaveValue('fake-test-password');
    await page.getByRole('button', { name: 'İptal et' }).click();
    await expect(password).toBeEnabled();
    await expect(password).toHaveValue('');
  } finally {
    release();
  }
});

test('API rejection shows a safe error and clears the password', async ({ page }) => {
  await fixtures(page);
  await page.route('**/api/v1/auth/session', route => route.fulfill({ status: 401, json: { authenticated: false, user: null } }));
  await page.getByLabel('E-posta', { exact: true }).fill('test@example.test');
  await page.getByLabel('Parola', { exact: true }).fill('fake-test-password');
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click();
  await expect(page.getByText('Metis oturumu doğrulayamadı. API bağlantısını ve hesap ayarlarını kontrol et.')).toBeVisible();
  await expect(page.getByLabel('Parola', { exact: true })).toHaveValue('');
  await expect(page.locator('.app-shell')).toHaveCount(0);
  await page.setViewportSize({ width: 780, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('explicit remember restores after reload through mocked native vault and fresh API verification', async ({ page }) => {
  let saved: string | null = null;
  await page.exposeFunction('testVault', (command: string, args: { token?: string }) => {
    if (command === 'session_vault_write') { saved = args.token!; return; }
    if (command === 'session_vault_clear') { saved = null; return; }
    if (command === 'session_vault_read') return saved;
    return { engine: 'sqlite', schemaVersion: 2, migrationCount: 2, storageId: '0123456789abcdef0123456789abcdef', createdAt: '2026-11-04T08:00:00.000Z' };
  });
  await page.addInitScript(() => Object.assign(window, { __TAURI__: { core: {
    invoke: (command: string, args: unknown) => (window as unknown as { testVault: (command: string, args: unknown) => Promise<unknown> }).testVault(command, args),
  } } }));
  await page.emulateMedia({colorScheme:'dark'});
  await fixtures(page);
  await expect(page.getByLabel('Beni hatırla')).toBeVisible();
  await page.screenshot({ path: 'test-results/metis-login.png', animations:'disabled' });
  await page.route('https://test-project.supabase.co/auth/v1/token?grant_type=refresh_token', route => route.fulfill({ json: {
    access_token: 'renewed-ui-token', refresh_token: 'rotated-ui-refresh', token_type: 'bearer', expires_in: 3600,
  } }));
  await page.getByLabel('E-posta', { exact: true }).fill('test@example.test');
  await page.getByLabel('Parola', { exact: true }).fill('fake-test-password');
  await page.getByLabel('Beni hatırla').check();
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Merhaba, Deniz', exact: true })).toBeVisible();
  const token=()=>JSON.parse(saved!.slice('metis-v2:'.length)).token;
  expect(token()).toBe('unused-test-value');
  await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,value:false}));
  const requests:string[]=[];
  page.on('request',r=>{if(r.url().includes('/api/v1/')||r.url().includes('/auth/v1/')||r.url().endsWith('/health'))requests.push(r.url())});
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Merhaba, Deniz', exact: true })).toBeVisible();
  await expect(page.locator('.sync-indicator')).toContainText('Çevrimdışı');
  expect(requests).toHaveLength(0);
  expect(token()).toBe('unused-test-value');
  await page.evaluate(()=>{
    Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
    window.dispatchEvent(new Event('online'));
  });
  await expect.poll(token).toBe('rotated-ui-refresh');
  await page.getByRole('button',{name:'Ayarlar',exact:true}).click();
  await page.getByRole('button',{name:'Hesap',exact:true}).click();
  await page.getByRole('button', { name: 'Bu cihazdan çıkış yap' }).click();
  await expect(page.getByRole('heading', { name: 'Metis', exact: true })).toBeVisible();
  await expect(page.locator('.app-shell')).toHaveCount(0);
  await expect(page.getByLabel('Beni hatırla')).toBeVisible();
  expect(saved).toBeNull();
});

test('signup requires matching passwords and a verified session before opening the workspace',async ({page})=>{
  await fixtures(page);
  let requests=0;
  await page.route('https://test-project.supabase.co/auth/v1/signup',route=>{
    requests++;
    expect(route.request().postDataJSON().data).toEqual({first_name:'Deniz',last_name:'Kaya',full_name:'Deniz Kaya',metis_welcome:true});
    return route.fulfill({json:{id:'11111111-1111-4111-8111-111111111111'}});
  });
  await page.setViewportSize({width:1060,height:650});
  await page.getByRole('button',{name:'Hesap oluştur'}).click();
  await expect(page.getByLabel('Ad',{exact:true})).toHaveAttribute('required','');
  await page.getByLabel('Ad',{exact:true}).fill('  Deniz ');
  await page.getByLabel('Soyad',{exact:true}).fill('Kaya');
  await page.screenshot({path:'test-results/profile-signup.png',animations:'disabled'});
  await page.getByLabel('E-posta',{exact:true}).fill('test@example.test');
  await page.getByLabel('Parola',{exact:true}).fill('fixture-only');
  await page.getByLabel('Parola tekrarı').fill('mismatch');
  await page.getByRole('button',{name:'Hesap oluştur'}).click();
  await expect(page.getByRole('alert')).toContainText('eşleşmiyor');
  expect(requests).toBe(0);
  await page.getByLabel('Parola tekrarı').fill('fixture-only');
  await page.getByRole('button',{name:'Hesap oluştur'}).click();
  await expect(page.getByRole('status')).toContainText('E-postanı kontrol et');
  await expect(page.getByLabel('Parola',{exact:true})).toHaveValue('');
  await expect(page.locator('.app-shell')).toHaveCount(0);
  expect(requests).toBe(1);
});
