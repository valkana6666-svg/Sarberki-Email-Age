import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatOfferHandler} from '../netlify/functions/chat-offer.mjs';
import {createChatIntakeHandler} from '../netlify/functions/chat-intake.mjs';
import {createVoiceRequestHandler} from '../netlify/functions/voice-request.mjs';
import {voiceBookingPreview,voiceRequest} from '../shared-core/voice-request.mjs';
import {prefillChatBooking} from '../shared-core/server-chat-prefill.mjs';
import {TEST_GUEST_SENDER} from '../gmail-policy.mjs';

const host='https://leafy-chimera-2403e5.netlify.app';
const env={RETURNING_GUEST_CHECK:'test-only',INTAKE_ENABLED:'test-only',INTAKE_CHAT_ENABLED:'test-only',VOICE_INTAKE:'test-only',VOICE_TURN:'test-only',
 SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',INTAKE_HMAC_KEY:'ab'.repeat(32),ISOLATED_APPROVAL_ATTESTATION_KEY:'cd'.repeat(32),
 INTAKE_ACCOUNT_EMAIL:'intake@example.test',INTAKE_ACCOUNT_PASSWORD:'fixture-only',SUPABASE_PUBLISHABLE_KEY:'fixture-only',
 PREVIO_READ_API_ENABLED:'sandbox-73521-only',PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:'fixture-key-only-0000',
 PREVIO_ROOM_KIND_MAP:'{"deluxe":900001}',PREVIO_RATE_PLAN_ID:'800001',VOICE_TURN_KEY:'fixture-voice-key-000000000000000000'};
const facts={arrival:'2027-10-12',departure:'2027-10-19',adults:2,children:0,cabin:'deluxe'};
const guest={name:'Teszt Vendég',email:TEST_GUEST_SENDER,phone:'+36 30 000 0000'};
const words=['Deluxe faházat szeretnék 2027. október 12-től 19-ig, két felnőtt, gyerek nélkül.'];
const req=(name,body)=>new Request(host+'/.netlify/functions/'+name,{method:'POST',body:JSON.stringify(body),headers:{
 origin:host,'sec-fetch-site':'same-origin','content-type':'application/json','x-sarberki-voice-key':env.VOICE_TURN_KEY}});
const previous=({name=guest.name,email=guest.email,phone=guest.phone,lastDay='2025-10-12'}={})=>
 `<reservations><reservation><statusId>9</statusId><term><to>${lastDay}</to></term><contactPerson><name>${name}</name><email>${email}</email><phone>${phone}</phone></contactPerson></reservation></reservations>`;
function fixture(history=previous()){
 const calls=[],saved=new Map();
 const fetchImpl=async(url,opts={})=>{
  const u=new URL(url);calls.push(u.pathname);
  if(u.pathname.endsWith('/availability')){
   const from=Date.parse(u.searchParams.get('filterFrom')),to=Date.parse(u.searchParams.get('filterTo'));
   return Response.json([{ratePlanId:800001,availability:Array.from({length:(to-from)/86400000+1},(_,i)=>({
    date:new Date(from+i*86400000).toISOString().slice(0,10),roomKinds:[{id:900001,availability:1}]}))}]);
  }
  if(u.pathname.endsWith('/searchReservations'))return history===null?new Response('',{status:503}):new Response(history);
  if(u.pathname==='/auth/v1/token')return Response.json({access_token:'fixture'});
  if(u.pathname.endsWith('/sc_intake_create')){
   const row=JSON.parse(opts.body);
   if(saved.has(row.p_case))return Response.json({code:'23505'},{status:409});
   saved.set(row.p_case,row);return Response.json({revision:1});
  }
  assert.fail('Unexpected request '+u.pathname);
 };
 return {fetchImpl,calls,saved};
}
const chatQuote=async(handler,contact=guest,language='hu',stay=facts)=>(await (await handler(req('chat-offer',{facts:stay,language,contact}))).json()).offer;

test('chat and ElevenLabs preview announce 20%, the free night and the same confirmed total without saving',async()=>{
 const {fetchImpl,saved}=fixture();
 const chat=createChatOfferHandler({env,fetchImpl});
 for(const [lang,loyal,free] of [['hu',/20 százalék/,/ingyenes/],['de',/20 Prozent/,/gratis/],['en',/20 percent/,/free/],['si',/20-odstotni/,/brezplač/]]){
  const o=await chatQuote(chat,guest,lang,{...facts,hotTub:true});
  assert.equal(o.total,310100);assert.equal(o.weeklyFreeNights,1);
  assert.match(o.text,/24 000/);assert.match(o.text,/3 200/);
  assert.match(o.text,loyal);assert.match(o.text,free);assert.match(o.text,/310 100/);
  assert.doesNotMatch(o.text,/töltse ki a nevét|Tragen Sie unten|enter your name|spodaj vpišite ime/);
  assert.doesNotMatch(JSON.stringify(o),/2025-10-12|matchedBy|lastStay/);
  const v=await voiceBookingPreview({utterances:words,...guest,language:lang,offerFn:async()=>o});
  assert.equal(v.status,'CONFIRM_PRICE');assert.equal(v.acceptedTotal,o.total);
 }
 const handler=createVoiceRequestHandler({env,fetchImpl});
 const r=await handler(req('voice-request',{caller_messages:words,name:guest.name,email:guest.email,caller_id:guest.phone,language:'hu',preview:true}));
 assert.equal(r.status,200);
 const preview=await r.json();
 assert.equal(preview.acceptedTotal,310100);assert.match(preview.reply,/hetedik éjszaka ajándék/);
 assert.equal(saved.size,0);
});

test('chat omits the loyalty discount with missing details, one match, expired history or provider failure',async()=>{
 for(const [history,contact,read] of [[previous(),{...guest,email:''},false],[previous({name:'Other Guest',phone:'+36 30 000 0100'}),guest,true],
  [previous({lastDay:'2025-10-11'}),guest,true],[null,guest,true]]){
  const {fetchImpl,calls}=fixture(history);
  const offer=await chatQuote(createChatOfferHandler({env,fetchImpl}),contact);
  assert.match(offer.text,/ellenőrzi, hogy jár-e/);
  assert.equal(offer.total,385700);assert.equal(offer.returningDiscountPct,undefined);assert.equal(offer.weeklyFreeNights,1);
  assert.equal(calls.filter(p=>p.endsWith('/searchReservations')).length,Number(read));
 }
 const {fetchImpl}=fixture();
 const chat=createChatOfferHandler({env,fetchImpl});
 const shorter={...facts,departure:'2027-10-15'};
 const loyalty=await chatQuote(chat,guest,'hu',shorter);
 assert.equal(loyalty.total,154500);assert.equal(loyalty.weeklyFreeNights,undefined);
 // Owner rule 2026-11-28: two matching fields are enough – name + e-mail without a phone number gets the discount too.
 assert.equal((await chatQuote(chat,{...guest,phone:''},'hu',shorter)).total,154500);
});

test('chat confirms the refreshed price before saving and keeps a single intake identity on retry',async()=>{
 const {fetchImpl,saved}=fixture();
 const send=createChatIntakeHandler({env,fetchImpl});
 const body={facts:{...facts,name:guest.name},phone:guest.phone,email:guest.email,language:'hu',consent:true,transcript:words,requestId:'00000000-0000-4000-8000-000000000001'};
 const submit=acceptedTotal=>send(req('chat-intake',{...body,acceptedTotal}));
 assert.equal((await submit(385700)).status,409);assert.equal(saved.size,0);
 assert.equal((await submit(310100)).status,200);
 await submit(310100);
 assert.equal(saved.size,1);
 const [stored]=saved.values();
 assert.match(stored.p_data.messages[0].text,/310 100 Ft/);
 assert.match(stored.p_data.sourceReceipt.external_id,/^chat_[a-f0-9]{16}_[a-f0-9]{16}$/);
});

test('phone requires consent to the checked total and passes that pricing to the shared option writer',async()=>{
 const {fetchImpl}=fixture();
 const offer=await chatQuote(createChatOfferHandler({env,fetchImpl}));
 let cases=0,options=0;
 const base={utterances:words,...guest,consent:true,language:'hu',conversationId:'conv_fixture',offerFn:async()=>offer,
  createFn:async({summary})=>{cases++;assert.match(summary,/310 100 Ft/);return {caseId:'tm-fixture'};},
  prefillFn:async()=>{options++;return {status:'created'};}};
 assert.equal((await voiceRequest({...base,acceptedTotal:385700})).status,'CONFIRM_PRICE');
 assert.equal(cases,0);assert.equal(options,0);
 assert.equal((await voiceRequest({...base,acceptedTotal:310100})).ok,true);
 assert.equal(cases,1);assert.equal(options,1);
 const price={quote:{status:'public_reference',cabin:'deluxe',total:310100,accommodation:302400,tourismTax:7700,
  returningDiscount:{pct:20,amount:88200},weeklyFree:{amount:50400,freeNights:1}},decision:{status:'eligible',pct:20}};
 let written;
 const result=await prefillChatBooking({env,channel:'phone',caseId:'tm-fixture',facts,...guest,pricing:price,
  historyFn:()=>assert.fail('duplicate history check'),quoteFn:()=>assert.fail('duplicate price calculation'),
  writer:{createOption:async input=>{written=input;return {resId:1,created:true};}},unitCheckFn:async()=>({status:'free'})});
 assert.equal(result.status,'created');assert.equal(written.totalHuf,310100);assert.match(written.note,/20 százalék.*Hetedik éjszaka/);
});
