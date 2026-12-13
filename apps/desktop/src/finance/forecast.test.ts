import {expect,it} from 'vitest';
import {forecast,newPlan,type Rule,type LedgerRow} from './forecast';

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
