import {checkTrack,converted,progress,type Track} from './tracking';
import {expect,it} from 'vitest';
import {changeSeries,forecast,newPlan,type Rule,type LedgerRow} from './forecast';

const expense:Rule={kind:'daily',amount:2500,count:0,date:'2026-01-31',id:'test',title:'Test',skip:[],memo:'',target:''};
const card:LedgerRow={id:'demo',kind:'account',schedule:[],payload:{kind:'credit',title:'Kart',openingCents:0,openingDate:'2025-12-01',currency:'TRY',archived:false}};
const book={accountId:null,memo:'',voided:false,reason:''};

it('carries salary, honors zero, clamps dates, and skips selected months',()=>{
  const plan=newPlan('2026-01');
  plan.payday=31;
  plan.salaries={'2026-01':10000,'2026-03':0};
  plan.rules=[{...expense,skip:['2026-02'],count:3}];
  const {rows}=forecast(plan,[],'2026-02-27');
  expect(rows).toHaveLength(36);
  expect(rows[0].bank).toEqual(7500);
  expect(rows[1]).toMatchObject({bankNow:7500,bank:17500,limit:5000,left:2,salaryReceived:0});
  expect(rows[1].events[0].date).toBe('2026-02-28');
  expect(rows[2]).toMatchObject({income:0,bank:15000,limit:0});
  expect(rows[35]).toMatchObject({month:'2028-12',bank:15000});
});

it('uses recorded salary once and carries planned salary to next month',()=>{
  const plan=newPlan('2026-01');
  plan.salaries={'2026-01':2000};
  const {rows}=forecast(plan,[{kind:'finance',id:'1',schedule:[],payload:{title:'Test',category:'MAAŞ',direction:'income',amountCents:2200,entryDate:'2026-01-01',currency:'TRY',book}}],'2026-01-01');
  expect(rows[0]).toMatchObject({income:2200,actualSalary:true,salaryReceived:2200});
  expect(rows[1].bank).toBe(4200);
});

it('posts card principal once, reduces scheduled payments by actual transfers',()=>{
  const plan=newPlan('2026-01');
  plan.opening=10000;
  const {rows}=forecast(plan,[card,{id:'cash',kind:'account',schedule:[],payload:{kind:'bank',openingDate:'2025-11-01',openingCents:0,archived:false,currency:'TRY',title:'Banka'}},
    {id:'1',kind:'installment',schedule:[['2025-12-31',1500],['2026-01-31',1500]],payload:{title:'Test',accountId:'demo',category:'Test',entryDate:'2025-12-01',firstDate:'2025-12-31',count:2,amountCents:3000,currency:'TRY',memo:'',voided:false,reason:''}},
    {id:'2',kind:'transfer',schedule:[],payload:{title:'Test',fromAccountId:'cash',toAccountId:'demo',entryDate:'2026-01-02',amountCents:500,currency:'TRY',memo:'',voided:false,reason:''}}],'2026-01-10');
  expect(rows[0]).toMatchObject({debtNow:2500,bankNow:9500,paid:1500,bank:8500,debt:1500,net:7000});
  expect(rows[1]).toMatchObject({debt:0,bank:7000,net:7000});
});

it('caps planned debt payments at the balance plus monthly interest',()=>{
  const plan=newPlan('2026-01');
  plan.debts=[{id:'loan',kind:'loan',title:'Test',opening:10000,limit:null,rate:250}];
  plan.rules=[{...expense,kind:'payment',target:'loan',amount:20000}];
  const {rows}=forecast(plan,[],'2026-01-01');
  expect(rows[0]).toMatchObject({paid:10250,debt:0,bank:-10250});
  expect(rows[1].paid).toBe(0);
});

it('replays a loan across year boundaries without moving the existing bank or debt openings',()=>{
  const plan=newPlan('2027-01');
  plan.opening=9000;
  plan.debts=[{id:'legacy',kind:'loan',opening:1000,title:'Test',limit:null,rate:0},
    {id:'early',kind:'loan',startDate:'2026-11-19',opening:6000,title:'Test',limit:null,rate:0}];
  plan.rules=[{...expense,kind:'payment',amount:1000,count:6,target:'early',date:'2026-12-19'}];
  const view=(month:string)=>forecast(plan,[],'2027-01-10',month);
  expect(view('2026-10').rows[0].debt).toBe(0);
  expect(view('2026-11').rows[0]).toMatchObject({debt:6000,paid:0,bank:0});
  expect(view('2026-12').rows[0]).toMatchObject({debt:5000,paid:1000,bank:-1000});
  const jan=view('2027-01');
  expect(jan.present).toMatchObject({bank:8000,bankNow:9000,debt:5000,debtNow:6000});
  expect(jan.rows[0]).toEqual(view('2026-11').rows[2]);
  expect(jan.history[34].balances).toEqual({legacy:0,early:5000});
  expect(view('2030-02').rows[0].debt).toBe(1000);
});

it('keeps historical account transactions and backdated salary changes visible before the plan anchor',()=>{
  const plan=newPlan('2026-12');
  plan.salaries={'2026-10':1000,'2026-11':0};
  const account:LedgerRow={...card,payload:{kind:'bank',title:'Test',currency:'TRY',archived:false,openingDate:'2024-03-01',openingCents:3000}};
  const entry:LedgerRow={id:'fee',kind:'finance',schedule:[],payload:{category:'Test',title:'Test',direction:'expense',amountCents:400,entryDate:'2026-09-08',currency:'TRY',book}};
  const data=forecast(plan,[account,entry],'2026-12-13','2026-09');
  expect(data.rows[0]).toMatchObject({daily:400,bank:2600});
  expect(data.rows[1].income).toBe(1000);
  expect(data.present.bank).toBe(3600);
  expect(data.calculatedOpening).toBe(3600);
});

it('uses the card closing day, short months and partial transfers once',()=>{
  const plan=newPlan('2026-01');
  const linked:LedgerRow={...card,payload:{title:'Kart',kind:'credit',openingDate:'2025-12-01',openingCents:0,currency:'TRY',archived:false,card:{limitCents:50000,closingDay:20,dueDays:12}}};
  plan.rules=[{...expense,kind:'subscription',count:1,date:'2026-01-20',target:'card:demo'},
    {...expense,id:'later',kind:'utility',count:1,date:'2026-01-21',target:'card:demo'},
    {...expense,id:'pay',kind:'payment',date:'2026-02-01',target:'card:demo',count:1,amount:500}];
  const {rows}=forecast(plan,[linked],'2026-02-01');
  expect(rows[1].events.find(e=>e.source==='auto')).toMatchObject({amount:2000,date:'2026-02-01'});
  expect(rows[2].events.find(e=>e.source==='auto')).toMatchObject({amount:2500,date:'2026-03-04'});
  expect(rows[2]).toMatchObject({bank:-5000,debt:0});
});
it('limits later installments after an early payment',()=>{
  const p=newPlan('2026-01');
  p.debts=[{kind:'loan',title:'Test',id:'d',rate:0,limit:null,opening:9000}];
  p.rules=[{...expense,kind:'payment',target:'d'},{...expense,kind:'payment',id:'extra',target:'d',amount:5000,date:'2026-02-02',count:1}];
  expect(forecast(p,[],'2026-02-03').rows.slice(0,3).map(r=>r.paid)).toEqual([2500,6500,0]);
});
it('rounds currency once and preserves dated savings history',()=>{
  expect(converted(101,'EUR','40,5000').amount).toBe(4091);
  expect(()=>converted(100,'USD','0')).toThrow();
  const t:Track={kind:'saving',title:'Test',id:'t',person:'',start:'2026-01-01',due:'2026-03-01',amount:1000,currency:'GBP',
    entries:[{date:'2026-01-15',amount:500},{date:'2026-02-01',amount:-200}]};
  checkTrack(t);
  expect(progress(t,'2026-01-31')).toBe(500);
  expect(progress(t,'2026-02-01')).toBe(300);
  expect(()=>checkTrack({...t,entries:t.entries.slice(1)})).toThrow();
});

it('changes recurring costs prospectively without extending their term',()=>{
  const p=newPlan('2026-01');
  const rule={...expense,count:4,skip:['2026-03']};
  p.rules=changeSeries(rule,{...rule,date:'2026-02-28',amount:1000},'2026-02','new');
  expect(forecast(p,[],'2026-02-01').rows.slice(0,5).map(r=>r.daily)).toEqual([2500,1000,0,1000,0]);
});

it('recognizes both languages in a single ledger without duplicating salary',()=>{
  const plan=newPlan('2026-01');
  plan.salaries={'2026-01':3000};
  const ledger:LedgerRow[]=['SALARY','Kira','Bills','FIXED EXPENSE'].map((category,i)=>({
    kind:'finance',id:String(i),schedule:[],payload:{title:'Test',category,direction:i?'expense':'income',amountCents:i?100:2000,entryDate:'2026-01-01',currency:'TRY',book}
  }));
  expect(forecast(plan,ledger,'2026-01-01').rows[0]).toMatchObject({income:2000,fixed:300,daily:0,actualSalary:true});
});
