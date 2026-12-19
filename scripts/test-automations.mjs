// Isolated SQL checks; never reads credentials or connects to the user's project.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=await PGlite.create();const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
let seq=1;
try{
 await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN BYPASSRLS;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT (auth.jwt()->>'sub')::uuid$$;INSERT INTO auth.users VALUES('${user}'),('${other}');`);
 const dir=new URL('../services/api/Database/Migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>/^00(0[1-9]|1[01234567])_.*\.sql$/.test(f)).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));



 await db.exec(await readFile(new URL('0023_automation_conditions.sql',dir),'utf8'));
 const id='a'.repeat(32),project='b'.repeat(32);
 const p={title:'Daily',enabled:true,trigger:'daily',at:'09:00',timeZone:'Europe/Istanbul',startDate:'2026-12-01',weekdays:[1,2,3,4,5],projectId:null,action:'task',actionTitle:'Plan {date}',body:'Details',lifecycle:'active'};
 const valid=async payload=>(await db.query('SELECT metis.valid_automation_payload($1::jsonb) AS ok',[JSON.stringify(payload)])).rows[0].ok;
 for(const trigger of ['weekly','goalDue','projectProgress','budget','billDue']){
   const r={...p,trigger,action:'notify',projectId:trigger==='projectProgress'?project:null,endDate:'2027-01-01'};
   if(trigger!=='weekly')r.threshold=10;
   assert.equal(await valid(r),true,trigger);
   assert.equal(await valid({...r,threshold:110}),false);
   assert.equal(await valid({...r,endDate:'2026-11-30'}),false);
   if(['budget','billDue'].includes(trigger))assert.equal(await valid({...r,action:'task'}),false);
 }
 await db.exec(`SET SESSION AUTHORIZATION metis_writer;SELECT set_config('request.jwt.claims','{"sub":"${user}","role":"authenticated","is_anonymous":false}',false)`);
 const write=async(action,rev,p,op)=>(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[user,op??(seq++).toString(16).padStart(32,'0'),id,'automation',action,rev,JSON.stringify(p)])).rows[0];
 for(const invalid of [{...p,weekdays:[]},{...p,weekdays:[1,1]},{...p,weekdays:[8]},{...p,at:'25:00'},{...p,timeZone:'Invalid/Zone'},{...p,enabled:'true'},{...p,trigger:'taskDue'},{...p,projectId:project}])assert.equal((await write('create',0,invalid)).outcome,'invalid');
 assert.equal((await write('create',0,p,'9'.repeat(32))).outcome,'applied');assert.equal((await write('create',0,p,'9'.repeat(32))).outcome,'replay');
 assert.equal((await write('update',1,{...p,enabled:false})).outcome,'applied');assert.equal((await write('update',1,p)).outcome,'conflict');
 assert.equal((await write('delete',2,{})).outcome,'invalid');assert.equal((await write('update',2,{...p,lifecycle:'trashed'})).outcome,'applied');
 assert.equal((await write('update',3,{...p,trigger:'goalDue',threshold:3,endDate:'2027-12-31'})).outcome,'applied');
 await db.exec('SET SESSION AUTHORIZATION metis_reader');const feed=(await db.query("SELECT snapshot FROM metis.changes WHERE entity='automation' ORDER BY position DESC LIMIT 1")).rows[0].snapshot;assert.equal(feed.action,'task');assert.equal(feed.threshold,3);assert.equal(feed.endDate,'2027-12-31');assert.deepEqual(feed.weekdays,p.weekdays);
 await db.exec(`SELECT set_config('request.jwt.claims','{"sub":"${other}","role":"authenticated","is_anonymous":false}',false)`);assert.equal((await db.query('SELECT id FROM metis.domain_records WHERE id=$1',[id])).rows.length,0);
 await db.exec('SET SESSION AUTHORIZATION metis_writer');const wrong=(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[user,'e'.repeat(32),id,'automation','update',4,JSON.stringify(p)])).rows[0];assert.equal(wrong.outcome,'invalid');
 console.log('PASS automations SQL: migrations 1-17 + 23, field and schedule guards, project ownership, replay, CAS, trash, feed and account isolation');
}catch(e){console.error(e.message);if(e.where)console.error(e.where);process.exitCode=1;}finally{await db.close()}
