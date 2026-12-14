import {afterEach, expect, it, vi} from 'vitest';
import {LoginStore} from './login';
import {loginSettings} from './config';
import {requestOnline} from '../api/network';

vi.mock('../distribution', () => ({isPreview: true}));
vi.mock('./config', () => ({loginSettings: {kind: 'ready', config: {
  url: 'https://preview-test.supabase.co',
  issuer: 'https://preview-test.supabase.co/auth/v1',
  publishableKey: 'sb_publishable_test',
}}}));

const id = '11111111-1111-4111-8111-111111111111';
afterEach(() => { vi.unstubAllGlobals(); });

it.each([true, false])('preview checks the account at the issuer, matching user=%s', async matches => {
  if (loginSettings.kind !== 'ready') throw new Error('Missing test config');
  const store = new LoginStore(loginSettings.config);
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({
    access_token:'test', token_type:'bearer', expires_in:3600, user:{id},
  })).mockResolvedValueOnce(Response.json({id:matches ? id : id.replace('1','2')}))
    .mockResolvedValue(new Response(null, {status:204}));
  vi.stubGlobal('fetch',fetcher);
  try {
    await store.signIn('test@example.invalid','test');
    expect(store.getSnapshot().phase).toBe(matches ? 'signedIn' : 'signedOut');
    const {issuer} = loginSettings.config;
    expect(fetcher.mock.calls.slice(0,2).map(([url])=>url)).toEqual([
      issuer+'/token?grant_type=password', issuer+'/user',
    ]);
    expect(fetcher.mock.calls[1][1].headers).toMatchObject({Authorization:'Bearer test',apikey:'sb_publishable_test'});
    expect(fetcher.mock.calls.every(([url])=>url.startsWith(issuer+'/'))).toBe(true);
  } finally { store.suspend(); }
});

it('blocks non-auth traffic even if another Metis API is running', async () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch',fetcher);
  for(const url of ['http://127.0.0.1:5080/api/v1/tasks', 'https://preview-test.supabase.co/rest/v1/tasks',
      'https://other.supabase.co/auth/v1/user']){
    await expect(requestOnline(url)).rejects.toThrow('Ön izleme');
  }
  expect(fetcher).not.toHaveBeenCalled();
});
