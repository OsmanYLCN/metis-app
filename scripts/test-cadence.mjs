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
 for(const f of (await readdir(dir)).filter(f=>/^00(0[1-9]|1[012])_.*\.sql$/.test(f)).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));


 const today='2026-01-05',ruleId='d'.repeat(32),step='e'.repeat(32);
 const rule={title:'Read',details:'',mode:'habit',startDate:today,timeZone:'Europe/Istanbul',recurrence:{frequency:'daily',interval:1,weekdays:[],until:null,count:null},steps:[],target:20,unit:'pages',goalId:null,projectId:null,paused:false};
 const {createHash}=await import('node:crypto');
 const logId=createHash('sha256').update('metis-log-v1:'+user+':'+ruleId+':'+today+':habit').digest('hex').slice(0,32);
 const log={title:'Read',ruleId,day:today,stepId:'habit',value:5,target:20};
 await db.exec(`SET SESSION AUTHORIZATION metis_writer; SELECT set_config('request.jwt.claims','{"sub":"${user}","role":"authenticated","is_anonymous":false}',false)`);
 const write=async(id,kind,action,revision,p,op)=>(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[user,op??(seq++).toString(16).padStart(32,'0'),id,kind,action,revision,JSON.stringify(p)])).rows[0];
 assert.equal((await write(ruleId,'practice','create',0,rule)).outcome,'applied');
 assert.equal((await write(logId,'checkin','create',0,log,'9'.repeat(32))).outcome,'applied');
 assert.equal((await write(logId,'checkin','create',0,log,'9'.repeat(32))).outcome,'replay');
 assert.equal((await write(logId,'checkin','update',1,{...log,value:20})).outcome,'applied');
 assert.equal((await write(logId,'checkin','update',1,{...log,value:0})).outcome,'conflict');
 assert.equal((await write(logId,'checkin','update',2,{...log,target:1})).outcome,'invalid');
 assert.equal((await write('f'.repeat(32),'checkin','create',0,log)).outcome,'invalid');
 assert.equal((await write(ruleId,'practice','update',1,{...rule,mode:'task',target:1})).outcome,'invalid');
 assert.equal((await write(ruleId,'practice','update',1,{...rule,target:30,paused:true})).outcome,'applied');
 assert.equal((await write(logId,'checkin','update',2,{...log,value:12})).outcome,'applied');
 for(const p of [{...rule,target:0},{...rule,mode:null},{...rule,steps:[{id:step,title:'Invalid habit step'}]},{...rule,goalId:'a'.repeat(32)},{...rule,timeZone:'floating'},{...rule,recurrence:{...rule.recurrence,interval:0}}])
 assert.equal((await write('a'.repeat(32),'practice','create',0,p)).outcome,'invalid');
 await db.exec('SET SESSION AUTHORIZATION metis_reader');
 const entry=(await db.query("SELECT payload FROM metis.domain_records WHERE id=$1",[logId])).rows[0];assert.equal(entry.payload.target,20);
 const feed=(await db.query("SELECT snapshot FROM metis.changes WHERE entity='checkin' ORDER BY position DESC LIMIT 1")).rows[0];assert.equal(feed.snapshot.value,12);
 await db.exec(`SET SESSION AUTHORIZATION metis_writer;SELECT set_config('request.jwt.claims','{"sub":"${other}","role":"authenticated","is_anonymous":false}',false)`);
 assert.equal((await write(ruleId,'practice','update',2,rule)).outcome,'invalid');
 console.log('PASS cadence SQL: 0001–0012, repeat receipts, ownership, stable day identity, immutable history, paused sources, invalid inputs and feed');
}catch(e){console.error(e.message);if(e.where)console.error(e.where);process.exitCode=1;}finally{await db.close()}
