import {afterEach,expect,it,vi} from 'vitest';
import {bindDesktopSession,desktopSessionReady} from './session';
afterEach(()=>vi.unstubAllGlobals());
it('binds only verified view metadata, revokes on logout, and never sends credentials',async()=>{
 const invoke=vi.fn().mockResolvedValue(null);vi.stubGlobal('window',{__TAURI__:{core:{invoke}}});
 const config={url:'https://test-project.supabase.co',issuer:'unused',publishableKey:'never-cross-native-boundary'};
 bindDesktopSession(config,{phase:'signedIn',userId:'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA',expiresAt:Date.now()+60000,remembered:true});await desktopSessionReady();
 const first=invoke.mock.calls[0][1];expect(first.owner.userId).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');expect(Object.keys(first).sort()).toEqual(['expires','owner','sequence']);expect(JSON.stringify(first)).not.toContain(config.publishableKey);
 bindDesktopSession(config,{phase:'signedOut'});await desktopSessionReady();expect(invoke.mock.calls[1][1].owner).toBeNull();expect(invoke.mock.calls[1][1].sequence).toBeGreaterThan(first.sequence);
 invoke.mockRejectedValueOnce('unavailable');bindDesktopSession(config,{phase:'signedOut'});await expect(desktopSessionReady()).rejects.toThrow('Arka plan oturumu');
 bindDesktopSession(config,{phase:'signedOut'});await expect(desktopSessionReady()).resolves.toBeUndefined();
});
