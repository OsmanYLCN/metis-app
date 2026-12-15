import {afterEach,expect,it,vi} from 'vitest';
import {defaults,readLayout,widgets,everyday} from './preferences';
import {greeting,presets,withPreset} from './personalization';

afterEach(()=>{vi.unstubAllGlobals()});

it('keeps old layouts and isolates profile and favorites by account',()=>{
  const fields={...defaults,pinned:['Notes'],menuVersion:2,displayName:'Deniz',initialized:true,
    favorites:[{kind:'task',id:'a'.repeat(32)},{kind:'task',id:'invalid'}]};
  const stored:Record<string,string>={
    'metis-layout-v1':JSON.stringify(fields),
    'metis-layout-v1:owner':JSON.stringify({...fields,pinned:['Tasks']}),
  };
  vi.stubGlobal('localStorage',{getItem:(key:string)=>stored[key]??null});
  expect(readLayout(everyday,'owner')).toMatchObject({displayName:'Deniz',initialized:true,pinned:['Tasks'],favorites:[fields.favorites[0]]});
  expect(readLayout(everyday,'other')).toMatchObject({displayName:'',initialized:false,favorites:[],pinned:['Notes']});
});

it('all presets retain access to every widget and keep personal preferences',()=>{
  for(const preset of presets){
    const result=withPreset({...defaults,bio:'Örnek',reduceMotion:true},preset);
    expect([...result.order].sort()).toEqual(Object.keys(widgets).sort());
    expect(result.order.filter(k=>!result.hidden.includes(k))).toEqual(preset.sections);
    expect(result.bio).toBe('Örnek');
    expect(result.reduceMotion).toBe(true);
  }
});
it('uses the selected time and name, with explicit greeting taking precedence',()=>{
  expect(greeting(defaults,'Deniz',8)).toBe('Merhaba, Deniz');
  expect(greeting({...defaults,timed:true},'',8)).toBe('Günaydın');
  expect(greeting({...defaults,timed:true,displayName:'Ege'},'Deniz',19)).toBe('İyi akşamlar, Ege');
  expect(greeting({...defaults,timed:true,salutation:'Selam'},'Deniz',19)).toBe('Selam, Deniz');
});
