// Owner's phone call 2026-12-06 13:34 (cabin information): „A Deluxe faháznak milyen felszereltsége van?” gets the Deluxe
// introduction; „Minden házhoz tartozik klíma?” gets every cabin (not a bare „Van klíma.”); the short follow-up
// „Minden faházhoz?” keeps the asked feature instead of repeating the last cabin's whole description.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinFactAnswers,allCabinsFollowUp} from '../business/sarberki/cabin-descriptions.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';

const clock=()=>new Date('2026-12-06T13:34:00Z');
const turn=async u=>(await voiceTurn({utterances:u,clock})).reply;

test('equipment question with the cabin before „milyen” → that cabin\'s introduction',()=>{
 assert.match(cabinFactAnswers('Érdeklődni szeretnék, hogy a Deluxe faháznak milyen felszereltsége van.','hu').lines[0],/^A Deluxe faház új építésű/);
 assert.match(cabinFactAnswers('What equipment does the VIP cabin have?','en').lines[0],/^The VIP cabin/);
});
test('every cabin: AC in one sentence (HU/DE/EN/SI), machines say „only VIP”',()=>{
 for(const [q,l,re] of [['Minden házhoz tartozik klíma?','hu',/^Igen, minden faházhoz tartozik klíma\.$/],['Gibt es in allen Häusern eine Klimaanlage?','de',/zu jedem Haus gehört eine Klimaanlage/],
  ['Is there air conditioning in every cabin?','en',/every cabin has air conditioning/],['Ali imajo vse hiške klimo?','si',/vsaka hiška ima klimatsko napravo/]])assert.deepEqual(cabinFactAnswers(q,l).lines.length,1,q),assert.match(cabinFactAnswers(q,l).lines[0],re);
 assert.deepEqual(cabinFactAnswers('Mindegyik faházban van mosogatógép?','hu').lines,['Mosogatógép csak a VIP faházban van.']);
});
test('follow-up keeps the feature; no feature before → nothing to merge; a named cabin alone is not „every cabin”',()=>{
 assert.equal(allCabinsFollowUp('Minden házhoz tartozik klíma?','Minden faházhoz?'),'Minden házhoz tartozik klíma? Minden faházhoz?');
 assert.equal(allCabinsFollowUp('Mennyibe kerül?','Minden faházhoz?'),null);
 assert.equal(allCabinsFollowUp('Van klíma?','A VIP faházban?'),null);
});
test('the 13:34 call replayed: Deluxe intro, every cabin has AC, the follow-up keeps AC; the stay is not changed by it',async()=>{
 const U=['Érdeklődni szeretnék, hogy a Deluxe faháznak milyen felszereltsége van.','A családi faháznak milyen felszereltsége van?','A VIP faháznak milyen felszereltsége van?','Minden házhoz tartozik klíma?','Minden faházhoz?'];
 assert.match(await turn(U.slice(0,1)),/^A Deluxe faház új építésű/);
 assert.match(await turn(U.slice(0,4)),/^Igen, minden faházhoz tartozik klíma/);
 const f=await turn(U);assert.match(f,/^Igen, minden faházhoz tartozik klíma/);assert.doesNotMatch(f,/VIP faház kétszintes/);
 const r=await voiceTurn({utterances:['Május 25-től 30-ig családi faházat keresek négy felnőttre.','Van mosogatógép a VIP faházban?','És mindegyikben?'],clock});
 assert.equal(r.reply,'Mosogatógép csak a VIP faházban van.');assert.notEqual(r.facts?.cabin,'VIP');
});
