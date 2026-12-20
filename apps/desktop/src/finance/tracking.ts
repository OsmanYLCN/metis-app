import {ui} from '../ui/language';
export const currencies=['TRY','USD','EUR','GBP','CHF','CAD','AUD'] as const;
export type Currency=typeof currencies[number];
export type Fx={currency:Currency;units:number;rate:number};
export const names={owe:ui('Borcum','I owe'),claim:ui('Alacağım','Owed to me'),saving:ui('Birikim hedefi','Savings goal')};
export type Track={id:string;kind:keyof typeof names;person:string;title:string;start:string;due:string;
  currency:Currency;amount:number;entries:{date:string;amount:number}[]};
export function display(n:number,currency:Currency){
  return (n/100).toLocaleString('tr-TR',{style:'currency',currency});
}
export function converted(units:number,currency:Currency,raw:string){
  if(currency==='TRY')return {amount:units,fx:undefined};
  const text=raw.trim().replace(',','.');
  const rate=Math.round(Number(text)*10000);
  if(!/^\d+(\.\d{1,4})?$/.test(text)||rate<1||rate>1e9)throw Error('Kuru en fazla dört ondalık basamakla gir.');
  const amount=Number((BigInt(units)*BigInt(rate)+5000n)/10000n);
  if(amount<1||amount>999999999999)throw Error('TL karşılığını kontrol et.');
  return {amount,fx:{units,currency,rate}};
}
export function progress(t:Track,date:string){
  return t.entries.reduce((n,e)=>n+(e.date<=date?e.amount:0),0);
}
export function checkTrack(t:Track){
  if(!t.title||(t.kind!=='saving'&&!t.person))throw Error('Ad alanlarını doldur.');
  if(t.due<t.start)throw Error('Vade başlangıçtan önce olamaz.');
  let n=0;
  for(const e of t.entries){
    n+=e.amount;
    if(e.date<t.start||n<0||n>t.amount)throw Error('Hareket tarihini ve tutarını kontrol et. Bakiye sıfır ile toplam tutar arasında kalmalı.');
  }
}
