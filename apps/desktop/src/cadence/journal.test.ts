import {describe,expect,it} from 'vitest';
import {build,monday,reportDates,seriesFor,sum,type Metric} from './journal';

const metric:Metric={kind:'metric',source:'',title:'Test',unit:'km',period:'week',archived:false,
  targets:{'2025-12-22':2,'2025-12-29':3},values:{}};
describe('tracking journal',()=>{
  it('uses Monday totals and preserves targets across New Year without counting later days',()=>{
    expect(monday('2026-01-01')).toBe('2025-12-29');
    const series=seriesFor(metric,{'2025-12-28':2,'2025-12-29':1.2,'2026-01-01':1.8,'2026-01-02':3},'2026-01-01');
    expect(series.current).toMatchObject({value:3,target:3,done:true});
    expect(series.history[1].target).toBe(2);
    expect(series.streak).toBe(2);
    expect(series.history).toHaveLength(52);
  });
  it('distinguishes zero from missing and resets the daily streak on a gap',()=>{
    const result=seriesFor({...metric,period:'day'},{'2026-01-02':4,'2026-01-03':0,'2026-01-05':3},'2026-01-05');
    expect(result.history[1].recorded).toBe(false);
    expect(result.history[2].recorded).toBe(true);
    expect(result.streak).toBe(1);
    expect(result.history).toHaveLength(364);
  });
  it('keeps amounts for habits and counts only complete routines',()=>{
    const d='2026-01-01';
    const model=build({activity:{practices:[['a','A','habit','km'],['b','B','routine','kez']],
      logs:[['a',d,'4','3'],['b',d,'1','2'],['b','2026-01-02','2','2']],facts:[[d,'focus','90']]},
      rows:[{id:'steps:a',digest:'x',payload:{kind:'steps',items:[{id:'a',title:'x',due:'',done:d}]}}]});
    expect(model.values.get('a')?.[d]).toBe(4);
    expect(model.days.habits[d]).toBe(1);
    expect(model.days.focus[d]).toBe(1.5);
    expect(model.days.steps[d]).toBe(1);
    expect(sum(model.days.routines,d,'2026-01-02')).toBe(1);
    expect(model.values.get('b')?.[d]).toBe(0);
  });
  it('clamps prior periods and excludes future dates from reports',()=>{
    expect(reportDates('2024-02-01','year','2024-02-29')).toMatchObject({until:'2023-02-28',to:'2024-02-29'});
    expect(reportDates('2026-03-01','month','2026-03-30').until).toBe('2026-02-28');
    expect(reportDates('2026-01-02','month','2026-01-04').spans).toHaveLength(4);
    expect(reportDates('2024-02-01','month','2026-02-01').spans).toHaveLength(29);
  });
});
