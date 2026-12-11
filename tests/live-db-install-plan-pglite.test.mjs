// Owner 2026-12-10: the LIVE database install workflow runs ONE fixed plan (scripts/live-db-install-plan.mjs). This
// test runs that exact plan on real PostgreSQL (PGlite) with a fictional live project, and checks the fail-closed gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {liveInstallPlan,renderPsql} from '../scripts/live-db-install-plan.mjs';
import {checkGate,normalizeDbUrl,normalizeKey} from '../scripts/live-db-install-gate.mjs';
import {createIntakeRequest} from '../shared-core/server-intake.mjs';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const inline=async path=>{let s=await read(path);const dir=path.replace(/[^/]+$/,'');
 for(const m of [...s.matchAll(/^\\ir (\S+)$/gm)]){const inc=await read(dir+m[1]);s=s.replace(m[0],()=>inc);}return s;};
const LREF='livexprojectxrefxabc',KEY='c7'.repeat(32),PROOF='d'.repeat(64);
const AUTH=`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text);create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);create function auth.uid() returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;grant select on auth.sessions to authenticated;`;
async function run(db,steps){let last;for(const s of steps)last=await db.exec(s.file?await inline(s.file):s.sql);return last;}

test('plan: fixed, live-only, rejects the TEST project, bad keys and unknown plans; the psql text stops on the first error',()=>{
 const ok={plan:'chat-store',projectRef:LREF,attestationKey:KEY,emptyProof:PROOF};
 assert.throws(()=>liveInstallPlan({...ok,plan:'anything'}),/PLAN_NOT_ALLOWED/);
 assert.throws(()=>liveInstallPlan({...ok,projectRef:'mojnqizbcaczstguikpv'}),/LIVE_PROJECT_REF_REQUIRED/);
 assert.throws(()=>liveInstallPlan({...ok,projectRef:"x'; drop table x;--"}),/LIVE_PROJECT_REF_REQUIRED/);
 assert.throws(()=>liveInstallPlan({...ok,attestationKey:'short'}),/ATTESTATION_KEY_REQUIRED/);
 const psql=renderPsql(liveInstallPlan(ok));
 assert.match(psql,/^\\set ON_ERROR_STOP 1\n/);assert.match(psql,/\\i deployment\/intake\/enable-chat\.verify\.sql/);
 assert.doesNotMatch(psql,/mojnqizbcaczstguikpv/);
});

test('gate: marker, live ref, URL, key and a protected environment – otherwise blocked',()=>{
 const env={protection_rules:[{type:'required_reviewers',reviewers:[{type:'User'}]}]};
 const url='postgresql://postgres.'+LREF+':pw@aws-0-eu-central-1.pooler.supabase.com:5432/postgres';
 const ok={message:'x\n[live-db-install chat-store]',ref:LREF,url,key:KEY,environment:env};
 assert.deepEqual(checkGate(ok),{plan:'chat-store'});
 assert.equal(checkGate({...ok,message:'no marker'}).code,'MARKER_REQUIRED');
 assert.equal(checkGate({...ok,message:'[live-db-install chat-store] [live-db-install chat-store]'}).code,'MARKER_REQUIRED');
 assert.equal(checkGate({...ok,message:'[live-db-install drop-all]'}).code,'MARKER_REQUIRED');
 assert.equal(checkGate({...ok,ref:'mojnqizbcaczstguikpv'}).code,'LIVE_PROJECT_REF_REQUIRED');
 assert.equal(checkGate({...ok,url:url.replace(LREF,'mojnqizbcaczstguikpv')}).code,'LIVE_PROJECT_ONLY','never the TEST database');
 assert.equal(checkGate({...ok,url:'postgresql://postgres.otherxprojectxrefxa:pw@db.example/postgres'}).code,'LIVE_PROJECT_ONLY');
 assert.deepEqual(checkGate({...ok,url:url.replace(':pw@',':aBcdefghijklmnopqrstuvwxyZ9@')}),{plan:'chat-store'},'a password with a long letter run is not a project ref');
 // forgiving formats (owner 2026-12-11)
 assert.equal(checkGate({...ok,url:url.replace(':pw@',':[pw]@')}).plan,'chat-store','Supabase template brackets are removed');
 assert.equal(normalizeDbUrl(url.replace(':pw@',':[pw]@'),LREF),url);
 assert.equal(checkGate({...ok,url:url+' \n'}).plan,'chat-store','spaces and newline are trimmed');
 assert.equal(checkGate({...ok,url:'DATABASE_URL="'+url+'"'}).plan,'chat-store','a NAME= prefix and quotes are removed');
 const pw=['Xy','9#','@/'].join('');
 assert.equal(normalizeDbUrl(pw,LREF),'postgresql://postgres.'+LREF+':'+encodeURIComponent(pw)+'@aws-0-eu-west-1.pooler.supabase.com:5432/postgres','the password alone is enough');
 assert.equal(checkGate({...ok,url:pw}).plan,'chat-store');
 assert.equal(normalizeKey(' C7C7-'+'c7'.repeat(30)+'\n'),'c7'.repeat(32));
 assert.equal(checkGate({...ok,key:KEY.toUpperCase().replace(/(.{8})/g,'$1 ')}).plan,'chat-store','key with capitals and spaces');
 assert.equal(checkGate({...ok,url:''}).detail,'URL_EMPTY');
 assert.equal(checkGate({...ok,url:'postgresql://postgres:pw@aws-0-eu-west-1.pooler.supabase.com:5432/postgres'}).detail,'REF_MISSING');
 assert.equal(checkGate({...ok,url:'postgresql://postgres:'+LREF+'@aws-0-eu-west-1.pooler.supabase.com:5432/postgres'}).detail,'REF_MISSING','the ref in the password does not count');
 assert.equal(checkGate({...ok,url:url.replace(':pw@',':p/w@')}).detail,'PASSWORD_SPECIAL_CHAR');
 assert.equal(checkGate({...ok,url:url.replace(':pw@','@')}).detail,'NO_PASSWORD');
 assert.equal(checkGate({...ok,url:url.replace(':pw@',':p%zw@')}).detail,'PASSWORD_PERCENT');
 assert.equal(checkGate({...ok,url:url.replace('postgresql:','postgres:').replace(':pw@',':'+['Ab','c1','23'].join('')+'@').replace(':5432/',':6543/')}).plan,'chat-store');
 assert.equal(checkGate({...ok,url:'postgresql://postgres:pw@db.'+LREF+'.supabase.co:5432/postgres'}).plan,'chat-store','direct connection');
 assert.equal(checkGate({...ok,url:url.replace(':pw@',':x'+'mojnqizbcaczstguikpv'+'@')}).detail,'TEST_PROJECT');
 assert.equal(checkGate({...ok,key:''}).code,'ATTESTATION_KEY_REQUIRED');
 assert.equal(checkGate({...ok,environment:null}).code,'OWNER_APPROVAL_REQUIRED','an unprotected or unknown environment');
 assert.equal(checkGate({...ok,environment:{protection_rules:[{type:'wait_timer'}]}}).code,'OWNER_APPROVAL_REQUIRED');
});

test('the exact plan installs on an empty live project, the chat request works, a second run is refused',async()=>{
 const db=new PGlite();
 const steps=liveInstallPlan({plan:'chat-store',projectRef:LREF,attestationKey:KEY,emptyProof:PROOF});
 try{
  await db.exec(AUTH);
  // The live intake account must exist first (Supabase Auth); without it the plan stops before registering anything.
  await assert.rejects(run(db,steps),/intake account intake-live@sarberki.invalid missing/);
 }finally{await db.close();}
 const fresh=new PGlite();
 try{
  await fresh.exec(AUTH);
  const intake='33333333-3333-4333-8333-333333333333',session='aaaaaaaa-aaaa-4aaa-8aaa-000000000003';
  await fresh.query("insert into auth.users(id,email) values($1,'intake-live@sarberki.invalid')",[intake]);
  await fresh.query('insert into auth.sessions values($1,$2,null)',[session,intake]);
  const last=await run(fresh,steps);
  assert.equal(last.at(-1).rows[0].result,'VERIFY PASS');
  assert.deepEqual((await fresh.query('select environment,tenant_id,project_ref from sc_deployment_profile')).rows,[{environment:'live',tenant_id:'sarberki-live',project_ref:LREF}]);
  assert.deepEqual((await fresh.query('select tenant_id,test_only from sc_tenants')).rows,[{tenant_id:'sarberki-live',test_only:false}]);
  const transport=async(path,{body})=>{
   await fresh.exec('set role authenticated');
   await fresh.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:intake,role:'authenticated',iss:'https://'+LREF+'.supabase.co/auth/v1',session_id:session,exp:Math.floor(Date.now()/1000)+600})]);
   try{const v=['p_tenant','p_case','p_data','p_proof'].map(k=>typeof body[k]==='object'?JSON.stringify(body[k]):body[k]);return (await fresh.query('select sc_intake_create($1,$2,$3,$4) r',v)).rows[0].r;}
   finally{await fresh.exec('reset role');}
  };
  const r=await createIntakeRequest({channel:'chat',externalId:'chat_0123456789abcdef_0123456789abcdef',tenantId:'sarberki-live',attestationKey:KEY,transport,
   facts:{arrival:'2027-06-10',departure:'2027-06-13',adults:2,children:0,cabin:'deluxe',phone:'+36 30 000 0000',name:'Kitalált Vendég',language:'hu'},summary:'Kitalált telepítési próba.'});
  assert.match(r.caseId,/^tm-[a-f0-9]{24}$/);
  await assert.rejects(run(fresh,steps),/LIVE_PROJECT_NOT_EMPTY/,'never re-run on a non-empty project');
 }finally{await fresh.close();}
});
