import {afterEach,expect,it,vi} from 'vitest';
import {interpret,search,summary} from './tools';
import {preferences} from './preferences';
const owner={projectRef:'fixture',userId:'fixture'};
afterEach(()=>vi.unstubAllGlobals());
it('understands Turkish record types and date ranges without a model',()=>{
  expect(interpret('Bu haftaki görevlerimi göster','note','2026-01-02')).toEqual({kind:'task',from:'2025-12-29',to:'2026-01-04',query:''});
  expect(interpret('Dün yazdığım sınav notlarımı bul','task','2026-03-01')).toMatchObject({kind:'note',from:'2026-02-28',query:'sınav'});
  expect(interpret('yarınki etkinliklerim','task','2026-12-31')).toMatchObject({kind:'event',from:'2027-01-01'});
});
it('denies excluded records and private finance before reading',async()=>{
  const invoke=vi.fn();
  vi.stubGlobal('window',{__TAURI__:{core:{invoke}}});
  vi.stubGlobal('localStorage',{getItem:()=> 'locked'});
  await expect(search(owner,'notlarımı bul','task',['task'],0)).rejects.toThrow('izin ver');
  await expect(summary(owner,'finance',['finance'])).rejects.toThrow('PIN');
  expect(invoke).not.toHaveBeenCalled();
});
it('never includes prior turns when history starts hidden',()=>{
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify({hideHistory:true,withHistory:true})});
  expect(preferences(owner).withHistory).toBe(false);
});

it('understands English searches across week and year boundaries',()=>{
  expect(interpret('Show my tasks next week','note','2026-12-31')).toEqual({kind:'task',from:'2027-01-04',to:'2027-01-10',query:''});
  expect(interpret('Find notes about Metis yesterday','task','2026-03-01')).toEqual({kind:'note',from:'2026-02-28',to:'2026-02-28',query:'metis'});
});
