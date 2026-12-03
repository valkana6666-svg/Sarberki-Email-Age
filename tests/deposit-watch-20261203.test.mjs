// Owner 2026-12-03 (PERM-20261203-PUSHOVER-DEPOSIT-ARRIVED): a deposit found in the Previo TEST skips the deadline
// alert and is told ONCE. Job logic with mocks + the SQL on real PostgreSQL (PGlite). Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {runDepositAlerts} from '../netlify/functions/deposit-alerts.mjs';
import {depositArrivedText} from '../shared-core/server-deposit-alerts.mjs';

const env={DEPOSIT_ALERTS:'test-only',INTAKE_NOTIFY:'pushover',SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic',
 INTAKE_ACCOUNT_EMAIL:'intake-test@sarberki.invalid',INTAKE_ACCOUNT_PASSWORD:'synthetic'};
const DL='2026-11-30T21:13:21.000Z',SOON=Date.parse('2026-11-28T07:07:00Z');
const A={caseId:'tm-aaaaaaaaaaaaaaaa',unit:'Deluxe',arrival:'2027-10-20',departure:'2027-10-22',deadlineUtc:DL,reference:'V2-118747509',deposit:50400,noticed:false};
const B={...A,caseId:'tm-bbbbbbbbbbbbbbbb',reference:'V2-118747510'};
function harness(rows,{noticeResult=true,links={}}={}){
 const calls=[],sent=[],linkCalls=[];
 const fetchImpl=async(url,o)=>{const u=String(url);calls.push([u,o?.body?JSON.parse(o.body):null]);
  if(u.includes('/auth/v1/token'))return new Response(JSON.stringify({access_token:'synthetic-token'}));
  if(u.endsWith('sc_deposit_watch'))return new Response(JSON.stringify(rows));
  if(u.endsWith('sc_deposit_notice'))return new Response(JSON.stringify(noticeResult));
  return new Response('{}',{status:500});};
 const caseLink=async(e,f,{resId,deposit})=>{linkCalls.push([resId,deposit]);return links[resId]??{state:'none_recorded',paid:0,reasons:['NO_DOCUMENT']};};
 return {calls,sent,linkCalls,run:(now=SOON)=>runDepositAlerts({env,fetchImpl,now:()=>now,caseLink,notify:async(e,f,text,opt)=>{sent.push([text,opt]);return true;}})};
}
const PAID={state:'deposit_paid',paid:50400,reasons:[],lastPaymentOn:'2026-11-27'};
test('arrived deposit: no deadline alert, one "megjött" Pushover, notice recorded first; the other booking still alerted',async()=>{
 const h=harness([A,B],{links:{118747509:PAID}});
 const r=await h.run();
 assert.deepEqual(r,{status:'ran',checked:2,alerts:1,sent:1,previoChecked:2,arrived:1,arrivedSent:1});
 assert.deepEqual(h.linkCalls,[[118747509,50400],[118747510,50400]]);
 assert.equal(h.sent.length,2);
 assert.match(h.sent[0][0],/^⏳ A foglaló 2 nap múlva lejár – Deluxe/);assert.equal(h.sent[0][1].caseId,B.caseId);
 assert.equal(h.sent[1][0],'💰 Megjött a foglaló – Deluxe, 2027.10.20. – 2027.10.22. Previo: 50 400 Ft, 2026.11.27. A napi kezelőben nyomd meg: „Foglaló beérkezett”.');
 assert.deepEqual(h.sent[1][1],{caseId:A.caseId,view:'finance'});
 const notice=h.calls.find(([u])=>u.endsWith('sc_deposit_notice'));assert.deepEqual(notice[1],{p_tenant:'sarberki-test',p_case:A.caseId});
});
test('told once: an already noticed case, or a notice that was not the first insert, sends nothing',async()=>{
 let h=harness([{...A,noticed:true}],{links:{118747509:PAID}});let r=await h.run(Date.parse('2026-12-01T12:07:00Z'));
 assert.equal(r.arrivedSent,0);assert.equal(h.sent.length,0);assert.ok(!h.calls.some(([u])=>u.endsWith('sc_deposit_notice')));
 h=harness([A],{noticeResult:false,links:{118747509:PAID}});r=await h.run(Date.parse('2026-12-01T12:07:00Z'));
 assert.equal(r.arrivedSent,0);assert.equal(h.sent.length,0);
});
test('any doubt is not "arrived": uncertain, partial, unreadable or no reference keep the normal alert',async()=>{
 for(const link of [{state:'uncertain',paid:50400,reasons:['REFUND']},{state:'partial',paid:20000,reasons:[]},{state:'unknown',paid:null,reasons:['PREVIO_UNREADABLE']},null]){
  const h=harness([A],{links:{118747509:link}});const r=await h.run();assert.equal(r.arrived,0);assert.equal(r.alerts,1);assert.match(h.sent[0][0],/lejár/);}
 const h=harness([{...A,reference:null}]);const r=await h.run();assert.equal(h.linkCalls.length,0);assert.equal(r.alerts,1);
 const t=harness([A],{links:{118747509:{state:'paid_in_full',paid:126000,reasons:[]}}});await t.run(Date.parse('2026-12-01T12:07:00Z'));
 assert.match(t.sent[0][0],/Previo: 126 000 Ft \(teljes összeg\)\. A napi kezelőben/);
 assert.equal(depositArrivedText(A,{state:'partial',paid:1}),null);
});

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('SQL on real PostgreSQL: intake guard, fields without guest data, told once, never changes the case, no table access',async()=>{
 const db=new PGlite();
 const actor='44444444-4444-4444-8444-444444444444';
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
   create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
   create table public.sc_tenants(tenant_id text primary key);create table public.sc_cases(tenant_id text,case_id text,data jsonb,primary key(tenant_id,case_id));
   create table public.sc_test_mailbox_cases(tenant_id text,case_id text,primary key(tenant_id,case_id));
   create function public.sc_intake_actor(p_tenant text) returns uuid language plpgsql stable security definer set search_path='' as $$
    begin if p_tenant is distinct from 'sarberki-test' or auth.uid() is distinct from '${actor}'::uuid then raise exception 'not intake' using errcode='42501'; end if; return auth.uid(); end $$;
   create function public.sc_tm_deposit_received(text,text,bigint,date) returns jsonb language sql as $$ select '{}'::jsonb $$;
   grant usage on schema public,auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  const booking=(status,ref,deadline)=>JSON.stringify({state:{values:{unit:'Deluxe',arrival:'2027-10-20',departure:'2027-10-22',email:'kitalalt@example.invalid'}},
   booking:{status,previo:{reference:ref},deposit:{amount:50400,deadlineUtc:deadline}},contact:{name:'Kitalált Vendég',phone:'+36300000000'}});
  const future=new Date(Date.now()+5*86400000).toISOString(),old=new Date(Date.now()-10*86400000).toISOString();
  for(const [id,data] of [['tm-aaaaaaaaaaaaaaaa',booking('finalized','V2-118747509',future)],['tm-bbbbbbbbbbbbbbbb',booking('deposit_received','V2-1',future)],
   ['tm-cccccccccccccccc',booking('finalized','V2-2',old)],['tm-dddddddddddddddd',booking('finalized','nem-hivatkozas',future)]]){
   await db.query('insert into sc_cases values($1,$2,$3)',['sarberki-test',id,data]);await db.query('insert into sc_test_mailbox_cases values($1,$2)',['sarberki-test',id]);}
  await db.query("select set_config('sarberki.tm_install_project_ref','mojnqizbcaczstguikpv',false),set_config('sarberki.tm_backup_sha256',$1,false)",['a'.repeat(64)]);
  await db.exec(await read('deployment/intake/deposit-watch.sql'));
  await db.exec(await read('deployment/intake/deposit-watch.verify.sql'));
  const as=async(sub,sql,params=[])=>{await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub})]);
   try{return (await db.query(sql,params)).rows;}finally{await db.exec('reset role');}};
  const before=(await db.query('select data from sc_cases order by case_id')).rows;
  const [{r:rows}]=await as(actor,"select sc_deposit_watch('sarberki-test') r");
  assert.deepEqual(rows.map(x=>x.caseId),['tm-aaaaaaaaaaaaaaaa','tm-dddddddddddddddd']);
  assert.deepEqual(rows[0],{caseId:'tm-aaaaaaaaaaaaaaaa',unit:'Deluxe',arrival:'2027-10-20',departure:'2027-10-22',deadlineUtc:rows[0].deadlineUtc,reference:'V2-118747509',deposit:50400,noticed:false});
  assert.equal(rows[1].reference,null);
  assert.doesNotMatch(JSON.stringify(rows),/Kitalált|example\.invalid|\+3630/);
  assert.equal((await as(actor,"select sc_deposit_notice('sarberki-test','tm-aaaaaaaaaaaaaaaa') r"))[0].r,true);
  assert.equal((await as(actor,"select sc_deposit_notice('sarberki-test','tm-aaaaaaaaaaaaaaaa') r"))[0].r,false);
  assert.equal((await as(actor,"select sc_deposit_watch('sarberki-test') r"))[0].r[0].noticed,true);
  await assert.rejects(as(actor,"select sc_deposit_notice('sarberki-test','tm-bbbbbbbbbbbbbbbb')"),/not an open test booking/);
  await assert.rejects(as(actor,"select sc_deposit_notice('sarberki-test','x')"),/not an open test booking/);
  await assert.rejects(as('55555555-5555-4555-8555-555555555555',"select sc_deposit_watch('sarberki-test')"),/not intake/);
  await assert.rejects(as(actor,"select * from sc_deposit_notices"),/permission denied/);
  await assert.rejects(as(actor,"insert into sc_deposit_notices values('sarberki-test','tm-aaaaaaaaaaaaaaaa','deposit_arrived')"),/permission denied/);
  assert.deepEqual((await db.query('select data from sc_cases order by case_id')).rows,before,'the case is never changed');
  await db.exec('set role anon');await assert.rejects(db.query("select sc_deposit_watch('sarberki-test')"),/permission denied/);await db.exec('reset role');
  await db.exec(await read('deployment/intake/deposit-watch-rollback.sql'));
  assert.equal((await db.query("select to_regclass('public.sc_deposit_notices') r")).rows[0].r,null);
  assert.equal((await db.query("select to_regprocedure('public.sc_deposit_watch(text)') r")).rows[0].r,null);
 }finally{await db.close();}
});
