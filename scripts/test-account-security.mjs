// Isolated database only. No project credentials or network calls.
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=await PGlite.create();
const user='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222';
const sid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', second='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', foreign='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const claims=(aal='aal1',recent=true)=>db.query("select set_config('test.jwt',$1,false)",[JSON.stringify({sub:user,session_id:sid,aal,amr:[{method:'password',timestamp:recent?Math.floor(Date.now()/1000):0}]})]);
const query=async(sql,...args)=>(await db.query(sql,args)).rows;
try{
 await db.exec(`create role anon;create role authenticated;create role metis_reader;
 create schema metis;create schema auth;
 create function auth.jwt() returns jsonb language sql as $$select current_setting('test.jwt')::jsonb$$;
 create function auth.uid() returns uuid language sql as $$select (auth.jwt()->>'sub')::uuid$$;
 create table auth.users(id uuid primary key);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users on delete cascade,aal text default 'aal1',user_agent text default 'Windows',created_at timestamptz default now(),updated_at timestamptz default now(),refreshed_at timestamptz,not_after timestamptz);
 create table auth.mfa_factors(user_id uuid references auth.users on delete cascade,status text);
 insert into auth.users values('${user}'),('${other}');
 insert into auth.sessions (id,user_id) values('${sid}','${user}'),('${second}','${user}'),('${foreign}','${other}');`);
 await db.exec(await readFile(new URL('../services/api/Database/Migrations/0024_account_security.sql',import.meta.url),'utf8'));
 await db.exec('set role anon');await assert.rejects(query('select * from public.metis_my_sessions()'));
 await db.exec('reset role;set role authenticated');await claims();
 const sessions=await query('select * from public.metis_my_sessions()');
 assert.equal(sessions.length,2);assert.equal(sessions[0].current_device,true);
 for(const key of [sid,foreign,second])assert.equal((await query('select public.metis_end_session($1) as ok',key))[0].ok,key===second);
 await db.exec(`reset role;insert into auth.mfa_factors values('${user}','verified');update auth.sessions set aal='aal2' where id='${sid}';set role authenticated`);
 await assert.rejects(query('select * from public.metis_my_sessions()'));
 const remove=()=>query("select public.metis_delete_account('HESABIMI SIL') as ok");
 await assert.rejects(remove());await claims('aal2',false);await assert.rejects(remove());
 await claims('aal2');await assert.rejects(query("select public.metis_delete_account('wrong')"));
 assert.equal((await remove())[0].ok,true);
 await assert.rejects(query('select * from public.metis_my_sessions()'));
 await db.exec('reset role');assert.deepEqual(await query('select id from auth.users'),[{id:other}]);
 console.log('PASS account and session isolation, MFA, fresh authentication, deletion and revocation');
}finally{await db.close()}
