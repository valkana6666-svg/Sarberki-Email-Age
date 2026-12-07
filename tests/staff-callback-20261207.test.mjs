// Owner 2026-12-07 („Minden legyen előkészítve az utolsó pillanatos bekötésig”): the call-back request outside the staff
// hours is saved as a phone case (caller's line number, one per call); OFF unless STAFF_TRANSFER=test-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceCallback} from '../shared-core/staff-transfer.mjs';
import {createIntakeRequest} from '../shared-core/server-intake.mjs';
import {createVoiceRequestHandler} from '../netlify/functions/voice-request.mjs';
const CLOCK=()=>new Date('2026-12-07T21:14:00Z');

test('call-back: saved through the intake path with the caller number, no booking facts',async()=>{
 let sent;const transport=async(_,{body})=>{sent=body;return {revision:1};};
 const createFn=({externalId,facts,summary})=>createIntakeRequest({channel:'phone',externalId,caseKey:externalId,facts,summary,transport,
  attestationKey:'e5'.repeat(32),tenantId:'sarberki-test'});
 const r=await voiceCallback({phone:'+36301234567',conversationId:'conv_test_cb01',language:'hu',createFn,clock:CLOCK});
 assert.equal(r.ok,true);assert.equal(r.status,'SAVED');assert.match(r.reply,/visszahívja ezen a számon/);
 const text=JSON.stringify(sent);
 assert.match(text,/VISSZAHÍVÁS-KÉRÉS/);assert.match(text,/\+36301234567/);assert.match(text,/22:14/);
});
test('call-back: no number → asks for it, nothing saved; duplicate → still confirmed; failure → honest sentence',async()=>{
 let calls=0;const createFn=async()=>{calls++;return {caseId:'tm-x'};};
 const r=await voiceCallback({phone:null,conversationId:'conv_test_cb02',language:'de',createFn});
 assert.equal(r.status,'NUMBER_NEEDED');assert.equal(calls,0);assert.match(r.reply,/Telefonnummer/);
 const dup=await voiceCallback({phone:'+43664000000',conversationId:'conv_test_cb02',createFn:async()=>{throw Object.assign(Error('x'),{code:'ALREADY_RECORDED'});}});
 assert.equal(dup.ok,true);assert.equal(dup.status,'ALREADY_SAVED');
 const bad=await voiceCallback({phone:'+43664000000',conversationId:'conv_test_cb02',language:'en',createFn:async()=>null});
 assert.equal(bad.ok,false);assert.match(bad.reply,/could not note/);
 assert.equal((await voiceCallback({phone:'+43664000000',conversationId:'x',createFn})).status,'FAILED');
});
test('handler: call-back is refused while STAFF_TRANSFER is off',async()=>{
 const env={VOICE_INTAKE:'test-only',VOICE_TURN:'test-only',INTAKE_ENABLED:'test-only',SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',VOICE_TURN_KEY:'k'.repeat(40)};
 const h=createVoiceRequestHandler({env,fetchImpl:async()=>{throw Error('no network');}});
 const res=await h(new Request('https://x/voice-request',{method:'POST',headers:{'content-type':'application/json','x-sarberki-voice-key':'k'.repeat(40)},
  body:JSON.stringify({args:{action:'callback',caller_messages:['Munkatársat kérek.','Igen, kérem.'],conversation_id:'conv_test_cb03'}})}));
 assert.equal(res.status,503);assert.equal((await res.json()).error,'STAFF_TRANSFER_DISABLED');
});
