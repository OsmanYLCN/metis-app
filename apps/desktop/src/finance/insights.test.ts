import {expect,it} from 'vitest';
import {columns,csv,entries,parseCsv} from './exchange';
import {actual,holdings,dailyUsage} from './insights';
import {newPlan,type LedgerRow} from './forecast';
import {direction} from './planCloud';

it('imports quoted CSV once, preserves cents and rejects invalid days',()=>{
  const row=['2026-02-28','Gider','=Test; "A"','Test','12.50'];
  const parsed=parseCsv(csv([columns,row,row]));
  const {items,duplicates}=entries(parsed,[]);
  expect(duplicates).toBe(1);
  expect(items[0]).toMatchObject({amountCents:1250,title:row[2]});
  expect(entries(parsed,items).items).toHaveLength(0);
  expect(()=>entries([columns,['2026-02-29',...row.slice(1)]],[])).toThrow();
});
it('keeps transfers and voided items out of spending and warns at 80%',()=>{
  const [payload]=entries([columns,['2026-01-02','Gider','Test','Test','80']],[]).items;
  const ledger:LedgerRow[]=[{id:'a',kind:'finance',payload,schedule:[]},
    {id:'b',kind:'finance',payload:{...payload,book:{...payload.book,voided:true}},schedule:[]},
    {id:'c',kind:'transfer',schedule:[],payload:{fromAccountId:'a',toAccountId:'b',title:'Test',currency:'TRY',entryDate:'2026-01-02',amountCents:8000,voided:false,reason:'',memo:''}}];
  expect(actual(ledger,'2026').expense).toBe(8000);
  expect(dailyUsage({...newPlan('2026-01'),limits:{'2026-01':10000}},ledger,'2026-01-02').warning).toBe(true);
});
it('uses only the last known valuation per asset as of the selected month',()=>{
  const a={id:'a',title:'Test',date:'2026-01-01',cost:50,value:60};
  const marks=[{...a,id:'b',date:'2026-02-01',value:75},a];
  expect(holdings(marks,'2026-01').value).toBe(60);
  expect(holdings(marks,'2026-02').value).toBe(75);
});
it('does not silently overwrite divergent plan copies',()=>{
  const base={revision:1,digest:'a'};
  expect(direction(null,'a',1,false)).toBe('conflict');
  expect(direction(base,'b',2,false)).toBe('conflict');
  expect(direction(base,'a',2,false)).toBe('pull');
  expect(direction(base,'b',1,false)).toBe('push');
});
