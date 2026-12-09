// Owner 2026-12-09 (live website chat): the shared intake on a LIVE deployment profile. Real PostgreSQL (PGlite),
// fictional data, no network. The legacy TEST path stays covered by intake-pglite / intake-enable-chat-pglite.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createIntakeRequest} from '../shared-core/server-intake.mjs';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const inline=async path=>{let s=await read(path);const dir=path.replace(/[^/]+$/,'');
 for(const m of [...s.matchAll(/^\\ir (\S+)$/gm)]){const inc=await read(dir+m[1]);s=s.replace(m[0],()=>inc);}return s;};
const LREF='livexprojectxrefxabc',liss='https://'+LREF+'.supabase.co/auth/v1',LT='sarberki-live',KEY='e5'.repeat(32);
const ids={writer:'11111111-1111-4111-8111-111111111111',intake:'33333333-3333-4333-8333-333333333333',oldIntake:'44444444-4444-4444-8444-444444444444'};
const sessions={writer:'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',intake:'aaaaaaaa-aaaa-4aaa-8aaa-000000000003',oldIntake:'aaaaaaaa-aaaa-4aaa-8aaa-000000000004'};
const facts={arrival:'2027-06-10',departure:'2027-06-13',adults:2,children:0,cabin:'deluxe',phone:'+36 30 000 0000',name:'Kitalált Vendég',language:'hu'};

test('LIVE profile: the website chat request lands in sarberki-live through the live intake account only',async()=>{
 const db=new PGlite();
 const claims=(role,extra={})=>({sub:ids[role],role:'authenticated',iss:liss,session_id:sessions[role],exp:Math.floor(Date.now()/1000)+3600,...extra});
 const transportFor=(role,extra)=>async(path,{body}={})=>{
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(claims(role,extra))]);
  try{const v=['p_tenant','p_case','p_data','p_proof'].map(k=>typeof body[k]==='object'?JSON.stringify(body[k]):body[k]);
   return (await db.query('select sc_intake_create($1,$2,$3,$4) r',v)).rows[0].r;}
  catch(error){throw Object.assign(Error(error.code==='42501'?'FORBIDDEN':'DB'),{code:error.code==='42501'?'FORBIDDEN':'DB',detail:error.message});}
  finally{await db.exec('reset role');}
 };
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text);create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);create function auth.uid() returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;grant select on auth.sessions to authenticated;`);
  await db.exec(await read('supabase/migrations/202610090001_case_store.sql'));
  await db.exec("begin;select set_config('sarberki.deployment_environment','live',true);select set_config('sarberki.deployment_project_ref','"+LREF+"',true);"+await read('deployment/deployment-profile/install.sql')+'commit;');
  await db.query("insert into sc_tenants(tenant_id,name) values($1,'Sárberki éles (kitalált próba)')",[LT]);
  await db.query("select set_config('sarberki.approval_install_project_ref',$1,false),set_config('sarberki.approval_backup_sha256',$2,false),set_config('sarberki.receipt_install_project_ref',$1,false),set_config('sarberki.receipt_backup_sha256',$2,false),set_config('sarberki.tm_install_project_ref',$1,false),set_config('sarberki.tm_backup_sha256',$2,false)",[LREF,'b'.repeat(64)]);
  for(const f of ['deployment/cloud-approval/install.sql','deployment/cloud-approval/separate-approver-permission.sql'])await db.exec(await read(f));
  await db.query('insert into sc_isolated_approval_key(key_hex) values($1)',[KEY]);
  for(const f of ['deployment/test-mailbox/install.sql','deployment/test-mailbox/booking-status.sql','deployment/test-mailbox/booking-unit.sql','deployment/test-mailbox/booking-cancel.sql','deployment/test-mailbox/booking-multiunit.sql'])await db.exec(await read(f));
  await db.exec('update sc_test_mailbox_config set enabled=true');
  const sql=await inline('deployment/intake/enable-chat.sql'),verify=await inline('deployment/intake/enable-chat.verify.sql');
  // Only the TEST intake account exists: refused on LIVE (it needs its own live account).
  await db.query("insert into auth.users(id,email) values($1,'intake-test@sarberki.invalid')",[ids.oldIntake]);
  await assert.rejects(db.exec(sql),/intake account intake-live@sarberki.invalid missing/);await db.exec('rollback').catch(()=>{});
  await db.query("insert into auth.users(id,email) values($1,'intake-live@sarberki.invalid'),($2,'operator@example.test')",[ids.intake,ids.writer]);
  await db.exec(sql);
  const v=(await db.exec(verify)).at(-1).rows[0];assert.equal(v.result,'VERIFY PASS');assert.equal(Number(v.intake_actors),1);
  assert.deepEqual((await db.query('select tenant_id from sc_intake_actors')).rows,[{tenant_id:LT}]);
  for(const [role,id] of Object.entries(ids))await db.query('insert into auth.sessions values($1,$2,null)',[sessions[role],id]);
  await db.query('insert into sc_memberships values($1,$2,true,true,false)',[LT,ids.writer]);

  const base={channel:'chat',externalId:'chat_0123456789abcdef_0123456789abcdef',facts,summary:'Kitalált élő chatpróba: Deluxe, 2 felnőtt.',attestationKey:KEY,tenantId:LT};
  await assert.rejects(createIntakeRequest({...base,transport:transportFor('writer')}),/FORBIDDEN/,'an operator is not the intake account');
  await assert.rejects(createIntakeRequest({...base,transport:transportFor('oldIntake')}),/FORBIDDEN/,'the TEST intake account is not registered on LIVE');
  await assert.rejects(createIntakeRequest({...base,transport:transportFor('intake',{iss:'https://mojnqizbcaczstguikpv.supabase.co/auth/v1'})}),/FORBIDDEN/,'TEST-project token refused');
  await assert.rejects(createIntakeRequest({...base,tenantId:'sarberki-test',transport:transportFor('intake')}),/FORBIDDEN/,'TEST tenant refused on LIVE');
  const {caseId,revision}=await createIntakeRequest({...base,transport:transportFor('intake')});
  assert.match(caseId,/^tm-[a-f0-9]{24}$/);assert.equal(revision,1);
  const row=(await db.query('select tenant_id,data from sc_cases where case_id=$1',[caseId])).rows[0];
  assert.equal(row.tenant_id,LT);assert.equal(row.data.state.approval,'pending');assert.equal(row.data.sourceReceipt.provider,'chat');
  await assert.rejects(createIntakeRequest({...base,transport:transportFor('intake')}),/STORAGE_FAILURE|DB|FORBIDDEN/,'same request twice: no second case');
  assert.equal(Number((await db.query('select count(*) n from sc_cases')).rows[0].n),1);
 }finally{await db.close();}
});
