import {dateLocale,ui} from '../ui/language';
import type {Fx,Track} from './tracking';
import {adjacentMonth} from './MonthComparison';
import type {RecordItem} from './money';

export const debtKinds={card:ui('Kredi kartı','Credit card'),overdraft:ui('Ek hesap','Overdraft'),loan:ui('Kredi','Loan'),tax:ui('Vergi','Tax'),other:ui('Diğer','Other')};
export const ruleKinds={income:ui('Gelir','Income'),fixed:ui('Sabit gider','Fixed expense'),utility:ui('Fatura','Bill'),subscription:ui('Abonelik','Subscription'),daily:ui('Günlük harcama','Daily spending'),payment:ui('Borç ödemesi','Debt payment')};
export type Debt={id:string;startDate?:string;title:string;kind:keyof typeof debtKinds;opening:number;limit:number|null;rate:number};
export type Rule={fx?:Fx;id:string;title:string;kind:keyof typeof ruleKinds;date:string;amount:number;count:number;target:string;memo:string;skip:string[]};
export type Asset={id:string;title:string;date:string;cost:number;value:number};
export type Plan={assets?:Asset[];limits?:Record<string,number>;tracks?:Track[];start:string;opening:number|null;payday:number;cardDay:number;autoCard:boolean;salaries:Record<string,number>;debts:Debt[];rules:Rule[]};
export type LedgerRow=Pick<RecordItem,'kind'|'id'|'payload'>&{schedule:[string,number][]};
export type Snapshot={plan:Plan|null;ledger:LedgerRow[];digest:string};
export const newPlan=(start:string):Plan=>({start,opening:null,payday:1,cardDay:15,autoCard:true,salaries:{},debts:[],rules:[]});
export const monthTitle=(month:string)=>new Date(month+'-01T12:00:00').toLocaleDateString(dateLocale,{month:'long',year:'numeric'});
const index=(month:string)=>Number(month.slice(0,4))*12+Number(month.slice(5,7));
const days=(month:string)=>new Date(+month.slice(0,4),+month.slice(5,7),0).getDate();
export const dateOf=(m:string,d:number)=>m+'-'+String(Math.min(days(m),d)).padStart(2,'0');
const total=(values:number[])=>values.reduce((a,b)=>a+b,0);
const sumDebt=(values:Record<string,number>)=>total(Object.values(values).map(n=>Math.max(0,n)));
const cardId=(id:string)=>'card:'+id;
type Kind=Rule['kind']|'debtOpening'|'salary'|'opening'|'refund'|'purchase'|'bill'|'advance';
type Flow={date:string;kind:Kind;amount:number;title:string;target:string;source:'ledger'|'plan'|'auto';rule?:string};
export function occurs(rule:Rule,month:string){
  const delta=index(month)-index(rule.date);
  return delta>=0&&(!rule.count||delta<rule.count);
}

export function changeSeries(original:Rule,next:Rule,month:string,newId:string):Rule[]{
  const elapsed=index(month)-index(original.date);
  if(!occurs(original,month)||elapsed<1||elapsed>600)throw Error(ui("Bu ay için seri ayrılamıyor.","Cannot split series this month."));
  const past={...original,count:elapsed,skip:original.skip.filter(m=>m<month)};
  if(!next.date.startsWith(month))throw Error(ui("Yeni başlangıç tarihi seçili ay içinde olmalı.","Start must be within the selected month."));
  const future={...next,id:newId,count:original.count?original.count-elapsed:0,
    skip:original.skip.filter(m=>m>=month)};
  return [past,future];
}

// Cash and credit are separate. A purchase increases the card balance once,
// while each installment contributes only its scheduled share to the next statement.
function ledgerFlows(ledger:LedgerRow[]){
  const cycles=new Map<string,{closingDay:number;dueDays:number}>();
  const accounts=new Set<string>(),cards:Debt[]=[],flows:Flow[]=[];
  let missing=false;
  for(const {payload:p,id} of ledger){
    if(!('openingCents' in p))continue;
    accounts.add(id);
    if(p.kind==='credit'&&p.card)cycles.set(cardId(id),p.card);
    if(p.kind==='credit')cards.push({id:cardId(id),title:p.title,kind:'card',opening:0,rate:0,limit:p.card?.limitCents??null});
  }
  const credit=new Set(cards.map(d=>d.id));
  function target(id:string|null){
    if(id&&!accounts.has(id))missing=true;
    return id&&credit.has(cardId(id))?cardId(id):'';
  }
  for(const {payload:p,id,schedule} of ledger){
    const push=(date:string,kind:Kind,amount:number,account:string)=>
      flows.push({date,kind,amount,target:account,title:p.title,source:'ledger'});
    if('openingCents' in p){
      const account=target(id);
      push(p.openingDate,'opening',account?-p.openingCents:p.openingCents,account);
    }else if('book' in p){
      if(p.book.voided)continue;
      const card=target(p.book.accountId);
      // A ledger can contain entries created in either interface language.
      const cat=p.category.trim().toLocaleLowerCase('tr-TR');
      const english=p.category.trim().toLowerCase();
      const salaryCategory=cat==='maaş'||english==='salary';
      const fixedCategory=['sabit gider','kira','fatura'].includes(cat)||
        ['fixed expense','rent','bills'].includes(english);
      const kind=p.direction==='income'
        ? (card?'refund':salaryCategory?'salary':'income')
        : (fixedCategory?'fixed':'daily');
      push(p.entryDate,kind,p.amountCents,card);
    }else if(!p.voided&&'firstDate' in p){
      const card=target(p.accountId);
      if(!card){missing=true;continue}
      push(p.entryDate,'purchase',p.amountCents,card);
      for(const [date,amount] of schedule)push(date,'bill',amount,card);
    }else if(!p.voided&&'fromAccountId' in p){
      const from=target(p.fromAccountId),to=target(p.toAccountId);
      if(from)push(p.entryDate,'advance',p.amountCents,from);
      if(to)push(p.entryDate,'payment',p.amountCents,to);
    }
  }
  return {cards,flows,missing,cycles};
}

export const debtStart=(debt:Debt,plan:Plan)=>debt.startDate??plan.start+'-01';
export function forecast(plan:Plan,ledger:LedgerRow[],today:string,focus=plan.start){
  const {cards,flows,missing,cycles}=ledgerFlows(ledger);
  const debts=[...plan.debts,...cards];
  // Changing the visible month must never move an opening balance or restart a series.
  const currentMonth=today.slice(0,7);
  const historyStart=adjacentMonth(focus,-35);
  const start=[historyStart,currentMonth,plan.start,...Object.keys(plan.salaries),
    ...plan.debts.map(d=>debtStart(d,plan).slice(0,7)),...plan.rules.map(r=>r.date.slice(0,7))].sort()[0];
  const end=[currentMonth,adjacentMonth(focus,35)].sort().pop()!;
  const balances:Record<string,number>=Object.fromEntries(debts.map(d=>[d.id,0]));
  const debtDates=new Map(plan.debts.map(d=>[d.id,debtStart(d,plan)]));
  let bank=0;
  function post(f:Flow){
    const n=f.amount,id=f.target;
    if(f.kind==='bill')return;
    if(!id)bank+=['income','salary','opening'].includes(f.kind)?n:-n;
    else{
      balances[id]+=f.kind==='payment'||f.kind==='refund'?-n:n;
      if(f.kind==='payment')bank-=n;
      if(f.kind==='advance')bank+=n;
    }
  }
  const byMonth=new Map<string,Flow[]>();
  for(const f of flows){
    const m=f.date.slice(0,7);
    if(m<start){post(f);continue}
    if(!byMonth.has(m))byMonth.set(m,[]);
    byMonth.get(m)!.push(f);
  }
  let calculatedOpening=bank;
  const unlinked=plan.rules.filter(r=>r.target&&!(r.target in balances));
  const warnings=new Set<string>();
  if(unlinked.length||missing)warnings.add(ui("Bazı hesaplar bulunamadı. Eksik bağlantıları kontrol et.","Missing accounts. Check links."));
  let due:Record<string,number>={};
  const previous=adjacentMonth(start,-1);
  for(const f of flows){
    if(f.target&&f.date.startsWith(previous)&&['daily','fixed','bill','refund'].includes(f.kind))
      due[f.target]=(due[f.target]??0)+(f.kind==='refund'?-f.amount:f.amount);
  }
  // Statement dates belong to individual cards. Payments are applied oldest first.
  const statements=new Map<string,Map<string,number>>();
  for(const id of cycles.keys())statements.set(id,new Map());
  function scheduleCard(f:Flow){
    const cycle=cycles.get(f.target);
    if(!cycle||!['daily','fixed','bill','refund'].includes(f.kind))return;
    const m=f.date.slice(0,7);
    const close=dateOf(+f.date.slice(8)>cycle.closingDay?adjacentMonth(m,1):m,cycle.closingDay);
    const dueDate=new Date(close+'T00:00:00Z');
    dueDate.setUTCDate(dueDate.getUTCDate()+cycle.dueDays);
    const key=dueDate.toISOString().slice(0,10);
    const queue=statements.get(f.target)!;
    queue.set(key,(queue.get(key)??0)+(f.kind==='refund'?-f.amount:f.amount));
  }
  for(const f of flows)if(f.date.slice(0,7)<start&&f.date.slice(0,7)>=adjacentMonth(start,-4))scheduleCard(f);
  let salary=0;
  const months=Array.from({length:index(end)-index(start)+1},(_,i)=>{
    const month=adjacentMonth(start,i);
    if(month===plan.start){
      calculatedOpening=bank;
      if(plan.opening!==null)bank=plan.opening;
    }
    const events=[...(byMonth.get(month)??[])];
    for(const d of plan.debts){
      const date=debtDates.get(d.id)!;
      if(!date.startsWith(month))continue;
      if(date.endsWith('-01'))balances[d.id]=d.opening;
      else events.push({date,kind:'debtOpening',amount:d.opening,target:d.id,title:d.title+ui(" · başlangıç"," · opening"),source:'plan'});
    }
    const current=month===today.slice(0,7);
    salary=plan.salaries[month]??salary;
    const paidSalary=events.filter(f=>f.kind==='salary');
    if(!paidSalary.length&&salary)events.push({date:dateOf(month,plan.payday),title:ui("Maaş","Salary"),amount:salary,kind:'salary',target:'',source:'plan'});
    for(const rule of plan.rules){
      if(!occurs(rule,month)||rule.skip.includes(month)||(rule.target&&!(rule.target in balances)))continue;
      const date=dateOf(month,+rule.date.slice(8));
      if(date<(debtDates.get(rule.target)??''))continue;
      events.push({date,kind:rule.kind==='utility'||rule.kind==='subscription'?'fixed':rule.kind,amount:rule.amount,title:rule.title,target:rule.target,source:'plan',rule:rule.id});
    }
    for(const event of events)scheduleCard(event);
    const startBank=bank,opening={...balances},billed:Record<string,number>={};
    const interest:Record<string,number>={},payments:Record<string,number>={};
    for(const d of debts){
      const base=Math.max(0,opening[d.id]);
      interest[d.id]=Math.floor(base/10000)*d.rate+Math.round((base%10000)*d.rate/10000);
      payments[d.id]=0;
      const paid=total(events.filter(e=>e.target===d.id&&e.kind==='payment').map(e=>e.amount));
      const queue=statements.get(d.id);
      if(queue){
        let credit=paid;
        for(const date of [...queue.keys()].sort()){
          if(date.slice(0,7)<month){queue.delete(date);continue}
          const outstanding=queue.get(date)!-credit;
          credit=Math.max(0,-outstanding);
          if(date.startsWith(month)){
            queue.delete(date);
            if(plan.autoCard&&month>=plan.start&&outstanding>0)
              events.push({date,kind:'payment',amount:outstanding,title:d.title+' · ekstre',target:d.id,source:'auto'});
          }else queue.set(date,Math.max(0,outstanding));
        }
        continue;
      }
      const auto=Math.max(0,Math.min(due[d.id]||0,opening[d.id])-paid);
      if(plan.autoCard&&auto>0&&(month>=plan.start||debtDates.has(d.id)))events.push({date:dateOf(month,plan.cardDay),kind:'payment',amount:auto,
        title:d.title+ui(" · önceki ay"," · previous month"),target:d.id,source:'auto'});
    }
    const dailyBars=Array(days(month)).fill(0) as number[];
    let income=0,fixed=0,daily=0,added=0,paid=0,salaryReceived=0;
    let bankNow=bank,now={...balances};
    events.sort((a,b)=>a.date.localeCompare(b.date)||Number(b.kind==='debtOpening')-Number(a.kind==='debtOpening'));
    for(const f of events){
      const id=f.target;
      if(f.kind==='payment'){
        if(f.source!=='ledger'&&f.amount>Math.max(0,balances[id]+interest[id])){
          f.amount=Math.max(0,balances[id]+interest[id]);
        }
        payments[id]+=f.amount;paid+=f.amount;
      }
      post(f);
      if(f.kind==='income'||f.kind==='salary')income+=f.amount;
      if(f.kind==='salary'&&f.date<=today)salaryReceived+=f.amount;
      if(f.kind==='daily')dailyBars[+f.date.slice(8)-1]+=f.amount;
      if(!id){
        if(f.kind==='fixed')fixed+=f.amount;
        if(f.kind==='daily')daily+=f.amount;
      }else{
        if(['daily','fixed','purchase'].includes(f.kind))added+=f.amount;
        if(['daily','fixed','bill','refund'].includes(f.kind))
          billed[id]=(billed[id]||0)+(f.kind==='refund'?-f.amount:f.amount);
      }
      if(f.date<=today){bankNow=bank;now={...balances}}
    }
    for(const d of debts)balances[d.id]+=interest[d.id];
    due=billed;
    const remaining=income-fixed-paid-daily;
    const left=current?days(month)-Number(today.slice(8))+1:month>today.slice(0,7)?days(month):0;
    const debt=sumDebt(balances);
    const credit=total(Object.values(balances).map(n=>Math.max(0,-n)));
    const net=bank+credit-debt;
    const limit=left?Math.floor(Math.max(0,remaining)/left):0;
    const values=[bank,net,debt,income,paid,added,startBank,bankNow,remaining,fixed,daily,credit,...Object.values(balances)];
    if(values.some(v=>!Number.isSafeInteger(v)||Math.abs(v)>9e13))throw new Error(ui("Tahmin hesaplama sınırını aşıyor. Faiz ve tutarları kontrol et.","Forecast exceeds limit. Check rates and amounts."));
    return {month,events,opening,interest,payments,balances:{...balances},bank,bankNow,now,debtNow:sumDebt(now),
      debt,net,credit,income,fixed,paid,daily,added,startBank,remaining,left,limit,dailyBars,salary,
      salaryReceived,actualSalary:paidSalary.length>0,expectedSalary:paidSalary.length?total(paidSalary.map(f=>f.amount)):salary};
  });
  const selected=index(focus)-index(start);
  const january=selected-Number(focus.slice(5))+1;
  return {rows:months.slice(selected,selected+36),history:months.slice(selected-35,selected+1),
    year:months.slice(january,january+12),present:months[index(currentMonth)-index(start)],
    debts,warnings:[...warnings],calculatedOpening};
}
export type Projection=ReturnType<typeof forecast>;
export type Month=Projection['rows'][number];
