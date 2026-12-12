import {invokeLocal} from '../storage/localCommit';
import type {TaskOwner} from '../tasks/client';
export type Book={accountId:string|null;memo:string;voided:boolean;reason:string};
export type Account={title:string;kind:'cash'|'bank'|'credit';card?:{limitCents:number;closingDay:number;dueDays:number}|null;currency:'TRY';openingCents:number;openingDate:string;archived:boolean};
export type Entry={title:string;direction:'income'|'expense';category:string;amountCents:number;entryDate:string;currency:'TRY';book:Book};
export type Transfer={title:string;fromAccountId:string;toAccountId:string;amountCents:number;entryDate:string;currency:'TRY';memo:string;voided:boolean;reason:string};
export type Installment={title:string;accountId:string;category:string;amountCents:number;entryDate:string;firstDate:string;count:number;currency:'TRY';memo:string;voided:boolean;reason:string};
export type Payload=Account|Entry|Transfer|Installment;
export type RecordItem={id:string;kind:'account'|'finance'|'transfer'|'installment';payload:Payload;digest:string;history?:{before:Payload|null;after:Payload|null;at:string}[]};
export type AccountItem=RecordItem&{payload:Account;balanceCents:number};
export type MoneyPage={items:RecordItem[];accounts:AccountItem[];total:number;hasMore:boolean;incomeCents:number;expenseCents:number;transferCents:number;movementCount:number;unassignedCents:number;missingAccounts:number;balanced:boolean;expenseCategories:Record<string,number>};
export const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
export const money=(cents:number)=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(cents/100);
export const amountText=(n:number)=>`${n<0?'-':''}${Math.floor(Math.abs(n)/100)}.${String(Math.abs(n)%100).padStart(2,'0')}`;
export function cents(text:string,signed=false){const s=text.trim().replace(',','.');if(!(signed?/^-?\d+(?:\.\d{1,2})?$/:/^\d+(?:\.\d{1,2})?$/).test(s))throw new Error('Tutarı en fazla iki ondalık basamakla yaz.');const [w,f='']=s.replace('-','').split('.');const n=(Number(w)*100+Number(f.padEnd(2,'0')))*(s.startsWith('-')?-1:1);if(!Number.isSafeInteger(n)||Math.abs(n)>999999999999||(!signed&&n<1))throw new Error('Geçerli bir tutar gir.');return n;}
export const fresh=(kind:RecordItem['kind']):Payload=>kind==='installment'?{title:'',accountId:'',category:'',amountCents:0,entryDate:today(),firstDate:today(),count:3,currency:'TRY',memo:'',voided:false,reason:''}:kind==='account'?{title:'',kind:'bank',currency:'TRY',openingCents:0,openingDate:today(),archived:false}:kind==='transfer'?{title:'',fromAccountId:'',toAccountId:'',amountCents:0,entryDate:today(),currency:'TRY',memo:'',voided:false,reason:''}:{title:'',direction:'expense',category:'',amountCents:0,entryDate:today(),currency:'TRY',book:{accountId:null,memo:'',voided:false,reason:''}};
export async function call<T>(command:string,owner:TaskOwner,args:Record<string,unknown>={}):Promise<T>{if(!window.__TAURI__)throw new Error('Windows uygulamasını aç.');try{return await invokeLocal(command,{owner,...args}) as T}catch(e){throw new Error(e==='conflict'?'Kayıt değişmiş veya hesap arşivlenmiş. Kaydı yeniden açıp kontrol et.':e==='notFound'?'Hesap veya kayıt bu cihazda bulunamadı. Önce eşitlemeyi kontrol et.':'İşlem tamamlanamadı. Alanları ve düzeltme nedenini kontrol et.')}}

export const describeBook=(v:object)=>{const b=v as Book;return (b.accountId??"Hesaba bağlanmamış")+" · "+(b.voided?"İptal":"Aktif")+(b.memo?" · "+b.memo:"")+(b.reason?" · "+b.reason:"")};

export function describeCard(value:unknown){const c=value as NonNullable<Account["card"]>;return `Limit: ${money(c.limitCents)} · Kesim günü: ${c.closingDay} · Ödeme: kesimden ${c.dueDays} gün sonra`;}
