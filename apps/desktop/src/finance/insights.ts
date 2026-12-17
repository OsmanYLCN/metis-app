import type {LedgerRow,Asset,Month,Plan} from './forecast';
export function actual(ledger:LedgerRow[],period:string){
  let income=0,expense=0;
  const categories=new Map<string,number>();
  for(const {payload:p} of ledger){
    if(!('category' in p)||!p.entryDate.startsWith(period))continue;
    if('book' in p){
      if(p.book.voided)continue;
      if(p.direction==='income'){income+=p.amountCents;continue}
    }else if(p.voided)continue;
    expense+=p.amountCents;
    categories.set(p.category,(categories.get(p.category)??0)+p.amountCents);
  }
  return {income,expense,net:income-expense,categories:[...categories].sort((a,b)=>b[1]-a[1])};
}
export function holdings(items:Asset[],month:string){
  const latest=new Map<string,Asset>();
  for(const a of items){
    const k=a.title.trim().toLocaleLowerCase('tr');
    if(a.date.slice(0,7)<=month&&(!latest.has(k)||latest.get(k)!.date<a.date))latest.set(k,a);
  }
  const assets=[...latest.values()];
  return {assets,value:assets.reduce((s,a)=>s+a.value,0),cost:assets.reduce((s,a)=>s+a.cost,0)};
}
export function simulate(rows:Month[],delta:number,once:number){
  return rows.map((r,i)=>({month:r.month,base:r.bank,changed:r.bank+delta*(i+1)-once}));
}
export function dailyUsage(plan:Plan,ledger:LedgerRow[],date:string){
  const limit=plan.limits?.[date.slice(0,7)]??0;
  const spent=actual(ledger,date).expense;
  return {limit,spent,warning:limit>0&&spent>=limit*.8};
}
