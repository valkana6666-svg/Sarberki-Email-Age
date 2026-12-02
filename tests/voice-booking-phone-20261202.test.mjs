// Owner's German test call 2026-12-02: „Ich möchte reservieren” read out the chat sentence („hier im Chat buchen”).
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
const CLOCK=()=>new Date('2026-12-02T12:00:00Z');
test('the booking answer on the phone names the phone, never the chat, in every language',async()=>{
 const cases={de:['Hallo, guten Tag!','Ich möchte reserviere.'],hu:['Jó napot!','Szeretnék foglalni.'],en:['Hello, good afternoon!','I would like to make a reservation, please.'],si:['Dober dan!','Rad bi rezerviral.']};
 for(const [lang,utterances] of Object.entries(cases)){
  const r=await voiceTurn({utterances,clock:CLOCK});
  assert.equal(r.language,lang,lang);
  assert.doesNotMatch(r.reply,/chat|klepet/i,lang+': '+r.reply);
  assert.match(r.reply,/telefon|phone/i,lang+': '+r.reply);
 }
});
