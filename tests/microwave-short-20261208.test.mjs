// Owner 2026-12-08: „Minden faházba van mikrohullámú sütő?” got every cabin's whole kitchen list; the answer is a short yes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinFactAnswers} from '../business/sarberki/cabin-descriptions.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';

test('microwave in every cabin: one short yes, no kitchen lists',async()=>{
 assert.deepEqual(cabinFactAnswers('Minden faházba van mikrohullámú sütő?','hu').lines,['Igen, minden faházunkban van mikrohullámú sütő, az osztott faház mindhárom egységében is.']);
 assert.deepEqual(cabinFactAnswers('Van mikró a VIP faházban?','hu').lines,['Igen, a VIP faházban van mikrohullámú sütő.']);
 assert.match(cabinFactAnswers('Do all cabins have a microwave?','en').lines[0],/^Yes, all our cabins have a microwave/);
 const r=await voiceTurn({utterances:['Ööö, meg szeretném kérdezni, hogy minden faházhoz tartozik klíma?','Minden faházba van mikrohullámú sütő?'],language:'hu'});
 assert.equal(r.reply,'Igen, minden faházunkban van mikrohullámú sütő, az osztott faház mindhárom egységében is.');
});

test('a kitchen question still gets the kitchen description',()=>{
 assert.match(cabinFactAnswers('Milyen a konyha a Családi faházban?','hu').lines[0],/hűtő, mikrohullámú sütő és kétzónás kerámia főzőlap/);
});

test('owner 2026-12-08: the VIP cabin has a microwave too – its kitchen and introduction say so (all languages)',async()=>{
 const {allCabinFactTexts}=await import('../business/sarberki/cabin-descriptions.mjs');
 const vip=[...allCabinFactTexts()].filter(l=>/VIP/.test(l)&&/konyh|Küche|kitchen|kuhinj/i.test(l));
 for(const re of [/VIP[^']*mikrohullámú sütő/,/VIP[^']*Mikrowelle/,/VIP[^']*microwave/,/VIP[^']*mikrovalovn/])assert.ok(vip.filter(l=>re.test(l)).length>=2,String(re));
});
test('German plural "in den Hütten" gets the short all-cabins microwave answer (owner 2026-12-09)',()=>{
 assert.deepEqual(cabinFactAnswers('Gibt es eine Mikrowelle in den Hütten?','de').lines,['Ja, in allen unseren Häusern gibt es eine Mikrowelle, auch in allen drei Einheiten des geteilten Hauses.']);
 assert.deepEqual(cabinFactAnswers('Haben die Häuser eine Mikrowelle?','de').lines,['Ja, in allen unseren Häusern gibt es eine Mikrowelle, auch in allen drei Einheiten des geteilten Hauses.']);
 assert.notDeepEqual(cabinFactAnswers('Gibt es Kühlschrank und Mikrowelle in den Hütten?','de').lines,['Ja, in allen unseren Häusern gibt es eine Mikrowelle, auch in allen drei Einheiten des geteilten Hauses.']);
});
