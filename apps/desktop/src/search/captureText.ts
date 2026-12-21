import {ui} from '../ui/language';
import type {CaptureKind} from '../dashboard/preferences';
import type {Recurrence} from '../planning/client';

type Frequency=Recurrence['frequency'];
type Token='date'|'time'|'repeat'|'amount'|'url';
const pad=(v:number)=>String(v).padStart(2,'0');
const iso=(d:Date)=>String(d.getFullYear()).padStart(4,'0')+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const days=['pazartesi','sali','carsamba','persembe','cuma','cumartesi','pazar'];
const englishDays=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const weekday=(day:string)=>Math.max(days.indexOf(day),englishDays.indexOf(day));
const months=['ocak','subat','mart','nisan','mayis','haziran','temmuz','agustos','eylul','ekim','kasim','aralik'];
const fold=(s:string)=>s.toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g,c=>({ç:'c',ğ:'g',ı:'i',ö:'o',ş:'s',ü:'u'}[c]!));
const period:Record<string,Frequency>={day:'daily',week:'weekly',month:'monthly',year:'yearly',gun:'daily',hafta:'weekly',ay:'monthly',yil:'yearly'};

export function safeLink(text:string){
  if(!/^https?:\/\/[^\s\\]+$/i.test(text))return '';
  try{
    const url=new URL(text);
    return !url.username&&!url.password&&url.hostname?url.href:'';
  }catch{return ''}
}

export function normalizeAmount(text:string){
  const raw=text.trim();
  return /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(raw)?raw.replaceAll('.',''):raw;
}

// Work in local calendar days. Removing matched spans only from supported fields
// keeps amounts in task titles, dates in notes and all URL parameters intact.
export function parseCapture(raw:string,kind:CaptureKind,now=new Date()){
  const base=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);
  const after=(n:number)=>{
    const d=new Date(base);d.setDate(d.getDate()+n);return iso(d);
  };
  const spans:{type:Token;start:number;end:number}[]=[];
  let rest=fold(raw);
  function take(type:Token,re:RegExp){
    const m=re.exec(rest);
    if(m){
      const start=m.index,end=start+m[0].length;
      spans.push({type,start,end});
      rest=rest.slice(0,start)+' '.repeat(end-start)+rest.slice(end);
    }
    return m;
  }
  let url='';
  const link=raw.match(/https?:\/\/[^\s]+/i);
  if(link){
    url=link[0].replace(/[.,;!?]+$/,'');
    take('url',/https?:\/\/[^\s]+/);
  }
  let amount='',date='',start='',end='',warning='';
  let frequency:Frequency='none',interval=1,weekdays:number[]=[];
  const money=take('amount',/(?<![\w.,:₺-])(?:₺\s*\d+(?:[.,]\d+)*|\d+(?:[.,]\d+)*\s*(?:tl|try|lira|₺))(?!\w)/);
  if(money)amount=normalizeAmount(money[0].replace(/tl|try|lira|₺/g,''));
  const specific=take('repeat',/\bher\s+(hafta\s+ici|hafta\s+sonu|pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar)\b/)??take('repeat',/\bevery\s+(weekday|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/);
  const monthly=take('repeat',/\bher\s+ayin\s+(\d{1,2})(?:['’]?(?:inde|inda|unde|nda|nde))?\b/);
  if(specific){
    frequency='weekly';
    const word=specific[1].replace(/\s+/g,' ');
    weekdays=word==='hafta ici'||word==='weekday'?[1,2,3,4,5]:word==='hafta sonu'||word==='weekend'?[6,7]:[weekday(word)+1];
    date=after(Math.min(...weekdays.map(d=>(d-base.getDay()+7)%7)));
  }else if(monthly){
    frequency='monthly';
    const n=Number(monthly[1]);
    for(let i=0;i<3;i++){
      const candidate=new Date(base.getFullYear(),base.getMonth()+i,n,12);
      if(candidate>=base&&candidate.getDate()===n){date=iso(candidate);break}
    }
    if(!date)warning=ui('Ayın gününü kontrol et.','Check the day of the month.');
  }else{
    const rep=take('repeat',/\b(?:her\s+(?:(\d{1,2})\s+)?(gun|hafta|ay|yil)|(\d{1,2})\s+(gun|hafta|ay|yil)(?:de|da)\s+bir|gunluk|haftalik|aylik|yillik)\b/)??take('repeat',/\bevery\s+(?:(\d{1,2})\s+)?(day|week|month|year)s?\b/);
    if(rep){
      interval=Number(rep[1]??rep[3]??1);
      frequency=period[rep[2]??rep[4]??rep[0].slice(0,-3)];
      if(!interval)warning=ui('Tekrar aralığı en az 1 olmalı.','Repeat interval must be at least 1.');
    }
  }
  const numeric=take('date',/(?<![\w./-])(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})[./-](\d{1,2})[./-](\d{4}))(?:['’](?:de|da|te|ta))?(?!\w)/);
  const written=numeric?null:take('date',/\b(\d{1,2})\s+(ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik)(?:\s+(\d{4}))?(?:['’]?(?:ta|te|da|de))?\b/);
  if(numeric||written){
    const year=numeric?Number(numeric[1]??numeric[6]):Number(written![3]??base.getFullYear());
    const month=numeric?Number(numeric[2]??numeric[5]):months.indexOf(written![2])+1;
    const day=numeric?Number(numeric[3]??numeric[4]):Number(written![1]);
    const d=new Date(year,month-1,day,12);
    if(d.getMonth()!==month-1||d.getDate()!==day||d.getFullYear()!==year)warning=ui('Bu tarih geçersiz. Günü ve ayı kontrol et.','Invalid date. Check day and month.');
    else {
      if(written&&!written[3]&&d<base&&kind!=='expense')d.setFullYear(year+1);
      if(d.getDate()!==day)warning=ui('Bu tarih için yılı da yaz.','Include the year for this date.');
      else date=iso(d);
    }
  }else{
    const relative=take('date',/\b(?:today|tomorrow|yesterday|in\s+(\d{1,3})\s+(day|week)s?)\b/)??take('date',/\b(?:bugun|yarin|obur\s+gun|dun|(\d{1,3})\s+(gun|hafta)\s+sonra)\b/);
    if(relative)date=after(relative[1]?Number(relative[1])*(relative[2]==='hafta'||relative[2]==='week'?7:1):({bugun:0,yarin:1,dun:-1,today:0,tomorrow:1,yesterday:-1}[relative[0]]??2));
    else if(!specific&&!monthly){
      const week=take('date',/\b(?:(next|this)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/)??take('date',/\b(?:(gelecek|onumuzdeki|bu)\s+)?(pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar)(?:['’](?:ya|ye|a|e))?\b/);
      if(week){
        const delta=weekday(week[2])-(base.getDay()+6)%7;
        date=after(week[1]?delta+(week[1]==='bu'||week[1]==='this'?0:7):(delta+7)%7);
      }
    }
  }
  const delay=take('time',/\bin\s+(\d{1,3})\s+(minute|hour)s?\b/)??take('time',/\b(\d{1,3})\s*(dakika|dk|saat)\s+sonra\b/);
  if(delay){
    const target=new Date(now.getTime()+Number(delay[1])*(delay[2]==='saat'||delay[2]==='hour'?60:1)*60000);
    date=iso(target);start=pad(target.getHours())+':'+pad(target.getMinutes());
  }
  const clock=delay?null:take('time',/(?<![\w.,:/-])(?:(?:saat|at)\s+)?(\d{1,2})[:.](\d{2})(?:\s*[-–]\s*(\d{1,2})[:.](\d{2}))?(?:['’]?(?:da|de|ta|te))?(?![\w./])/)
    ??take('time',/\b(?:saat\s+(\d{1,2})(?:['’]?(?:da|de|ta|te))?|(\d{1,2})['’](?:da|de|ta|te))\b/);
  if(clock){
    const simple=!clock[0].includes(':')&&!clock[0].includes('.');
    const h=Number(clock[1]??clock[2]),m=simple?0:Number(clock[2]);
    if(h>23||m>59||Number(clock[3])>23||Number(clock[4])>59)warning=ui('Saati 00:00 ile 23:59 arasında yaz.','Enter a time from 00:00 to 23:59.');
    else{
      start=pad(h)+':'+pad(m);
      if(clock[3])end=pad(Number(clock[3]))+':'+clock[4];
    }
  }
  const timed=kind==='event'||kind==='reminder';
  const supported:Token[]=timed?['date','time','repeat']:kind==='expense'?['amount','date']:kind==='link'?['url']:
    kind==='task'||kind==='goal'?['date']:[];
  const used=spans.filter(s=>supported.includes(s.type)).sort((a,b)=>b.start-a.start);
  let title=raw;
  for(const s of used)title=title.slice(0,s.start)+' '+title.slice(s.end);
  title=title.trim().replace(/\s+/g,' ');
  if(!title&&kind==='link'&&safeLink(url))title=new URL(url).hostname;
  const suggested:CaptureKind=url?'link':amount?'expense':end?'event':start||frequency!=='none'?'reminder':'task';
  return {title,date,start,end,frequency,interval,weekdays,amount,url,suggested,
    matched:used.length>0,warning:used.length?warning:''};
}
