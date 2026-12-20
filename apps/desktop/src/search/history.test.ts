import {afterEach,expect,it,vi} from 'vitest';
import {changeHistory,clearRecent,fileKey,preferences,readLists,remember,update} from './library';

afterEach(()=>vi.unstubAllGlobals());
it('clears both recent lists for just one owner and keeps favorites and opt-out',()=>{
 const state=new Map<string,string>();
 vi.stubGlobal('localStorage',{getItem:(key:string)=>state.get(key)??null,setItem:(key:string,value:string)=>state.set(key,value)});
 const owner={projectRef:'test',userId:'one'},other={...owner,userId:'two'};
 const id='a'.repeat(32);
 for(const o of [owner,other]){
  remember(o,'file',id);
  update(o,p=>p.stars.push('file:'+id));
  localStorage.setItem(fileKey(o),JSON.stringify({favorites:[id],recent:[id]}));
 }
 changeHistory(owner,false);
 clearRecent(owner);
 remember(owner,'file',id);
 expect(preferences(owner).recent).toEqual([]);
 expect(preferences(owner).stars).toEqual(['file:'+id]);
 expect(readLists(fileKey(owner))).toEqual({favorites:[id],recent:[]});
 expect(preferences(other).recent).toEqual(['file:'+id]);
 expect(readLists(fileKey(other)).recent).toEqual([id]);
});
