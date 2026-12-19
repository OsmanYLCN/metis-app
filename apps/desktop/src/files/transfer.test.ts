import {beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({invoke:vi.fn(),request:vi.fn(),deliver:vi.fn()}));
vi.mock('../storage/localCommit',()=>({invokeLocal:mocks.invoke}));
vi.mock('../identity/login',()=>({loginStore:{fileRequest:mocks.request}}));
vi.mock('../storage/sync',()=>({deliverWorkspace:mocks.deliver}));
import {transfer} from './client';

const owner={projectRef:'example',userId:'test'};
const id='a'.repeat(32);
const file={id,digest:'current',parts:[0],uploaded:[0],payload:{lifecycle:'active',chunks:['a','b']}};
beforeEach(()=>{
 vi.resetAllMocks();
 mocks.request.mockImplementation(async (_,path)=>path==='status'?{configured:true,demo:false}:new Uint8Array([255]));
 mocks.invoke.mockImplementation(async name=>name==='sync_status'?{paused:false}:name==='files_get'?file:name==='files_chunk'?'ff':true);
});
it.each(['up','down'] as const)('resumes %s from verified parts without re-publishing the manifest',async direction=>{
 await transfer(owner,id,direction,new AbortController().signal,vi.fn(),'current');
 expect(mocks.deliver).not.toHaveBeenCalled();
 expect(mocks.request.mock.calls.map(c=>c[1])).toEqual(['status',id+'/chunks/1']);
 expect(mocks.invoke).toHaveBeenCalledWith('files_ack',{owner,id,part:1});
 expect(mocks.invoke).toHaveBeenCalledWith('files_verify',{owner,id});
});
it('does not upload after the manifest changed',async()=>{
 await expect(transfer(owner,id,'up',new AbortController().signal,vi.fn(),'older')).rejects.toThrow();
 expect(mocks.request).toHaveBeenCalledTimes(1);
 expect(mocks.deliver).not.toHaveBeenCalled();
});
