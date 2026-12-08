// Owner 2026-12-08: „Minden faházhoz tartozik klíma. Ennyi, semmi több.”, „az összes házhoz tartozik stég”, and the
// Deluxe cabin has a four-zone hob, not a ceramic one.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinFactAnswers,allCabinFactTexts} from '../business/sarberki/cabin-descriptions.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';

test('every cabin: air conditioning and jetty get one short yes',async()=>{
 for(const q of ['Minden faházhoz tartozik klíma?','Van klíma a faházakban?'])assert.deepEqual(cabinFactAnswers(q,'hu').lines,['Igen, minden faházhoz tartozik klíma.'],q);
 for(const q of ['Minden faházhoz tartozik stég?','Az összes házhoz tartozik stég?'])assert.deepEqual(cabinFactAnswers(q,'hu').lines,['Igen, minden faházhoz tartozik stég.'],q);
 assert.equal((await voiceTurn({utterances:['Minden faházhoz tartozik stég?'],language:'hu'})).reply,'Igen, minden faházhoz tartozik stég.');
 assert.equal((await voiceTurn({utterances:['Van klíma a faházakban?'],language:'hu'})).reply,'Igen, minden faházhoz tartozik klíma.');
});

test('Deluxe: four-zone hob, never ceramic',()=>{
 assert.match(cabinFactAnswers('Milyen főzőlap van a Deluxe faházban?','hu').lines[0],/négyzónás főzőlap/);
 const deluxe=[...allCabinFactTexts()].filter(l=>/Deluxe/.test(l));
 for(const l of deluxe)assert.doesNotMatch(l,/kerámia főzőlap|kerámia főzőlappal|ceramic hob|Ceranfeld(?!\))|keramičn\S* kuhaln/,l);
 assert.ok(deluxe.some(l=>/four-zone hob/.test(l)));
});
