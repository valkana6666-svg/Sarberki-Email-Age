// Owner 2026-12-07 („Igen, kezdd el” – live profile): on the live site only the V1 mailbox routes exist (read info@,
// AI draft, edit, approve; the reply is sent by hand). Everything else – sending, Previo write, chat, phone, synthetic
// and legacy routes – is refused before any network call. The TEST site is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCaseHandler,LIVE_ACTIONS} from '../netlify/functions/booking-cases.mjs';
import {MAILBOX_PROFILES} from '../shared-core/server-mailbox-profiles.mjs';

const ORIGIN='https://sarberki-live.example.app',SB='https://livexprojectxrefxabc.supabase.co';
const ENV={SARBERKI_DEPLOYMENT:'live',SARBERKI_LIVE_ORIGIN:ORIGIN,SARBERKI_LIVE_SUPABASE_URL:SB,URL:ORIGIN,CASE_STORE_ENABLED:'sarberki-live',
 CASE_LIVE_MAILBOX_ENABLED:'sarberki-live-mailbox',SUPABASE_URL:SB,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_SYNTHETIC',SARBERKI_OPERATOR_SESSION_KEY:'a'.repeat(64),
 // TEST switches that must have no effect on the live site even if copied there by mistake:
 CASE_TEST_MAILBOX_SEND_ENABLED:'sarberki-test-pair-only',CASE_TEST_MAILBOX_INGEST_ENABLED:'sarberki-test-fictional-only',PREVIO_READ_API_ENABLED:'sandbox-73521-only',PREVIO_HOTEL_ID:'73521'};
const PROFILES={...MAILBOX_PROFILES,'sarberki-live':{...MAILBOX_PROFILES['sarberki-live'],enabled:true}};
const ALL=[...new Set(readFileSync(new URL('../netlify/functions/booking-cases.mjs',import.meta.url),'utf8').match(/input\.action==='[a-z-]+'/g).map(x=>x.slice(16,-1))),'test-mailbox-decide'];
const event=(method,input)=>({httpMethod:method,headers:{cookie:'sarberki_operator=x',host:'sarberki-live.example.app',origin:ORIGIN,'x-sarberki-operator':'1','sec-fetch-site':'same-origin','content-type':'application/json'},
 ...(method==='GET'?{queryStringParameters:input}:{body:JSON.stringify(input)})});

test('live: every route outside the V1 mailbox list is refused before any network call (GET and POST)',async()=>{
 const forbidden=ALL.filter(a=>!LIVE_ACTIONS.GET.includes(a)&&!LIVE_ACTIONS.POST.includes(a));
 assert.ok(forbidden.length>=35&&forbidden.includes('test-mailbox-send')&&forbidden.includes('test-mailbox-oneclick')&&forbidden.includes('chat-availability'));
 for(const action of forbidden)for(const method of ['GET','POST']){
  const calls=[];const h=createCaseHandler({env:ENV,deploymentProfiles:PROFILES,fetchImpl:async(...a)=>{calls.push(a);throw Error('no network');}});
  const r=await h(event(method,{action,tenantId:'sarberki-live',caseId:'tm-0123456789ab'}));
  assert.equal(r.statusCode,403,`${method} ${action}`);assert.equal(calls.length,0,`${method} ${action} called the network`);
 }
 // an allowed action with the wrong method is refused too
 for(const [method,action] of [['GET','test-mailbox-ingest'],['POST','daily-list'],['POST','test-mailbox-record']]){
  const r=await createCaseHandler({env:ENV,deploymentProfiles:PROFILES,fetchImpl:async()=>{throw Error('no network');}})(event(method,{action,tenantId:'sarberki-live'}));
  assert.equal(r.statusCode,403,`${method} ${action}`);
 }
});
test('live: sending and Previo/booking writes are not on the list; the V1 routes are exactly read, draft, edit, approve',()=>{
 assert.deepEqual([...LIVE_ACTIONS.GET],['daily-list','test-mailbox-record']);
 for(const a of ['test-mailbox-send','test-mailbox-confirm','test-mailbox-oneclick','test-mailbox-previo-confirmed','test-mailbox-deposit-reminder','test-mailbox-final-letter',
  'test-mailbox-discount','test-mailbox-cancel','test-mailbox-modify','test-mailbox-deposit','test-mailbox-translate','chat-availability'])
  assert.ok(!LIVE_ACTIONS.POST.includes(a)&&!LIVE_ACTIONS.GET.includes(a),a);
});
test('live: the V1 POST routes reach the operator session (cookie mode) instead of being refused as before',async()=>{
 for(const action of LIVE_ACTIONS.POST){
  const h=createCaseHandler({env:ENV,deploymentProfiles:PROFILES,fetchImpl:async()=>{throw Error('no network');}});
  const input={action,tenantId:'sarberki-live',caseId:'tm-0123456789ab',expectedRevision:1,messageId:'0123456789abcdef',messageIds:['0123456789abcdef'],draftText:'x'};
  const r=await h(event('POST',input));
  assert.notEqual(JSON.parse(r.body).error,'AUTH_REQUIRED',action);
 }
});
test('live: wrong tenant, Bearer token, disabled profile or missing live switches → refused',async()=>{
 const h=createCaseHandler({env:ENV,deploymentProfiles:PROFILES,fetchImpl:async()=>{throw Error('no network');}});
 assert.equal((await h(event('GET',{action:'daily-list',tenantId:'sarberki-test'}))).statusCode,403);
 const bearer={httpMethod:'GET',headers:{authorization:'Bearer '+'x'.repeat(40)},queryStringParameters:{action:'daily-list',tenantId:'sarberki-live'}};
 assert.equal((await h(bearer)).statusCode,403);
 assert.equal((await createCaseHandler({env:ENV,fetchImpl:async()=>{throw Error('x');}})(event('GET',{action:'daily-list',tenantId:'sarberki-live'}))).statusCode,503,'profile disabled (no consent)');
 for(const k of ['CASE_STORE_ENABLED','CASE_LIVE_MAILBOX_ENABLED','URL']){
  const e={...ENV};delete e[k];
  assert.equal((await createCaseHandler({env:e,deploymentProfiles:PROFILES})(event('GET',{action:'daily-list',tenantId:'sarberki-live'}))).statusCode,503,k);
 }
});

test('live build: only the V1 functions remain; chatbot page not published; never prunes outside Netlify',async()=>{
 const {mkdtempSync,cpSync,readdirSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {createRequire}=await import('node:module');const require=createRequire(import.meta.url);
 const live=require('../scripts/live-site-functions.cjs');
 const dir=mkdtempSync(join(tmpdir(),'live-fn-'));cpSync(new URL('../netlify/functions',import.meta.url).pathname,dir,{recursive:true});
 try{
  assert.throws(()=>live.pruneLiveFunctions(dir,{SARBERKI_DEPLOYMENT:'live'}),/LIVE_PRUNE_OUTSIDE_NETLIFY/);
  assert.deepEqual(live.pruneLiveFunctions(dir,{}),[],'TEST build keeps everything');
  const removed=live.pruneLiveFunctions(dir,{SARBERKI_DEPLOYMENT:'live',SARBERKI_PRUNE_TEST_DIR:dir});
  assert.deepEqual(readdirSync(dir).sort(),['booking-cases.mjs','health.mjs','operator-session.mjs']);
  for(const n of ['chat-intake.mjs','voice-request.mjs','voice-turn.mjs','chat-offer.mjs','previo-option-expiry.mjs','deposit-alerts.mjs','translate-incoming.mjs'])assert.ok(removed.includes(n),n);
  assert.ok(live.LIVE_STATIC_SKIP.includes('sarberki-chatbot-project/index.html'));
  // Nothing the daily view or the launcher loads may be left out of the live site.
  const {readFileSync,existsSync}=await import('node:fs');const {dirname,resolve,relative}=await import('node:path');
  const root=new URL('..',import.meta.url).pathname,seen=new Set(),q=['napi-kezelo/index.html','napi-kezelo/penzugy.html','indito/index.html'].map(f=>resolve(root,f));
  while(q.length){const f=q.pop();if(seen.has(f)||!existsSync(f))continue;seen.add(f);
   for(const m of readFileSync(f,'utf8').matchAll(/(?:import\s*(?:[^'"]*?from\s*)?|import\(\s*|src=|href=)['"]([^'"]+)['"]/g)){const x=m[1].split('?')[0];
    if(/^(https?:|data:|#|mailto:)/.test(x)||!/\.(m?js|css|html|webmanifest|svg|png)$/.test(x))continue;q.push(x.startsWith('/')?resolve(root,'.'+x):resolve(dirname(f),x));}}
  const used=[...seen].map(f=>relative(root,f));
  assert.ok(used.includes('sarberki-chatbot-project/operator-session.mjs'));
  assert.deepEqual(live.LIVE_STATIC_SKIP.filter(p=>used.includes(p)),[]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('live build gate: the live site builds only on [netlify-live-release]; the TEST gate is unchanged',async()=>{
 const {createRequire}=await import('node:module');const {shouldSkip}=createRequire(import.meta.url)('../scripts/netlify-test-build-gate.cjs');
 const L={SARBERKI_DEPLOYMENT:'live',SITE_NAME:'sarberki-live',BRANCH:'gmail-test-subject-allowlist'};
 assert.equal(shouldSkip(L,'[netlify-test-release] x'),true);assert.equal(shouldSkip(L,'routine'),true);assert.equal(shouldSkip(L,'[netlify-live-release] V1'),false);
 const T={SITE_NAME:'leafy-chimera-2403e5',BRANCH:'gmail-test-subject-allowlist'};
 assert.equal(shouldSkip(T,'[netlify-test-release] x'),false);assert.equal(shouldSkip(T,'[netlify-live-release] x'),true);
});
