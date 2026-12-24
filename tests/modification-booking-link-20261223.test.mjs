// Owner 2026-12-23: a date-change request asks for the booking's name and e-mail, carries the requested change, alerts on
// Pushover (no guest data) and the daily view opens the booking it belongs to with the request attached.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {requestedShift,shiftText,shiftedDates,staffRequestKind,cancelText} from '../shared-core/cancellation-request.mjs';
import {createChatIntakeHandler} from '../netlify/functions/chat-intake.mjs';
import {matchBooking,requestsFor,requestNote} from '../napi-kezelo/staff-request-link.mjs';

test('the owner\'s sentences: change request and the requested shift',()=>{
 const want={'Egy nappal korábban szeretnék jönni':'érkezés 1 nappal korábban','Egy héttel későbbre akarom tenni':'a teljes foglalás 1 héttel később',
  'Egy héttel korábban akarom tenni':'a teljes foglalás 1 héttel korábban','3 nappal később szeretnénk menni':'érkezés 3 nappal később',
  '3 nappal tovább szeretnénk maradni':'távozás 3 nappal később (hosszabbítás)','Egy nappal korábban mennénk haza':'távozás 1 nappal korábban (rövidítés)',
  'We would like to arrive one day later':'érkezés 1 nappal később','Wir möchten einen Tag früher abreisen':'távozás 1 nappal korábban (rövidítés)','Prišli bi dan kasneje':'érkezés 1 nappal később'};
 for(const [t,s] of Object.entries(want)){assert.equal(staffRequestKind(t),'modification',t);assert.equal(shiftText(requestedShift(t)),s,t);}
 assert.equal(requestedShift('Szeretném módosítani a foglalás időpontját'),null);
 assert.deepEqual(shiftedDates({arrival:'2027-06-10',departure:'2027-06-13'},{days:7,part:'whole'}),{arrival:'2027-06-17',departure:'2027-06-20'});
 assert.equal(shiftedDates({arrival:'2027-06-10',departure:'2027-06-11'},{days:-1,part:'departure'}),null,'never an empty stay');
 assert.match(cancelText('formEmail','hu','modification'),/amellyel foglalt/);
});

const env={INTAKE_ENABLED:'test-only',INTAKE_CHAT_ENABLED:'test-only',SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',INTAKE_HMAC_KEY:'ab'.repeat(32),
 SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',INTAKE_ACCOUNT_EMAIL:'intake@example.test',INTAKE_ACCOUNT_PASSWORD:'not-a-real-secret',ISOLATED_APPROVAL_ATTESTATION_KEY:'e5'.repeat(32),
 INTAKE_NOTIFY:'pushover',PUSHOVER_API_TOKEN:'t'.repeat(30),PUSHOVER_USER_KEY:'u'.repeat(30)};
const req=b=>new Request('https://leafy-chimera-2403e5.netlify.app/.netlify/functions/chat-intake',{method:'POST',body:JSON.stringify(b),
 headers:{origin:'https://leafy-chimera-2403e5.netlify.app','sec-fetch-site':'same-origin','content-type':'application/json','x-nf-client-connection-ip':'198.51.100.7'}});
test('chat endpoint: booking name + e-mail required; the change is stored and alerts without guest data',async()=>{
 const calls=[];const fetchImpl=async(url,o={})=>{calls.push({url:String(url),body:o.body?JSON.parse(o.body):null});
  if(String(url).includes('/auth/v1/token'))return new Response(JSON.stringify({access_token:'jwt'}));return new Response(JSON.stringify({revision:1}));};
 const body={consent:true,kind:'modification',facts:{name:'Teszt Elek'},language:'hu',phone:'',email:'guest@example.test',transcript:['Egy nappal később szeretnénk érkezni']};
 const h=createChatIntakeHandler({env,fetchImpl});
 assert.equal((await h(req({...body,email:''}))).status,400,'e-mail required');
 assert.equal((await h(req({...body,phone:'+36 30 000 0000',email:''}))).status,400,'a phone alone is not enough');
 assert.equal((await h(req({...body,facts:{}}))).status,400,'name required');
 assert.equal(calls.length,0);
 assert.equal((await h(req(body))).status,200);
 const rpc=calls.find(c=>c.url.endsWith('/rest/v1/rpc/sc_intake_create'));
 assert.deepEqual(rpc.body.p_data.staffRequest,{kind:'modification',shift:{days:1,part:'arrival'}});
 assert.match(rpc.body.p_data.messages[0].text,/Kért változás: érkezés 1 nappal később/);
 const push=calls.filter(c=>c.url.includes('pushover'));assert.equal(push.length,1);
 assert.match(push[0].body.message,/Foglalásmódosítási kérelem \(chat\).*érkezés 1 nappal később/);
 assert.doesNotMatch(JSON.stringify(push[0].body),/Teszt|Elek|guest@example/);
 assert.match(push[0].body.url,/\/napi-kezelo\/\?case=tm-[a-f0-9]+$/);
 calls.length=0;assert.equal((await h(req({...body,kind:'cancellation',transcript:['Lemondanám a foglalásomat.']}))).status,200);
 assert.ok(!calls.some(c=>c.url.includes('pushover')),'a cancellation does not alert');
});

test('daily view: the request finds its booking by e-mail and name; nothing else matches',()=>{
 const booking={caseId:'tm-aaaaaaaaaaaa',summary:{name:'Teszt Elek',email:'guest@example.test',arrival:'2027-06-10',departure:'2027-06-13',unit:'Deluxe',booking:'finalized'}};
 const other={caseId:'tm-cccccccccccc',summary:{name:'Másik Vendég',email:'guest@example.test',arrival:'2027-08-01',departure:'2027-08-03'}};
 const request={caseId:'tm-bbbbbbbbbbbb',summary:{name:'teszt elek',email:'GUEST@example.test',request:{kind:'modification',shift:{days:1,part:'arrival'}}}};
 const rows=[other,booking,request];
 assert.equal(matchBooking(request,rows),booking);assert.deepEqual(requestsFor(booking,rows),[request]);assert.deepEqual(requestsFor(other,rows),[]);
 assert.match(requestNote(request,booking),/Kért változás: érkezés 1 nappal később → 2027\.06\.11\. – 2027\.06\.13\./);
 assert.equal(matchBooking({...request,summary:{...request.summary,email:'x@example.test'}},rows),null);
 assert.equal(matchBooking({...request,summary:{...request.summary,request:undefined}},rows),null,'only a request row');
 const napi=readFileSync('napi-kezelo/napi.mjs','utf8');
 assert.match(napi,/isStaffRequestRow\(asked\)\?matchBooking\(asked,rows\)/,'a Pushover link to the request opens the booking');
 assert.match(readFileSync('AGENTS.md','utf8'),/Ilyenkor jöjjön egy értesítés a pushoveren/,'owner permission recorded');
});

test('phone: name and e-mail first, read back, saved after „igen” with the shift; a side question gets its answer',async()=>{
 const {voiceTurn}=await import('../shared-core/voice-turn.mjs');const clock=()=>new Date('2026-12-23T10:00:00Z');
 const base=['Egy nappal később szeretnénk érkezni'];
 assert.equal((await voiceTurn({utterances:base,clock})).source,'modification_contact');
 assert.match((await voiceTurn({utterances:[...base,'Kovács Anna névre'],clock})).reply,/e-mail-címet is/);
 const rb=await voiceTurn({utterances:[...base,'Kovács Anna névre, az e-mail-cím anna kukac example pont test'],clock});
 assert.match(rb.reply,/Felírtam: a foglalás neve Kovács Anna, az e-mail-cím anna kukac example pont test\. Betűzve: A\. En\. En\. A\. Kukac example pont test/);
 const ok=await voiceTurn({utterances:[...base,'Kovács Anna névre, az e-mail-cím anna kukac example pont test','Igen'],clock});
 assert.equal(ok.source,'modification_request');assert.deepEqual(ok.contact,{name:'Kovács Anna',email:'anna@example.test'});assert.deepEqual(ok.shift,{days:1,part:'arrival'});
 assert.match((await voiceTurn({utterances:[...base,'Kovács Anna, e-mail ánna kukac example pont test'],clock})).reply,/betűzze/);
 assert.notEqual((await voiceTurn({utterances:[...base,'Mennyibe kerül a horgászjegy?','Van parkoló?'],clock})).source,'modification_contact');
 const {voiceCancellation}=await import('../shared-core/cancellation-request.mjs');const calls=[];
 await voiceCancellation({kind:'modification',phone:'+36300000000',conversationId:'conv_123456',contact:ok.contact,shift:ok.shift,createFn:async a=>{calls.push(a);return {caseId:'tm-x'};},clock});
 assert.equal(calls[0].facts.email,'anna@example.test');assert.deepEqual(calls[0].shift,{days:1,part:'arrival'});assert.match(calls[0].summary,/Kért változás: érkezés 1 nappal később/);
});
