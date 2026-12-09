// Owner 2026-12-09 („C plusz B”): the website chat prepared for the live site – answer, offer (live Previo READ only),
// request to the live daily view. Off by default (LIVE_CHAT=on), never the TEST project or key, no Previo write.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readdirSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {chatSite} from '../shared-core/server-chat-site.mjs';
import {createChatAssistHandler} from '../netlify/functions/chat-assist.mjs';
import {createChatOfferHandler} from '../netlify/functions/chat-offer.mjs';
import {createChatIntakeHandler} from '../netlify/functions/chat-intake.mjs';
const live=createRequire(import.meta.url)('../scripts/live-site-functions.cjs');

const LIVE_ORIGIN='https://chat.sarberkito.hu',LIVE_DB='https://abcdefghijklmnopqrst.supabase.co';
const base={SARBERKI_DEPLOYMENT:'live',LIVE_CHAT:'on',SARBERKI_LIVE_ORIGIN:LIVE_ORIGIN,SARBERKI_LIVE_SUPABASE_URL:LIVE_DB};
const req=(fn,body,origin=LIVE_ORIGIN)=>new Request(LIVE_ORIGIN+'/.netlify/functions/'+fn,{method:'POST',body:JSON.stringify(body),
 headers:{origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-nf-client-connection-ip':'198.51.100.7'}});

test('site choice: TEST unchanged; live only with LIVE_CHAT=on and its own origin and project',()=>{
 assert.equal(chatSite({}).origin,'https://leafy-chimera-2403e5.netlify.app');assert.equal(chatSite({}).tenantId,'sarberki-test');
 assert.equal(chatSite({...base,LIVE_CHAT:''}),null,'default off');
 assert.equal(chatSite({...base,LIVE_CHAT:'yes'}),null);
 assert.equal(chatSite({...base,SARBERKI_LIVE_ORIGIN:'https://leafy-chimera-2403e5.netlify.app'}),null,'never the TEST origin');
 assert.equal(chatSite({...base,SARBERKI_LIVE_SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co'}),null,'never the TEST project');
 assert.equal(chatSite({...base,SARBERKI_DEPLOYMENT:'other'}),null);
 const s=chatSite(base);assert.equal(s.environment,'live');assert.equal(s.tenantId,'sarberki-live');assert.equal(s.origin,LIVE_ORIGIN);
});

test('live answers: one switch; only the live chat window may call',async()=>{
 const env={...base,OPENAI_TRANSLATION_API_KEY:'k'.repeat(20),CHAT_ASSIST_MODEL:'model-x'};
 const fetchImpl=async()=>new Response(JSON.stringify({output:[{type:'message',content:[{type:'output_text',text:'Igen.'}]}]}));
 const body={language:'hu',message:'Van klíma?'};
 assert.equal((await createChatAssistHandler({env:{...env,LIVE_CHAT:''},fetchImpl})(req('chat-assist',body))).status,503);
 assert.equal((await createChatAssistHandler({env,fetchImpl})(req('chat-assist',body,'https://leafy-chimera-2403e5.netlify.app'))).status,403,'TEST page cannot call live');
 assert.equal((await createChatAssistHandler({env,fetchImpl})(req('chat-assist',body))).status,200);
});

test('live offer: reads 753011 availability with the live read-only key; never the TEST key, never a write',async()=>{
 const calls=[];
 const fetchImpl=async(url,o={})=>{calls.push({url:String(url),method:o.method||'GET',headers:o.headers||{}});
  return new Response(JSON.stringify({data:[]}),{status:200});};
 const body={language:'hu',facts:{arrival:'2027-07-12',departure:'2027-07-15',adults:2,children:0,cabin:'deluxe'}};
 assert.equal((await createChatOfferHandler({env:base,fetchImpl})(req('chat-offer',body))).status,503,'no live key: off');
 const env={...base,PREVIO_LIVE_API_KEY:'L'.repeat(24),PREVIO_API_KEY:'T'.repeat(24)};
 const r=await createChatOfferHandler({env,fetchImpl})(req('chat-offer',body));
 assert.equal(r.status,200);
 const previo=calls.filter(c=>c.url.includes('api.previo.app'));
 assert.ok(previo.length>=1);
 for(const c of previo){assert.equal(c.method,'GET');assert.match(c.url,/\/rest\/calendar\/availability\?/);assert.equal(c.headers['X-Previo-Hotel-Id'],'753011');assert.equal(c.headers.Authorization,'ApiKey '+'L'.repeat(24));}
 assert.equal((await createChatOfferHandler({env:{...env,PREVIO_LIVE_API_KEY:'T'.repeat(24)},fetchImpl})(req('chat-offer',body))).status,503,'the TEST key is never the live key');
});

test('live request: live project and tenant, no Previo call (no option write) even with the TEST prefill switch, live Pushover link',async()=>{
 const env={...base,SUPABASE_URL:LIVE_DB,INTAKE_HMAC_KEY:'ab'.repeat(32),SUPABASE_PUBLISHABLE_KEY:'sb_publishable_live',INTAKE_ACCOUNT_EMAIL:'intake@example.test',
  INTAKE_ACCOUNT_PASSWORD:'not-a-real-secret',ISOLATED_APPROVAL_ATTESTATION_KEY:'e5'.repeat(32),CHAT_PREVIO_PREFILL:'test-only',RETURNING_GUEST_CHECK:'test-only',
  INTAKE_NOTIFY:'pushover',PUSHOVER_API_TOKEN:'t'.repeat(30),PUSHOVER_USER_KEY:'u'.repeat(30),PREVIO_API_KEY:'T'.repeat(24),PREVIO_HOTEL_ID:'73521'};
 const calls=[];
 const fetchImpl=async(url,o={})=>{const u=String(url);calls.push({url:u,body:o.body?JSON.parse(o.body):null});
  if(u.includes('/auth/v1/token'))return new Response(JSON.stringify({access_token:'jwt'}));
  if(u.includes('api.pushover.net'))return new Response('{}');
  return new Response(JSON.stringify({caseId:'tm-'+'a'.repeat(24),revision:1}));};
 const body={consent:true,acceptedTotal:130400,email:'guest@example.test',facts:{arrival:'2027-07-12',departure:'2027-07-15',adults:2,children:0,cabin:'deluxe',name:'Teszt Vendég'},
  language:'hu',phone:'+36 30 000 0000',transcript:['Deluxe faházat kérnénk július 12–15.']};
 assert.equal((await createChatIntakeHandler({env:{...env,SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co'},fetchImpl})(req('chat-intake',body))).status,503,'not the TEST project');
 const r=await createChatIntakeHandler({env,fetchImpl})(req('chat-intake',body));
 assert.equal(r.status,200);
 const rpc=calls.find(c=>c.url.endsWith('/rest/v1/rpc/sc_intake_create'));
 assert.ok(rpc.url.startsWith(LIVE_DB+'/'));assert.equal(rpc.body.p_tenant,'sarberki-live');
 assert.ok(calls.filter(c=>c.url.includes('supabase.co')).every(c=>c.url.startsWith(LIVE_DB)),'only the live project');
 assert.ok(!calls.some(c=>c.url.includes('previo')),'nothing read from or written to Previo');
 const push=calls.find(c=>c.url.includes('api.pushover.net')).body;
 assert.equal(push.title,'Sárberki');assert.ok(push.url.startsWith(LIVE_ORIGIN+'/napi-kezelo/'));
});

test('live chat + LIVE_CHAT_TEST_OPTION=73521: the 48-hour option goes to Previo TEST 73521 only, never 753011 (PERM-20261209-LIVE-CHAT-TEST-OPTION)',async()=>{
 const env={...base,SUPABASE_URL:LIVE_DB,INTAKE_HMAC_KEY:'ab'.repeat(32),SUPABASE_PUBLISHABLE_KEY:'sb_publishable_live',INTAKE_ACCOUNT_EMAIL:'intake@example.test',
  INTAKE_ACCOUNT_PASSWORD:'not-a-real-secret',ISOLATED_APPROVAL_ATTESTATION_KEY:'e5'.repeat(32),CHAT_PREVIO_PREFILL:'test-only',PREVIO_WRITE_ENABLED:'sandbox-73521-only',
  PREVIO_WRITE_PERMISSION_ID:'PERM-20261209-LIVE-CHAT-TEST-OPTION',PREVIO_READ_API_ENABLED:'sandbox-73521-only',PREVIO_API_KEY:'T'.repeat(24),PREVIO_HOTEL_ID:'73521',PREVIO_LIVE_API_KEY:'L'.repeat(24)};
 const body={consent:true,acceptedTotal:130400,email:'guest@example.test',facts:{arrival:'2027-07-12',departure:'2027-07-15',adults:2,children:0,cabin:'deluxe',name:'Teszt Vendég'},
  language:'hu',phone:'+36 30 000 0000',transcript:['Deluxe faházat kérnénk július 12–15.']};
 const run=async e=>{const calls=[];
  const fetchImpl=async(url,o={})=>{const u=String(url);calls.push({url:u,headers:o.headers||{},body:typeof o.body==='string'?o.body:''});
   if(u.includes('/auth/v1/token'))return new Response(JSON.stringify({access_token:'jwt'}));
   if(u.includes('supabase.co'))return new Response(JSON.stringify({caseId:'tm-'+'a'.repeat(24),revision:1}));
   return new Response('<error/>',{status:500});};
  const r=await createChatIntakeHandler({env:e,fetchImpl})(req('chat-intake',body));assert.equal(r.status,200);
  return calls.filter(c=>c.url.includes('previo'));};
 assert.equal((await run(env)).length,0,'switch off: nothing goes to Previo');
 assert.match(readFileSync(new URL('../netlify/functions/chat-intake.mjs',import.meta.url),'utf8'),/prefillChatBooking\(\{env,fetchImpl,tenantId:site\.tenantId,mirrorContact:live,/);
 const previo=await run({...env,LIVE_CHAT_TEST_OPTION:'73521'});
 assert.ok(previo.length>0,'switch on: the TEST option path runs');
 for(const c of previo){
  assert.doesNotMatch(JSON.stringify(c),/753011|LLLLLLLL/,'never the live property or the live key');
  assert.match(JSON.stringify(c.headers)+c.body+c.url,/73521|TTTTTTTT/,'TEST property / TEST key only');
 }
});

test('mirror booking: the live chat writes the full guest contact into the TEST option; elsewhere only the test pair',async()=>{
 const {prefillChatBooking}=await import('../shared-core/server-chat-prefill.mjs');
 let last;const run=async(mirrorContact,email)=>{let got;
  const writer={createOption:async a=>{got=a;return {resId:1,unit:'1',optionExpiresUtc:'2027-07-01T00:00:00Z'};},modifyBooking:async()=>{},cancelOwnOption:async()=>{}};
  await prefillChatBooking({env:{CHAT_PREVIO_PREFILL:'test-only'},tenantId:'sarberki-live',caseId:'tm-'+'a'.repeat(24),mirrorContact,
   facts:{arrival:'2027-07-12',departure:'2027-07-15',adults:2,children:0,cabin:'deluxe'},name:'Minta Vendég',email,phone:'+36 30 000 0000',
   writer,unitCheckFn:async()=>({status:'free'}),collideFn:null,historyFn:null});
  last=got;return got?.contact;};
 assert.deepEqual(await run(true,'guest@example.test'),{email:'guest@example.test',phone:'+36 30 000 0000'});
 assert.equal(await run(false,'guest@example.test'),null,'TEST chat: real-looking contact stays out');
 assert.equal(await run('yes','guest@example.test'),null,'only an exact true');
 await run(true,'guest@example.test');const note=JSON.stringify(last);
 assert.match(note,/Éles honlapi chatből érkezett\. Másold át kézzel az éles Previóba ugyanezzel a foglalási számmal\./);
 assert.doesNotMatch(note,/állítsd megerősítettre/,'the TEST option is not to be confirmed');
 await run(false,'guest@example.test');assert.match(JSON.stringify(last),/Chatből érkezett\..*állítsd megerősítettre/,'TEST chat note unchanged');
});

test('live returning-guest check: own switch, live read-only key, 753011 searchReservations only (PERM-20261209-LIVE-GUEST-HISTORY-READ)',async()=>{
 const {liveGuestHistoryChecker,previoGuestHistoryChecker}=await import('../shared-core/server-previo-guest-history.mjs');
 const keys={PREVIO_LIVE_API_KEY:'L'.repeat(24),PREVIO_API_KEY:'T'.repeat(24)};
 assert.equal(liveGuestHistoryChecker(keys),null,'default off');
 assert.equal(liveGuestHistoryChecker({...keys,LIVE_RETURNING_CHECK:'read-only',PREVIO_LIVE_API_KEY:'T'.repeat(24)}),null,'never the TEST key');
 assert.equal(previoGuestHistoryChecker({...keys,LIVE_RETURNING_CHECK:'read-only'}),null,'the TEST checker is not switched by the live switch');
 const calls=[];
 const fetchImpl=async(url,o={})=>{calls.push({url:String(url),method:o.method,headers:o.headers,body:o.body});
  if(String(url).includes('searchReservations'))return new Response('<reservations></reservations>');
  return new Response(JSON.stringify({data:[]}));};
 const env={...base,...keys,LIVE_RETURNING_CHECK:'read-only'};
 const contact={name:'Minta Vendég',email:'guest@example.test',phone:'+36 30 000 0000'};
 const {returningOfferPricing}=await import('../shared-core/server-returning-offer.mjs');
 const price=returningOfferPricing({env,fetchImpl,guest:contact,history:liveGuestHistoryChecker(env,fetchImpl)});
 const r=await price({cabin:'deluxe',arrival:'2027-07-12',departure:'2027-07-15',adults:2,children:[]});
 assert.ok(r.decision,'the live history was asked');
 const hist=calls.filter(c=>c.url.includes('searchReservations'));
 assert.equal(hist.length,1);assert.equal(hist[0].url,'https://api.previo.app/x1/hotel/searchReservations');
 assert.match(hist[0].body,/<hotId>753011<\/hotId>/);assert.equal(hist[0].headers.Authorization,'ApiKey '+'L'.repeat(24));
 const offerSrc=readFileSync(new URL('../netlify/functions/chat-offer.mjs',import.meta.url),'utf8'),intakeSrc=readFileSync(new URL('../netlify/functions/chat-intake.mjs',import.meta.url),'utf8');
 assert.match(offerSrc,/live\?returningOfferPricing\(\{env,fetchImpl,history:liveHistory,/);
 assert.match(intakeSrc,/const checkGuest=live\?Boolean\(liveHistory\)&&completeReturningContact\(guest\)/);
 assert.match(intakeSrc,/\.\.\.\(live\?\{history:liveHistory\}:\{\}\)/);
 assert.ok(!calls.some(c=>/makeReservation|setReservation|cancel/i.test(c.url+c.body)),'reads only');
});

test('TEST site rehearsal: CHAT_LIVE_AVAILABILITY=read-only reads the live 753011 availability; default stays TEST 73521',async()=>{
 const calls=[];const fetchImpl=async(url,o={})=>{calls.push({url:String(url),headers:o.headers||{},method:o.method||'GET'});return new Response(JSON.stringify({data:[]}));};
 const TEST_ORIGIN='https://leafy-chimera-2403e5.netlify.app';
 const env={INTAKE_CHAT_ENABLED:'test-only',PREVIO_READ_API_ENABLED:'sandbox-73521-only',PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:'T'.repeat(24),
  PREVIO_RATE_PLAN_ID:'1',PREVIO_ROOM_KIND_MAP:JSON.stringify({deluxe:'1'}),PREVIO_LIVE_API_KEY:'L'.repeat(24)};
 const body={language:'hu',facts:{arrival:'2027-07-12',departure:'2027-07-15',adults:2,children:0,cabin:'deluxe'}};
 await createChatOfferHandler({env,fetchImpl})(req('chat-offer',body,TEST_ORIGIN));
 assert.ok(calls.some(c=>c.headers['X-Previo-Hotel-Id']==='73521')&&!calls.some(c=>c.headers['X-Previo-Hotel-Id']==='753011'),'default: TEST');
 calls.length=0;
 await createChatOfferHandler({env:{...env,CHAT_LIVE_AVAILABILITY:'read-only'},fetchImpl})(req('chat-offer',body,TEST_ORIGIN));
 const p=calls.filter(c=>c.url.includes('previo'));
 assert.ok(p.length&&p.every(c=>c.method==='GET'&&c.headers['X-Previo-Hotel-Id']==='753011'&&c.headers.Authorization==='ApiKey '+'L'.repeat(24)),'rehearsal: live read only');
 calls.length=0;
 assert.equal((await createChatOfferHandler({env:{...env,CHAT_LIVE_AVAILABILITY:'read-only',INTAKE_CHAT_ENABLED:''},fetchImpl})(req('chat-offer',body,TEST_ORIGIN))).status,503,'still needs the TEST chat switch');
});

test('the shared decision core accepts the live store tenant (the live e-mail path needs it too), still no foreign tenant',async()=>{
 const {evaluateCentralInquiry}=await import('../shared-core/central-inquiry-decision.mjs');
 assert.doesNotThrow(()=>evaluateCentralInquiry({tenantId:'sarberki-live',message:'Deluxe 2027-07-12 – 2027-07-15, 2 felnőtt'}));
 assert.throws(()=>evaluateCentralInquiry({tenantId:'other-live'}),/UNSUPPORTED_INQUIRY_TENANT/);
});

test('live build: the chat functions join only with LIVE_CHAT=on',()=>{
 const run=env=>{const dir=mkdtempSync(join(tmpdir(),'live-fn-'));
  for(const n of ['booking-cases.mjs','operator-session.mjs','health.mjs','chat-assist.mjs','chat-intent.mjs','chat-offer.mjs','chat-intake.mjs','intake.mjs','voice-request.mjs','email-auto.mjs'])writeFileSync(join(dir,n),'');
  live.pruneLiveFunctions(dir,{...env,SARBERKI_DEPLOYMENT:'live',SARBERKI_PRUNE_TEST_DIR:dir});const left=readdirSync(dir).sort();rmSync(dir,{recursive:true,force:true});return left;};
 assert.deepEqual(run({}),['booking-cases.mjs','health.mjs','operator-session.mjs']);
 assert.deepEqual(run({LIVE_CHAT:'on'}),['booking-cases.mjs','chat-assist.mjs','chat-intake.mjs','chat-intent.mjs','chat-offer.mjs','health.mjs','operator-session.mjs']);
});
