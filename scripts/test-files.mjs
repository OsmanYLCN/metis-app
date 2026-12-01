// Isolated SQL checks; never reads credentials or connects to the user's project.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=await PGlite.create();const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
let seq=1;
try{
 await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN BYPASSRLS;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT (auth.jwt()->>'sub')::uuid$$;INSERT INTO auth.users VALUES('${user}'),('${other}');`);
 const dir=new URL('../services/api/Database/Migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>/^00(0[1-9]|1[0123456])_.*\.sql$/.test(f)).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));


 const folder='a'.repeat(32),child='b'.repeat(32),file='c'.repeat(32),note='d'.repeat(32);
 await db.exec(`SET SESSION AUTHORIZATION metis_writer;SELECT set_config('request.jwt.claims','{"sub":"${user}","role":"authenticated","is_anonymous":false}',false)`);
 const write=async(id,kind,action,rev,p,op)=>(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[user,op??(seq++).toString(16).padStart(32,'0'),id,kind,action,rev,JSON.stringify(p)])).rows[0];
 const f={title:'Research',parentId:null,lifecycle:'active'};
 assert.equal((await write(folder,'folder','create',0,f)).outcome,'applied');
 assert.equal((await write(child,'folder','create',0,{...f,title:'Sources',parentId:folder})).outcome,'applied');
 assert.equal((await write(folder,'folder','update',1,{...f,parentId:child})).outcome,'invalid');
 await db.query('SELECT * FROM metis.apply_workspace_write($1,$2,$3,$4,$5,$6,$7)',[user,'f'.repeat(32),note,'note','create',0,JSON.stringify({title:'Note',body:'',state:'active',pinned:false})]);
 const hash='2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824';
 const p={title:'hello.txt',folderId:child,noteId:note,bytes:5,sha256:hash,chunks:[hash],lifecycle:'active'};
 for(const invalid of [{...p,bytes:20971521},{...p,chunks:[]},{...p,title:'../escape'},{...p,noteId:'9'.repeat(32)},{...p,folderId:file}])assert.equal((await write(file,'file','create',0,invalid)).outcome,'invalid');
 assert.equal((await write(file,'file','create',0,p,'9'.repeat(32))).outcome,'applied');assert.equal((await write(file,'file','create',0,p,'9'.repeat(32))).outcome,'replay');
 assert.equal((await write(file,'file','update',1,{...p,sha256:'0'.repeat(64)})).outcome,'invalid');
 assert.equal((await write(file,'file','update',1,{...p,title:'renamed.txt'})).outcome,'applied');
 assert.equal((await write(file,'file','update',1,{...p,title:'stale.txt'})).outcome,'conflict');
 assert.equal((await write(file,'file','delete',2,{})).outcome,'invalid');
 assert.equal((await write(file,'file','update',2,{...p,lifecycle:'trashed'})).outcome,'applied');
 assert.equal((await write(file,'file','update',3,p)).outcome,'applied');
 await db.exec('SET SESSION AUTHORIZATION metis_reader');const feed=(await db.query("SELECT snapshot FROM metis.changes WHERE entity='file' ORDER BY position DESC LIMIT 1")).rows[0].snapshot;assert.equal(feed.sha256,hash);assert.equal(feed.noteId,note);
 await db.exec(`SELECT set_config('request.jwt.claims','{"sub":"${other}","role":"authenticated","is_anonymous":false}',false)`);assert.equal((await db.query('SELECT id FROM metis.domain_records WHERE id=$1',[file])).rows.length,0);
 await db.exec('SET SESSION AUTHORIZATION metis_writer');const cross=(await db.query('SELECT * FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)',[other,'e'.repeat(32),'8'.repeat(32),'file','create',0,JSON.stringify(p)])).rows[0];assert.equal(cross.outcome,'invalid');
 console.log('PASS files SQL: migrations 1-16, folders/cycles, ownership, note links, immutable manifest, content limits, receipts, conflicts, trash/restore and feed');
}catch(e){console.error(e.message);if(e.where)console.error(e.where);process.exitCode=1;}finally{await db.close()}
