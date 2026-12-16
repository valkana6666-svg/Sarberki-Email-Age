// Phone test 2026-12-16: „Az érkezés napja május 22-e, a távozás napja május 28-a. Négy felnőtt…” was not read as a
// stay; the caller was asked again for the dates and hung up. Labelled spoken dates with month names are now read.
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
const clock=()=>new Date('2026-12-16T14:20:00Z');
const facts=async s=>(await voiceTurn({utterances:[s],clock,offerFn:async()=>({ok:true,reply:'x'})})).facts;
test('labelled spoken dates (érkezés … távozás …) with month names and suffixes',async()=>{
 for(const s of ['Az érkezés napja május 22-e, a távozás napja május 28-a. Négy felnőtt érkezne, gyerek nélkül.',
  'Érkezés május 22, távozás május 28, négy felnőtt.','Az érkezés napja május 22., a távozás napja május 28. Négy felnőtt.',
  'Május 22-e és május 28-a között, négy felnőtt.']){
  const f=await facts(s);assert.equal(f.arrival,'2027-05-22',s);assert.equal(f.departure,'2027-05-28',s);assert.equal(f.adults,4,s);}
 const x=await facts('Az érkezés napja június 30-a, a távozás napja július 3-a, két felnőtt.');
 assert.equal(x.arrival,'2027-06-30');assert.equal(x.departure,'2027-07-03');
});
test('only one label is not a stay (no guessing)',async()=>{
 const f=await facts('Az érkezés napja május 22-e, négy felnőtt.');assert.equal(f.departure,null);
});
