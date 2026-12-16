import {expect,it} from 'vitest';
import {datesFor,moveDate} from './calendarModel';
import {readICS,writeICS} from './ics';
import {holidays} from './layers';

it('counts leap days and national holidays',()=>{
 const dates=datesFor('2028-03-18','year');
 expect(dates).toHaveLength(366);
 expect(dates.at(-1)).toBe('2028-12-31');
 expect(moveDate('2028-02-29','year',-1)).toBe('2027-02-28');
 expect(holidays(dates).find(e=>e.eventDate==='2028-02-29')?.title).toContain('Ramazan');
});
it('round trips folded Turkish text and local timestamps without creating extra events',()=>{
 const title='Çarşamba, öğle; '.repeat(6).trim();
 const details='Not\nBEGIN:VEVENT\nGörüşme \\';
 const item={title,details,eventDate:'2027-03-01',startTime:'09:30',endTime:'10:00',revision:1,id:'a',createdAt:'',updatedAt:''};
 const out=writeICS([item,{...item,id:'b',startTime:null,endTime:null}],'Europe/Istanbul');
 expect(out.split('\r\n').every(line=>new TextEncoder().encode(line).length<=75)).toBe(true);
 const {drafts,skipped}=readICS(out);
 expect(skipped).toBe(0);
 expect(drafts).toHaveLength(2);
 expect(drafts[0]).toMatchObject({title,details,startTime:'09:30',endTime:'10:00',plan:{timeZone:'Europe/Istanbul'}});
 expect(drafts[1].startTime).toBeNull();
});
it('imports weekly rules but skips exceptions and invalid dates',()=>{
 const event='BEGIN:VEVENT\nSUMMARY:Plan\nDTSTART:20270101T120000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO,FR;COUNT=8\nEND:VEVENT\n';
 const result=readICS('BEGIN:VCALENDAR\n'+event+event.replace('20270101','20270230')+event.replace('SUMMARY','EXDATE:20270101\nSUMMARY')+'END:VCALENDAR');
 expect(result.skipped).toBe(2);
 expect(result.drafts[0].plan?.recurrence.weekdays).toEqual([1,5]);
});
