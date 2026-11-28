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
 for(const f of (await readdir(dir)).filter(f=>/^00(0[1-9]|10)_.*\.sql$/.test(f)).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query('INSERT INTO metis.tasks(user_id,id,title) VALUES($1,$2,$3),($1,$4,$5)',[user,task,'First',task2,'Second']);
 await db.exec(`SET SESSION AUTHORIZATION metis_writer; SELECT set_config('request.jwt.claims','{"sub":"${user}","role":"authenticated","is_anonymous":false}',false)`);
 const write=async(fn,id,kind,action,revision,payload,op)=> (await db.query(`SELECT * FROM metis.${fn}($1,$2,$3,$4,$5,$6,$7)`,[user,op??(seq++).toString(16).padStart(32,'0'),id,kind,action,revision,JSON.stringify(payload)])).rows[0];
 const plan=(work)=>({projectId:null,dueDate:null,priority:0,...(work?{work}:{})});
 const meta={...empty(),stage:'doing',labels:['Release'],dependencies:[task2],fields:[{id:'d'.repeat(32),label:'Size',kind:'number',value:'2'}]};
 const receipt=await write('apply_task_plan',task,'taskPlan','update',1,plan(meta),'f'.repeat(32));assert.equal(receipt.outcome,'applied');
 assert.equal((await write('apply_task_plan',task,'taskPlan','update',1,plan(meta),'f'.repeat(32))).outcome,'replay');
 assert.equal((await write('apply_task_plan',task,'taskPlan','update',1,plan({...meta,stage:'blocked'}),'f'.repeat(32))).outcome,'operation_conflict');
 assert.equal((await write('apply_task_plan',task2,'taskPlan','update',1,plan({...empty(),dependencies:[task]}))).outcome,'invalid');
 assert.equal((await write('apply_task_plan',task2,'taskPlan','update',1,plan({...empty(),parentId:task}))).outcome,'applied');
 assert.equal((await write('apply_task_plan',task,'taskPlan','update',2,plan({...meta,parentId:task2}))).outcome,'invalid');
 assert.equal((await write('apply_task_plan',task,'taskPlan','update',2,plan({...meta,links:[{kind:'note',id:'e'.repeat(32)}]}))).outcome,'invalid');
 assert.equal((await write('apply_task_plan',task,'taskPlan','update',2,plan({...meta,stage:null}))).outcome,'invalid');
 assert.equal((await write('apply_task_plan',task,'taskPlan','update',2,plan())).outcome,'applied');
 const projectMeta={...empty(),milestones:[{id:'d'.repeat(32),title:'Release',dueDate:'2026-12-10',completed:false}],links:[{kind:'task',id:task}]};
 const projectPayload={title:'Project',body:'',state:'active',pinned:false,work:projectMeta};
 assert.equal((await write('apply_workspace_write',project,'project','create',0,projectPayload)).outcome,'applied');
 const legacy={title:'Renamed project',body:'',state:'active',pinned:false};assert.equal((await write('apply_workspace_write',project,'project','update',1,legacy)).outcome,'applied');
 assert.equal((await write('apply_workspace_write',project,'project','update',2,{...legacy,work:{...projectMeta,lifecycle:'trashed'}})).outcome,'applied');
 assert.equal((await write('apply_workspace_write',project,'project','update',3,projectPayload)).outcome,'applied');
 await db.exec('SET SESSION AUTHORIZATION metis_reader');
 const row=(await db.query('SELECT work FROM metis.tasks WHERE id=$1',[task])).rows[0];assert.deepEqual(row.work,meta);
 const pr=(await db.query('SELECT work FROM metis.workspace_entries WHERE id=$1',[project])).rows[0];assert.deepEqual(pr.work,projectMeta);
 const feed=(await db.query("SELECT snapshot FROM metis.changes WHERE entity='project' ORDER BY position DESC LIMIT 1")).rows[0];assert.deepEqual(feed.snapshot.work,projectMeta);
 await db.exec(`SET SESSION AUTHORIZATION metis_writer; SELECT set_config('request.jwt.claims','{"sub":"${other}","role":"authenticated","is_anonymous":false}',false)`);
 assert.equal((await write('apply_task_plan',task,'taskPlan','update',3,plan(meta))).outcome,'invalid');
 console.log('PASS work SQL: migrations, immutable receipts, old-client preservation, dependency/parent cycles, owner boundaries, soft trash/restore and feed metadata');
}catch(e){console.error(e.message);if(e.where)console.error(e.where);process.exitCode=1;}finally{await db.close()}
