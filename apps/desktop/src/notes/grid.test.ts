import {it,expect} from 'vitest';
import {calculate,decode,encode,presets,values,type Grid} from './grid';

it('parses arithmetic, rejects invalid tokens and preserves presets',()=>{
 expect(calculate('([Adet]+1) * -2,5',()=>3)).toBe(-10);
 expect(()=>calculate('1 / 0',()=>0)).toThrow();
 expect(()=>calculate('alert(1)',()=>0)).toThrow();
 for(const t of presets())expect(encode(decode(t.body)!)).toBe(t.body);
});
it('computes linked totals, date differences and reports cycles',()=>{
 const grid:Grid={view:'list',group:'',sort:'',desc:false,fields:[
  {id:'n',kind:'text',name:'İş',config:''},
  {id:'r',kind:'relation',name:'Üst',config:''},
  {id:'a',kind:'number',name:'Süre',config:''},
  {id:'b',kind:'rollup',name:'Toplam',config:'r:a'},
  {id:'s',kind:'date',name:'Başlangıç',config:''},
  {id:'d',kind:'date',name:'Bitiş',config:''},
  {id:'c',kind:'formula',name:'Günlük',config:'[Toplam] / ([Bitiş] - [Başlangıç])'},
  {id:'e',kind:'formula',name:'Hata',config:'[Hata]'}
 ],rows:[{id:'root',n:'Plan',s:'2028-02-28',d:'2028-03-01'},{id:'one',r:'root',a:'4'},{id:'two',r:'root',a:'8'}]};
 expect(values(grid,grid.rows[0],new Map())).toMatchObject({b:'12',c:'6',e:'#Döngü'});
});
