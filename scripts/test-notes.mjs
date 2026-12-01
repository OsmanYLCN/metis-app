// Isolated SQL checks; never reads credentials or connects to the user's project.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=await PGlite.create();const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
let seq=1;
try{
 await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN BYPASSRLS;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT (auth.jwt()->>'sub')::uuid$$;INSERT INTO auth.users VALUES('${user}'),('${other}');`);
 const dir=new URL('../services/api/Database/Migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>/^00(0[1-9]|1[012345])_.*\.sql$/.test(f)).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));


 const id='a'.repeat(32);
 await db.exec(`SET SESSION AUTHORIZATION metis_writer;SELECT set_config('request.jwt.claims','{"sub":"${user}","role":"authenticated","is_anonymous":false}',false)`);
 const write=async(action,rev,p,op)=>(await db.query('SELECT * FROM metis.apply_workspace_write($1,$2,$3,$4,$5,$6,$7)',[user,op??(seq++).toString(16).padStart(32,'0'),id,'note',action,rev,JSON.stringify(p)])).rows[0];
 const old={title:'Existing note',body:'Original',state:'active',pinned:false};
 assert.equal((await write('create',0,old)).outcome,'applied');
 const p={...old,body:'Updated',library:{collection:'Research',tags:['source'],lifecycle:'active'}};
 assert.equal((await write('update',1,p,'9'.repeat(32))).outcome,'applied');
 assert.equal((await write('update',1,p,'9'.repeat(32))).outcome,'replay');
 assert.equal((await write('update',1,{...p,body:'Stale'})).outcome,'conflict');
 for(const lib of [{...p.library,tags:['Tag','tag']},{...p.library,lifecycle:'bad'},{...p.library,collection:' padded '},{...p.library,tags:Array(21).fill('x')},{...p.library,extra:true}])assert.equal((await write('update',2,{...p,library:lib})).outcome,'invalid');
 assert.equal((await write('update',2,{...p,library:{...p.library,lifecycle:'trashed'}})).outcome,'applied');
 // An older client must not erase collection/tags/trash by omitting metadata.
 assert.equal((await write('update',3,{...old,body:'Legacy edit'})).outcome,'applied');
 await db.exec('SET SESSION AUTHORIZATION metis_reader');
 const stored=(await db.query('SELECT library FROM metis.workspace_entries WHERE id=$1',[id])).rows[0].library;assert.equal(stored.collection,'Research');assert.equal(stored.lifecycle,'trashed');assert.deepEqual(stored.tags,['source']);
 const feed=(await db.query("SELECT snapshot FROM metis.changes WHERE entity='note' ORDER BY position DESC LIMIT 1")).rows[0].snapshot;assert.deepEqual(feed.library,stored);
 await db.exec(`SELECT set_config('request.jwt.claims','{"sub":"${other}","role":"authenticated","is_anonymous":false}',false)`);
 assert.equal((await db.query('SELECT id FROM metis.workspace_entries WHERE id=$1',[id])).rows.length,0);
 console.log('PASS notes SQL: migrations 1-15, legacy compatibility, metadata validation, idempotency, conflicts, trash preservation, change feed and account isolation');
}catch(e){console.error(e.message);if(e.where)console.error(e.where);process.exitCode=1;}finally{await db.close()}
