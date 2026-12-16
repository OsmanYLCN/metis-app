// Isolated SQL checks; never reads credentials or connects to the user's project.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=await PGlite.create();const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const task='a'.repeat(32),task2='b'.repeat(32),project='c'.repeat(32);let seq=1;
const empty=()=>({description:'',stage:'todo',parentId:null,dependencies:[],labels:[],fields:[],milestones:[],links:[],lifecycle:'active',estimateMinutes:0});
try{
 await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN BYPASSRLS;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT (auth.jwt()->>'sub')::uuid$$;INSERT INTO auth.users VALUES('${user}'),('${other}');`);
 const dir=new URL('../services/api/Database/Migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>/^00(0[1-9]|1[0-9])_.*\.sql$/.test(f)).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));

 await db.query('INSERT INTO metis.tasks(user_id,id,title) VALUES($1,$2,$3),($4,$5,$6)',[user,task,'Task',other,task2,'Other']);
 const baseEvent={title:'Focus',details:'',eventDate:'2026-01-31',startTime:'09:00',endTime:'10:00'};
 const plan={timeZone:'Europe/Istanbul',recurrence:{frequency:'monthly',interval:1,weekdays:[],until:null,count:3},exceptions:[],taskId:task,category:'block'};
 const goal={title:'Goal',description:'',state:'active',targetDate:null,progress:35,plan:{mode:'tasks',taskIds:[task],projectId:null}};
 const payload={...baseEvent,plan};
 await db.exec(`SET SESSION AUTHORIZATION metis_writer; SELECT set_config('request.jwt.claims','{"sub":"${user}","role":"authenticated","is_anonymous":false}',false)`);
 const write=async(id,kind,action,revision,p,op)=>(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[user,op??(seq++).toString(16).padStart(32,'0'),id,kind,action,revision,JSON.stringify(p)])).rows[0];
 const event='e'.repeat(32),goalId='f'.repeat(32),operation='9'.repeat(32);
 assert.equal((await write(event,'event','create',0,payload,operation)).outcome,'applied');
 assert.equal((await write(event,'event','create',0,payload,operation)).outcome,'replay');
 assert.equal((await write(event,'event','create',0,{...payload,title:'Other'},operation)).outcome,'operation_conflict');
 assert.equal((await write(goalId,'goal','create',0,goal)).outcome,'applied');
 assert.equal((await write(event,'event','update',1,{...baseEvent,title:'Legacy rename'})).outcome,'applied');
 assert.equal((await write(event,'event','update',2,{...payload,plan:{...plan,taskId:task2}})).outcome,'invalid');
 const ex={date:'2026-03-31',cancelled:false,movedDate:'2026-04-01',startTime:'09:00',endTime:'10:00'};
 assert.equal((await write(event,'event','update',2,{...payload,plan:{...plan,exceptions:[ex]}})).outcome,'applied');
 for(const invalid of [
  {...plan,category:null}, {...plan,timeZone:'No/Such_Zone'},
  {...plan,recurrence:{...plan.recurrence,frequency:null}},
  {...plan,recurrence:{...plan.recurrence,interval:0}},
  {...plan,recurrence:{...plan.recurrence,count:1},exceptions:[ex]},
  {...plan,exceptions:[{...ex,date:'2026-02-28'}]},
  {...plan,exceptions:[ex,ex]},
 ])assert.equal((await write(event,'event','update',3,{...payload,plan:invalid})).outcome,'invalid');
 const reminder='7'.repeat(32);
 const reminderPayload={...baseEvent,endTime:null,plan:{...plan,taskId:null,category:'reminder'}};
 assert.equal((await write(reminder,'event','create',0,{...reminderPayload,startTime:null})).outcome,'invalid');
 assert.equal((await write(reminder,'event','create',0,reminderPayload)).outcome,'applied');
 assert.equal((await write(reminder,'event','update',1,{...reminderPayload,plan:{...reminderPayload.plan,exceptions:[{...ex,startTime:null,endTime:null}]}})).outcome,'invalid');
 await db.exec('SET SESSION AUTHORIZATION metis_reader');
 const stored=(await db.query('SELECT payload FROM metis.domain_records WHERE id=$1',[reminder])).rows[0];
 assert.equal(stored.payload.plan.category,'reminder');
 const row=(await db.query('SELECT payload FROM metis.domain_records WHERE id=$1',[event])).rows[0];assert.equal(row.payload.plan.exceptions[0].movedDate,'2026-04-01');
 const feed=(await db.query("SELECT snapshot FROM metis.changes WHERE entity='event' ORDER BY position DESC LIMIT 1")).rows[0];assert.equal(feed.snapshot.plan.timeZone,'Europe/Istanbul');
 await db.exec(`SET SESSION AUTHORIZATION metis_writer; SELECT set_config('request.jwt.claims','{"sub":"${other}","role":"authenticated","is_anonymous":false}',false)`);
 assert.equal((await write(event,'event','update',3,payload)).outcome,'invalid');
 console.log('PASS planning SQL: migrations, reminders, receipts, recurrence limits/exceptions, malformed input, legacy preservation, owner references, change feed');
}catch(e){console.error(e.message);if(e.where)console.error(e.where);process.exitCode=1;}finally{await db.close()}
