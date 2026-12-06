// Calls 2026-12-06 14:13/14:19 (a second caller, fictional wording here): a verb between the two dates was not read
// („február 10-étől mennénk február 14-éig”), and „egy kérdésemre … Dézsa jár a házhoz, vagy külön van?” was noted as a
// tub wish („kér” in „kérdésemre”) instead of being answered.
import test from 'node:test';
import assert from 'node:assert/strict';
import {dateRangeFromText} from '../sarberki-core.mjs';
import {isTubRequest,isTubQuestion} from '../shared-core/voice-tub.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';

const now=new Date('2026-12-06T12:00:00Z');
const range=s=>{const r=dateRangeFromText(s,now);return r&&[r.arrival,r.departure];};
test('one or two words between the dates when the second ends in -ig; a month name is never a filler word',()=>{
 assert.deepEqual(range('Ööö, február 10-étől mennénk február 14-éig négyen.'),['2027-02-10','2027-02-14']);
 assert.deepEqual(range('Február 14-étől szeretnék február 18-ig foglalni négy felnőtt részére.'),['2027-02-14','2027-02-18']);
 assert.deepEqual(range('május 10-től szeretnénk jönni 14-ig'),['2027-05-10','2027-05-14']);
 assert.deepEqual(range('október 29-től november 3-ig'),['2027-10-29','2027-11-03']);
 assert.equal(range('május 10-től vagyunk 4 fő'),null,'no -ig: never a guessed departure');
});
test('a question about the tub is answered, a wish is noted',async()=>{
 const q='Rendben, viszont egy kérdésemre nem válaszoltál. Dézsa jár a házhoz, vagy a dézsa külön van?';
 assert.equal(isTubRequest(q),false);assert.equal(isTubQuestion(q),true);assert.equal(isTubQuestion('A dézsa benne van az árban?'),true);
 for(const w of ['Szeretnék dézsát is az első két napra.','Dézsát is kérünk.','Jár a házhoz dézsa? Mert akkor szeretnénk.'])assert.equal(isTubRequest(w),true,w);
 const r=await voiceTurn({utterances:['VIP faházat szeretnék február 10-től 14-éig, négy felnőtt.',q],clock:()=>now});
 assert.notEqual(r.source,'tub');assert.match(r.reply,/külön bérelhető/);assert.doesNotMatch(r.reply,/felírtam|felvettük/);
});
