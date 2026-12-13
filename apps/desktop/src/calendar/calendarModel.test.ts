import {expect,it} from 'vitest';
import {clock,datesFor,moveDate,positions} from './calendarModel';
import type {CalendarEvent} from './client';

it('keeps the selected date in range across short months and year boundaries',()=>{
  expect(moveDate('2028-01-31','month',1)).toBe('2028-02-29');
  expect(moveDate('2026-01-01','day',-1)).toBe('2025-12-31');
  const week=datesFor('2027-01-01','week');
  expect(week[0]).toBe('2026-12-28');
  expect(week[6]).toBe('2027-01-03');
  expect(datesFor('2028-02-29','agenda')).toHaveLength(29);
  expect(datesFor('2026-11-30','month')).toHaveLength(42);
  expect(clock('Europe/Istanbul',new Date('2026-12-31T21:05:00Z'))).toEqual({day:'2027-01-01',minute:5});
});

it('places concurrent meetings side by side and restores full width after the group',()=>{
  const event=(startTime:string,endTime:string):CalendarEvent=>({
    id:startTime,title:'Test',details:'',eventDate:'2026-12-13',revision:1,createdAt:'',updatedAt:'',startTime,endTime
  });
  const layout=positions([event('10:30','11:30'),event('10:00','11:00'),event('11:00','12:00'),event('12:00','13:00')]);
  expect(layout.map(e=>[e.column,e.columns])).toEqual([[0,2],[1,2],[0,2],[0,1]]);
});
