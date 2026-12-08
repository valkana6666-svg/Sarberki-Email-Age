// Owner's call 2026-12-08: the agent sent the first booking consent as add_hot_tub (tub talked about before the booking),
// so nothing was booked. A consented add_hot_tub with a name whose note finds no booking goes on to the booking path.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createVoiceRequestHandler} from '../netlify/functions/voice-request.mjs';

const KEY='k'.repeat(40);
const ON={VOICE_INTAKE:'test-only',VOICE_TURN:'test-only',INTAKE_ENABLED:'test-only',SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',VOICE_TURN_KEY:KEY};
const req=b=>new Request('https://x.test/.netlify/functions/voice-request',{method:'POST',headers:{'content-type':'application/json','x-sarberki-voice-key':KEY},body:JSON.stringify(b)});
const CALL=['Van-e szabad hely 2027. március 4-től 8-ig?','Három felnőtt, gyerek nélkül.','Deluxe faházat szeretnék.','Dézsa is érdekelne.','Az első két napra szeretnék.'];
const noNet=async()=>{throw Error('no network');};

test('consented first add_hot_tub with a name → the booking path (here: SETUP_REQUIRED, since no intake account is set)',async()=>{
 const h=createVoiceRequestHandler({env:ON,fetchImpl:noNet});
 const r=await h(req({caller_messages:CALL,action:'add_hot_tub',consent:true,preview:false,name:'Teszt Elek',email:'teszt kukac example pont test'}));
 assert.equal(r.status,503);assert.equal((await r.json()).error,'SETUP_REQUIRED');
});

test('without consent or name it stays the tub note answer (nothing booked)',async()=>{
 const h=createVoiceRequestHandler({env:ON,fetchImpl:noNet});
 for(const args of [{action:'add_hot_tub',email:'teszt kukac example pont test'},{action:'add_hot_tub',consent:true,email:'teszt kukac example pont test'}]){
  const r=await h(req({caller_messages:CALL,...args}));
  assert.equal(r.status,200);assert.equal((await r.json()).status,'TUB_NOT_SAVED');
 }
});
