// Owner's call 2026-12-08: „milyen horgászjegyeket lehet vásárolni?” got the SPAR supermarket line.
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn} from '../shared-core/voice-turn.mjs';

test('buying fishing tickets is a ticket question, buying food is a shop question',async()=>{
 const t=await voiceTurn({utterances:['Ööö, milyen horgászjegyeket lehet vásárolni?'],language:'hu'});
 assert.equal(t.source,'fishing_tickets');assert.doesNotMatch(t.reply,/SPAR/);
 for(const q of ['Hol lehet élelmiszert vásárolni?','Van bolt a közelben?'])assert.match((await voiceTurn({utterances:[q],language:'hu'})).reply,/SPAR/,q);
});
