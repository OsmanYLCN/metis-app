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
 for(const f of (await readdir(dir)).filter(f=>/^00(0[1-9]|1[0123])_.*\.sql$/.test(f)).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));


 const a='a'.repeat(32),b='b'.repeat(32),entry='c'.repeat(32),transfer='d'.repeat(32);
 const account={title:'Bank',kind:'bank',currency:'TRY',openingCents:10000,openingDate:'2026-01-01',archived:false};
 await db.exec(`SET SESSION AUTHORIZATION metis_writer; SELECT set_config('request.jwt.claims','{"sub":"${user}","role":"authenticated","is_anonymous":false}',false)`);
 const write=async(id,kind,action,revision,p,op)=>(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[user,op??(seq++).toString(16).padStart(32,'0'),id,kind,action,revision,JSON.stringify(p)])).rows[0];
 assert.equal((await write(a,'account','create',0,account)).outcome,'applied');
 assert.equal((await write(b,'account','create',0,{...account,title:'Cash',kind:'cash',openingCents:0})).outcome,'applied');
 const old={title:'Legacy expense',direction:'expense',category:'Food',amountCents:500,entryDate:'2026-01-02',currency:'TRY'};
 assert.equal((await write(entry,'finance','create',0,old)).outcome,'applied');
 const assigned={...old,book:{accountId:a,memo:'',voided:false,reason:'Assigned bank'}};
 assert.equal((await write(entry,'finance','update',1,assigned)).outcome,'applied');
 const p={title:'Withdrawal',fromAccountId:a,toAccountId:b,amountCents:2000,entryDate:'2026-01-02',currency:'TRY',memo:'',voided:false,reason:''};
 assert.equal((await write(transfer,'transfer','create',0,p,'9'.repeat(32))).outcome,'applied');
 assert.equal((await write(transfer,'transfer','create',0,p,'9'.repeat(32))).outcome,'replay');
 assert.equal((await write(transfer,'transfer','update',1,{...p,amountCents:3000})).outcome,'invalid');
 assert.equal((await write(transfer,'transfer','update',1,{...p,toAccountId:a,reason:'bad'})).outcome,'invalid');
 assert.equal((await write(transfer,'transfer','update',1,{...p,voided:true,reason:'Duplicate'})).outcome,'applied');
 assert.equal((await write(transfer,'transfer','update',1,{...p,reason:'stale'})).outcome,'conflict');
 assert.equal((await write(a,'account','delete',1,{})).outcome,'invalid');
 assert.equal((await write(a,'account','update',1,{...account,archived:true})).outcome,'applied');
 assert.equal((await write('e'.repeat(32),'finance','create',0,assigned)).outcome,'invalid');
 // Old clients cannot erase account assignments or revive voided entries by omission.
 assert.equal((await write(entry,'finance','update',2,{...old,amountCents:600})).outcome,'applied');
 await db.exec('SET SESSION AUTHORIZATION metis_reader');
 const saved=(await db.query('SELECT payload FROM metis.domain_records WHERE id=$1',[entry])).rows[0].payload;
 assert.equal(saved.book.accountId,a);assert.equal(saved.amountCents,600);
 const feed=(await db.query("SELECT snapshot FROM metis.changes WHERE entity='transfer' ORDER BY position DESC LIMIT 1")).rows[0].snapshot;assert.equal(feed.voided,true);assert.equal(feed.amountCents,2000);
 await db.exec(`SET SESSION AUTHORIZATION metis_writer;SELECT set_config('request.jwt.claims','{"sub":"${other}","role":"authenticated","is_anonymous":false}',false)`);
 const cross=(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[other,'8'.repeat(32),'7'.repeat(32),'transfer','create',0,JSON.stringify(p)])).rows[0];assert.equal(cross.outcome,'invalid');
 console.log('PASS money SQL: migrations, legacy preservation, references, ownership, archive, revision conflicts, correction reason, transfer receipts and feed');
}catch(e){console.error(e.message);if(e.where)console.error(e.where);process.exitCode=1;}finally{await db.close()}
