import {it,expect,vi,beforeEach,afterEach} from 'vitest';
const mocks=vi.hoisted(()=>({native:vi.fn(),transfer:vi.fn()}));
vi.mock('../storage/sync',()=>({native:mocks.native}));
vi.mock('./client',()=>({transfer:mocks.transfer,StorageUnavailable:class extends Error{}}));
vi.mock('../api/health',()=>({API_URL:'https://api.example.org'}));
import {preferences,savePreferences,startFileSync} from './fileSync';
const owner={projectRef:'test',userId:'one'};
beforeEach(()=>{
 vi.useFakeTimers();
 vi.resetAllMocks();
 const memory=new Map();
 vi.stubGlobal('localStorage',{getItem:(k:string)=>memory.get(k),setItem:(k:string,v:string)=>memory.set(k,v)});
 vi.stubGlobal('window',{dispatchEvent:vi.fn()});
 vi.stubGlobal('navigator',{onLine:true});
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});
it('defaults to off, separates users, skips uploads, and cancels on stop',async()=>{
 const files=startFileSync(owner);
 files.wake();expect(mocks.native).not.toHaveBeenCalled();
 savePreferences(owner,{up:false,down:true});
 expect(preferences({...owner,userId:'two'}).down).toBe(false);
 mocks.native.mockResolvedValueOnce({paused:false}).mockResolvedValueOnce({items:[
  {direction:'up',id:'one',digest:'a'},{direction:'down',id:'two',digest:'b'}],next:''});
 mocks.transfer.mockImplementation(()=>new Promise(()=>{}));
 files.wake();files.wake();await vi.advanceTimersByTimeAsync(1);
 expect(mocks.transfer).toHaveBeenCalledTimes(1);
 const [account,id,direction,signal,,digest]=mocks.transfer.mock.calls[0];
 expect([account,id,direction,digest]).toEqual([owner,'two','down','b']);
 files.stop();expect(signal.aborted).toBe(true);
});
it('moves past a failed part and waits before retrying',async()=>{
 savePreferences(owner,{up:true,down:false});
 const files=startFileSync(owner);
 const first={direction:'up',id:'one',digest:'a'},second={...first,id:'two'};
 mocks.native.mockImplementation(async (name,args)=>name==='sync_status'?{paused:false}:{items:args.after?[second]:[first,second],next:''});
 mocks.transfer.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('ok');
 files.wake();await vi.advanceTimersByTimeAsync(5100);
 files.wake();await vi.advanceTimersByTimeAsync(1);
 expect(mocks.transfer.mock.calls.map(call=>call[1])).toEqual(['one','two']);
 files.dispose();
});
