// Isolated SQL checks; never reads credentials or connects to the user's project.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=await PGlite.create();const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
let seq=1;
try{
 await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN BYPASSRLS;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT (auth.jwt()->>'sub')::uuid$$;INSERT INTO auth.users VALUES('${user}'),('${other}');`);
 const dir=new URL('../services/api/Database/Migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>/^00(0[1-9]|1[01234])_.*\.sql$/.test(f)).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));


 const a='a'.repeat(32),b='b'.repeat(32),id='c'.repeat(32);
 const account={title:'Card',kind:'credit',currency:'TRY',openingCents:0,openingDate:'2028-01-01',archived:false,card:{limitCents:50000,closingDay:31,dueDays:10}};
 await db.exec(`SET SESSION AUTHORIZATION metis_writer; SELECT set_config('request.jwt.claims','{"sub":"${user}","role":"authenticated","is_anonymous":false}',false)`);
 const write=async(id,kind,action,revision,p,op)=>(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[user,op??(seq++).toString(16).padStart(32,'0'),id,kind,action,revision,JSON.stringify(p)])).rows[0];
 assert.equal((await write(a,'account','create',0,account)).outcome,'applied');
 assert.equal((await write(b,'account','create',0,{...account,kind:'bank',card:null})).outcome,'applied');
 const p={title:'Purchase',accountId:a,category:'Home',amountCents:10000,entryDate:'2028-01-15',firstDate:'2028-01-31',count:3,currency:'TRY',memo:'',voided:false,reason:''};
 for(const invalid of [{...p,accountId:b},{...p,count:0},{...p,amountCents:2},{...p,firstDate:'2028-01-14'},{...p,firstDate:'2028-02-30'},{...p,firstDate:'9999-12-31'}])assert.equal((await write(id,'installment','create',0,invalid)).outcome,'invalid');
 assert.equal((await write(id,'installment','create',0,p,'9'.repeat(32))).outcome,'applied');
 assert.equal((await write(id,'installment','create',0,p,'9'.repeat(32))).outcome,'replay');
 assert.equal((await write(id,'installment','update',1,{...p,amountCents:9000})).outcome,'invalid');
 assert.equal((await write(id,'installment','update',1,{...p,amountCents:9000,reason:'Correction'})).outcome,'applied');
 assert.equal((await write(id,'installment','update',1,{...p,reason:'Stale'})).outcome,'conflict');
 assert.equal((await write(id,'installment','delete',2,{})).outcome,'invalid');
 assert.equal((await write(id,'installment','update',2,{...p,voided:true,reason:'Cancelled'})).outcome,'applied');
 assert.equal((await write(a,'account','update',1,{...account,card:{...account.card,closingDay:15}})).outcome,'invalid');
 assert.equal((await write(a,'account','update',1,{...account,card:{...account.card,limitCents:60000}})).outcome,'applied');
 assert.equal((await write(a,'account','update',2,{...account,archived:true})).outcome,'applied');
 assert.equal((await write('e'.repeat(32),'installment','create',0,p)).outcome,'invalid');
 await db.exec('SET SESSION AUTHORIZATION metis_reader');
 const feed=(await db.query("SELECT snapshot FROM metis.changes WHERE entity='installment' ORDER BY position DESC LIMIT 1")).rows[0].snapshot;assert.equal(feed.voided,true);assert.equal(feed.amountCents,10000);
 await db.exec(`SET SESSION AUTHORIZATION metis_writer; SELECT set_config('request.jwt.claims','{"sub":"${other}","role":"authenticated","is_anonymous":false}',false)`);
 const cross=(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[other,'8'.repeat(32),'7'.repeat(32),'installment','create',0,JSON.stringify(p)])).rows[0];assert.equal(cross.outcome,'invalid');
 console.log('PASS cards SQL: migrations 1-14, owned credit references, dates, cents, immutable cycles, receipts, conflicts, reasoned cancellation, archive and feed');
}catch(e){console.error(e.message);if(e.where)console.error(e.where);process.exitCode=1;}finally{await db.close()}
