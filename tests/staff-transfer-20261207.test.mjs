// Owner 2026-12-07: keypad 0 or a spoken request → staff transfer 08:00–20:00 Budapest time, a call-back offer outside;
// the server decides the hours; OFF unless STAFF_TRANSFER=test-only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {isStaffRequest,withinStaffHours,staffAnswer} from '../shared-core/staff-transfer.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';

// 2026-12-07 is winter time (UTC+1): 07:59 Budapest = 06:59Z.
const at=hm=>new Date(`2026-12-07T${hm}:00+01:00`);
test('hours: 07:59 no, 08:00 yes, 19:59 yes, 20:00 no (also in summer time)',()=>{
 assert.equal(withinStaffHours(at('07:59')),false);assert.equal(withinStaffHours(at('08:00')),true);
 assert.equal(withinStaffHours(at('19:59')),true);assert.equal(withinStaffHours(at('20:00')),false);
 assert.equal(withinStaffHours(new Date('2027-07-01T06:00:00Z')),true,'08:00 CEST');assert.equal(withinStaffHours(new Date('2027-07-01T05:59:00Z')),false);
});
test('requests: keypad 0 and words in HU/DE/EN/SI; a question about the staff or a date with 0 is not one',()=>{
 for(const s of ['0-s gomb','DTMF: 0','Munkatárssal szeretnék beszélni.','Kapcsolja a munkatársát!','Élő embert kérek.','Can I speak to a real person?','Ich möchte mit einem Mitarbeiter sprechen.','Želim govoriti s človekom.'])assert.equal(isStaffRequest(s),true,s);
 for(const s of ['Mikor küldi a munkatársuk a levelet?','Május 10-től 14-ig.','Két felnőtt, 0 gyerek.','Van klíma?','Nulla.','0'])assert.equal(isStaffRequest(s),false,s);
});
test('answer: transfer in hours, call-back offer outside; off by default in the voice turn',async()=>{
 assert.deepEqual(staffAnswer('hu',at('10:00')),{reply:'Kapcsolom a munkatársunkat, kérem, tartsa a vonalat.',transfer:true,callbackOffer:false});
 const late=staffAnswer('hu',at('21:30'));assert.equal(late.transfer,false);assert.match(late.reply,/reggel 8 és este 8 között.*visszahívást\?$/);
 const on=await voiceTurn({utterances:['Munkatárssal szeretnék beszélni.'],clock:()=>at('09:00'),staffTransfer:true});assert.equal(on.source,'staff_transfer');assert.equal(on.transfer,true);
 const night=await voiceTurn({utterances:['0-s gomb'],clock:()=>at('22:00'),staffTransfer:true});assert.equal(night.source,'staff_after_hours');assert.equal(night.transfer,false);
 const off=await voiceTurn({utterances:['Munkatárssal szeretnék beszélni.'],clock:()=>at('09:00')});assert.notEqual(off.source,'staff_transfer');
});
