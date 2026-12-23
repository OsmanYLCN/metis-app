import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptance,pending,budget} from './release-status.mjs';

test('reject stale or partial acceptance',()=>{
  const checks=Object.fromEntries(Object.keys(acceptance).map(k=>[k,true]));
  assert.deepEqual(pending({version:'a',checks},'a'),[]);
  assert.equal(pending({version:'a',checks},'b').length,Object.keys(acceptance).length);
  checks.devices='true';
  assert.deepEqual(pending({version:'a',checks},'a'),['devices']);
});
test('budget requires current complete figures and warns before limit',()=>{
  const bill={month:'2026-01',limit:100,server:20,database:0,storage:0,backup:0,email:0,assistant:0,other:0};
  assert.equal(budget(bill,'2026-02'),'missing');
  for(const [storage,expected] of [[null,'missing'],[-1,'missing'],[0,'ok'],[60,'warning'],[80,'over']])
    assert.equal(budget({...bill,storage},bill.month),expected);
});
