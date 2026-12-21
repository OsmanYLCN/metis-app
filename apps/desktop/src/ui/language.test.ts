import {afterEach,expect,it,vi} from 'vitest';

function open(language:'en'|'tr'){
  vi.resetModules();
  vi.stubGlobal('localStorage',{getItem:(key:string)=>key==='metis.ui.language'?language:null});
}
afterEach(()=>{vi.unstubAllGlobals();vi.resetModules()});

it('keeps saved note formulas working across languages',async()=>{
  for(const language of ['en','tr'] as const){
    open(language);
    const templates=(await import('../notes/grid')).presets();
    expect(templates[0].title).toBe(language==='en'?'Blank table':'Boş tablo');
    open(language==='en'?'tr':'en');
    const {decode,values}=await import('../notes/grid');
    for(const i of [1,3]){
      const grid=decode(templates[i].body)!;
      const row={id:'test',...Object.fromEntries(grid.fields.filter(f=>f.kind==='number').map(f=>[f.id,'2']))};
      const formula=grid.fields.find(f=>f.kind==='formula')!;
      expect(values(grid,row,new Map())[formula.id]).toBe(i===1?'100':'4');
    }
  }
});

it('exchanges transactions without duplicates or changes to user text',async()=>{
  open('tr');
  const tr=await import('../finance/exchange');
  const record=tr.entries([tr.columns,['2026-01-01','Gelir','Test','Maaş','12.50']],[]).items[0];
  open('en');
  const en=await import('../finance/exchange');
  const rows=[en.columns,en.fields(record)];
  expect(rows[1]).toEqual(['2026-01-01','Income','Test','Maaş','12.50']);
  expect(tr.entries(rows,[record]).duplicates).toBe(1);
  expect(en.entries([tr.columns,tr.fields(record)],[]).items).toEqual([record]);
});

it('defaults to Turkish when storage is unavailable',async()=>{
  vi.stubGlobal('localStorage',{getItem:()=>{throw Error()}});
  expect((await import('./language')).language).toBe('tr');
});
