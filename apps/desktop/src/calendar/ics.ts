import {ui} from '../ui/language';
import {defaultPlan,type Recurrence} from '../planning/client';
import {iso,local,moveDate} from './calendarModel';
import type {CalendarEvent,EventDraft} from './client';

const compact=(day:string)=>day.replaceAll('-','');
const escapeText=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,c=>'\\'+c);
const unescapeText=(s:string)=>s.replace(/\\([\\,;nN])/g,(_,c)=>/[nN]/.test(c)?'\n':c);
function fold(line:string){
 let bytes=0,result='';
 const encoder=new TextEncoder();
 for(const ch of line){
  const n=encoder.encode(ch).length;
  if(bytes+n>75){result+='\r\n ';bytes=1}
  bytes+=n;result+=ch;
 }
 return result;
}
// Export selected occurrences, not the complete recurring series.
export function writeICS(items:CalendarEvent[],zone:string){
 const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Metis//Calendar//TR','CALSCALE:GREGORIAN'];
 for(const e of items){
  const day=compact(e.eventDate);
  const time=(d:string,t:string)=>';TZID='+zone+':'+d+'T'+t.replace(':','')+'00';
  lines.push('BEGIN:VEVENT','UID:'+e.id+'-'+compact(e.occurrenceDate||e.eventDate)+'@metis','DTSTAMP:'+stamp,
   'SUMMARY:'+escapeText(e.title),'DESCRIPTION:'+escapeText(e.details),
   'DTSTART'+(e.startTime?time(day,e.startTime):';VALUE=DATE:'+day));
  if(!e.startTime)lines.push('DTEND;VALUE=DATE:'+compact(moveDate(e.eventDate,'day',1)));
  else if(e.endTime)lines.push('DTEND'+time(compact(e.endDate||e.eventDate),e.endTime));
  lines.push('END:VEVENT');
 }
 return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n');
}
function parseDate(value:string){
 const m=/^(\d{4})(\d\d)(\d\d)(?:T([01]\d|2[0-3])([0-5]\d)(?:00)?(Z)?)?$/.exec(value);
 if(!m)throw Error();
 const date=m.slice(1,4).join('-');
 if(date<'1900-01-01'||date>'9998-12-31'||iso(local(date))!==date)throw Error();
 return {date,time:m[4]?m[4]+':'+m[5]:null,utc:!!m[6]};
}
function rule(value:string):Recurrence{
 const fields:Record<string,string>=Object.fromEntries(value.split(';').map(p=>p.split('=')));
 const frequency=fields.FREQ?.toLowerCase();
 if(!['daily','weekly','monthly','yearly'].includes(frequency)||Object.keys(fields).some(k=>!['FREQ','INTERVAL','COUNT','UNTIL','BYDAY','WKST'].includes(k)))throw Error();
 const weekdays=fields.BYDAY?.split(',').map(d=>['MO','TU','WE','TH','FR','SA','SU'].indexOf(d)+1)??[];
 const interval=Number(fields.INTERVAL??1),count=fields.COUNT?Number(fields.COUNT):null;
 if(weekdays.includes(0)||(weekdays.length&&frequency!=='weekly')||fields.WKST&&fields.WKST!=='MO'||!Number.isInteger(interval)||interval<1||interval>99||
  count!==null&&(!Number.isInteger(count)||count<1||count>2000||fields.UNTIL)||fields.UNTIL&&fields.UNTIL.length!==8)throw Error();
 return {frequency:frequency as Recurrence['frequency'],interval,count,weekdays,until:fields.UNTIL?parseDate(fields.UNTIL).date:null};
}
export function readICS(input:string){
 const text=input.replace(/\r\n?/g,'\n').replace(/\n[ \t]/g,'');
 if(!text.includes('BEGIN:VCALENDAR')||!text.includes('END:VCALENDAR'))throw Error();
 const blocks=text.split('BEGIN:VEVENT\n').slice(1);
 if(!blocks.length||blocks.length>500)throw Error();
 const drafts:EventDraft[]=[];
 const excluded=new Set<string>();
 for(const block of blocks){
  const uid=block.match(/^UID:(.*)$/m)?.[1];
  if(uid&&/^RECURRENCE-ID[;:]/m.test(block))excluded.add(uid);
 }
 for(const block of blocks){
  try{
   if(!block.includes('\nEND:VEVENT'))continue;
   const fields=new Map<string,string>(),zones=new Map<string,string>();
   for(const line of block.split('\nEND:VEVENT')[0].replace(/^BEGIN:VALARM\n[\s\S]*?^END:VALARM/gm,'').split('\n')){
    const i=line.indexOf(':');if(i<1)continue;
    const head=line.slice(0,i),name=head.split(';')[0],tz=head.match(/;TZID="?([^";]+)/)?.[1];
    if(['EXDATE','RDATE','DURATION','RECURRENCE-ID'].includes(name)||name==='RRULE'&&fields.has(name))throw Error();
    if(tz)zones.set(name,tz);
    fields.set(name,line.slice(i+1));
   }
   if(fields.get('STATUS')==='CANCELLED'||excluded.has(fields.get('UID')||''))continue;
   const title=unescapeText(fields.get('SUMMARY')||'').trim(),details=unescapeText(fields.get('DESCRIPTION')||'');
   if(!title||title.length>200||details.length>5000||/[\x00-\x1f]/.test(title))continue;
   const start=parseDate(fields.get('DTSTART')||''),end=fields.has('DTEND')?parseDate(fields.get('DTEND')!):null;
   if(end&&(end.utc!==start.utc||zones.get('DTSTART')!==zones.get('DTEND')||
    (start.time?!end.time||end.date!==start.date||end.time<=start.time:!!end.time||end.date!==moveDate(start.date,'day',1))))continue;
   const plan=defaultPlan();
   plan.timeZone=start.utc?'UTC':zones.get('DTSTART')||'floating';
   if(plan.timeZone!=='floating')new Intl.DateTimeFormat('tr',{timeZone:plan.timeZone});
   if(fields.has('RRULE'))plan.recurrence=rule(fields.get('RRULE')!);
   drafts.push({title,details,eventDate:start.date,startTime:start.time,endTime:end?.time??null,plan});
  }catch{/* Unsupported events are reported before committing. */}
 }
 return {drafts,skipped:blocks.length-drafts.length};
}
export const providers=[
 {name:ui("Google Takvim","Google Calendar"),format:'text/calendar',import:readICS,export:writeICS},
 {name:'Outlook',format:'text/calendar',import:(text:string)=>readICS(text.replace(/^(DTSTART|DTEND);TZID="?Turkey Standard Time"?:/gmi,'$1;TZID=Europe/Istanbul:')),export:writeICS}
];
