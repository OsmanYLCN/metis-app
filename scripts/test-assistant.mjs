// Isolated SQL checks; never reads credentials or connects to the user's project.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=await PGlite.create();const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
let seq=1;
try{
 await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN BYPASSRLS;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT (auth.jwt()->>'sub')::uuid$$;INSERT INTO auth.users VALUES('${user}'),('${other}');`);
 const dir=new URL('../services/api/Database/Migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>/^00(0[1-9]|1[012345678])_.*\.sql$/.test(f)).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));




 await db.exec(await readFile(new URL('0022_assistant_models.sql',dir),'utf8'));
 const id='a'.repeat(32),turn='b'.repeat(32);
 const p={title:'Chat',archived:false,turns:[{id:turn,day:'2026-12-06',prompt:'Plan',context:[{kind:'note',id:'c'.repeat(32),title:'Selected',text:'Selected text only'}],history:[],provider:'demo',state:'done',reply:'Suggestion',model:'local-demo',inputTokens:0,outputTokens:0,truncated:false,at:'2026-12-06T10:00:00Z'}],actions:[]};
 for(const provider of ['ollama','personal','untrusted']){
   const payload={...p,turns:[{...p.turns[0],provider,context:[{...p.turns[0].context[0],kind:'file'}]}]};
   assert.equal((await db.query('SELECT metis.valid_assistant_payload($1::jsonb) AS valid',[JSON.stringify(payload)])).rows[0].valid,provider!=='untrusted');
 }
 await db.exec(`SET SESSION AUTHORIZATION metis_writer;SELECT set_config('request.jwt.claims','{"sub":"${user}","role":"authenticated","is_anonymous":false}',false)`);
 const write=async(action,rev,p,op)=>(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[user,op??(seq++).toString(16).padStart(32,'0'),id,'assistant',action,rev,JSON.stringify(p)])).rows[0];
 for(const invalid of [{...p,archived:'yes'},{...p,extra:true},{...p,turns:[{...p.turns[0],history:[{role:'system',content:'do something'}]}]},{...p,turns:[{...p.turns[0],context:[{kind:'finance',id:'c'.repeat(32),title:'Private',text:'No'}]}]},{...p,turns:[{...p.turns[0],inputTokens:-1}]},{...p,turns:[p.turns[0],p.turns[0]]},{...p,actions:[{turnId:turn,kind:'delete',targetId:'d'.repeat(32),title:'No',body:'',at:'2026-12-06T10:00:00Z'}]}])assert.equal((await write('create',0,invalid)).outcome,'invalid');
 assert.equal((await write('create',0,p,'9'.repeat(32))).outcome,'applied');assert.equal((await write('create',0,p,'9'.repeat(32))).outcome,'replay');assert.equal((await write('create',0,{...p,title:'Changed'},'9'.repeat(32))).outcome,'operation_conflict');
 p.actions=[{turnId:turn,kind:'task',targetId:'d'.repeat(32),title:'Reviewed task',body:'Details',at:'2026-12-06T10:00:00Z'}];assert.equal((await write('update',1,p)).outcome,'applied');assert.equal((await write('update',1,{...p,title:'Stale'})).outcome,'conflict');assert.equal((await write('delete',2,{})).outcome,'invalid');assert.equal((await write('update',2,{...p,archived:true})).outcome,'applied');
 await db.exec('SET SESSION AUTHORIZATION metis_reader');const feed=(await db.query("SELECT snapshot FROM metis.changes WHERE entity='assistant' ORDER BY position DESC LIMIT 1")).rows[0].snapshot;assert.equal(feed.archived,true);assert.equal(feed.actions[0].title,'Reviewed task');assert.equal((await db.query('SELECT id FROM metis.tasks')).rows.length,0);
 await db.exec(`SELECT set_config('request.jwt.claims','{"sub":"${other}","role":"authenticated","is_anonymous":false}',false)`);assert.equal((await db.query('SELECT id FROM metis.domain_records WHERE id=$1',[id])).rows.length,0);assert.equal((await db.query("SELECT position FROM metis.changes WHERE entity='assistant'")).rows.length,0);
 await db.exec('SET SESSION AUTHORIZATION metis_writer');assert.equal((await write('update',3,p)).outcome,'invalid');
 console.log('PASS assistant SQL: migrations 1-18 + 22, strict payload/role/action guards, replay, CAS, archive, feed, account isolation; imported actions never execute');
}catch(e){console.error(e.message);if(e.where)console.error(e.where);process.exitCode=1;}finally{await db.close()}
