import {expect,it} from 'vitest';
import {overlay} from './LinkedCalendar';

it('keeps all-day boundaries exclusive and clips the displayed range',()=>{
 const entries=overlay('google',[{id:'a',title:null,all:true,start:'2026-12-05',end:'2026-12-09'}],'Europe/Istanbul','2026-12-07','2026-12-10');
 expect(entries.map(e=>e.eventDate)).toEqual(['2026-12-07','2026-12-08']);
 expect(entries[0].startTime).toBeNull();
 expect(entries[0].title).toContain('Meşgul');
});

it('uses the displayed zone for Graph UTC and Google offsets',()=>{
 const e={id:'b',title:'Test',all:false,start:'2026-12-06T22:00:00.0000000',end:'2026-12-06T23:00:00.0000000'};
 for(const provider of ['google','outlook'] as const){
   const [entry]=overlay(provider,[provider==='google'?{...e,start:e.start+'+00:00',end:e.end+'+00:00'}:e],'Europe/Istanbul','2026-12-07','2026-12-10');
   expect([entry.eventDate,entry.startTime,entry.endTime]).toEqual(['2026-12-07','01:00','02:00']);
 }
});
