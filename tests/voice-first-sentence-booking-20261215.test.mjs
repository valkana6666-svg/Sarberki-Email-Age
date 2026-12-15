// Owner's call 2026-12-15: the request and „foglalni szeretnék” came in the first sentence; the assistant went straight
// to the deposit without saying that the cabin is free and what it costs. Synthetic only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn} from '../shared-core/voice-turn.mjs';

const clock=()=>new Date('2026-12-15T19:00:00Z');
const offerFn=async({facts})=>({status:'AVAILABLE',total:258600,deposit:126000,depositPct:50,arrival:facts.arrival,cabin:facts.cabin,
 text:'Jó hír: 2027.05.12. – 2027.05.16. között (4 éj, 4 fő) a kért háztípusban (VIP) jelenleg van szabad hely.\nÁr: 258 600 Ft (szállás 252 000 Ft + IFA 6 600 Ft).\nFoglaló: 50%.'});
const FIRST='Jó napot kívánok! Foglalni szeretnék egy ööö, VIP faházat, kétezer-huszonhét május tizenkettedikétől tizenhatodikáig, három felnőtt részére, egy gyerekkel. A gyerek hat éves.';
test('the first sentence passed twice is one sentence: the offer (free + total) is said, not the deposit',async()=>{
 const r=await voiceTurn({utterances:[FIRST,FIRST],clock,offerFn,intake:true});
 assert.equal(r.source,'offer',r.reply);assert.match(r.reply,/szabad hely/);assert.match(r.reply,/kétszázötvennyolc ezer hatszáz forint/);assert.doesNotMatch(r.reply,/Foglalóként/);
 const again=await voiceTurn({utterances:[FIRST,FIRST,'Igen, lefoglalom.'],clock,offerFn,intake:true});
 assert.equal(again.source,'accept_email');assert.doesNotMatch(again.reply,/szabad hely/,'the offer is not repeated');
});
test('after an offer was already said, acceptance does not repeat it',async()=>{
 const r=await voiceTurn({utterances:['VIP faházat szeretnék 2027. május 12-től 16-ig, három felnőtt és egy hatéves gyerek.','Igen, lefoglalom.'],clock,offerFn,intake:true});
 assert.equal(r.source,'accept_email');assert.doesNotMatch(r.reply,/szabad hely/);assert.match(r.reply,/Foglalóként/);
});
