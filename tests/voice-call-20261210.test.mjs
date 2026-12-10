import test from 'node:test';import assert from 'node:assert/strict';
import {voiceTurn,speakable} from '../shared-core/voice-turn.mjs';
// Owner's phone call 2026-12-10 (synthetic replay, no caller data).
test('a web address is never read out on the phone',()=>{
 const t=speakable('Etetőhajóval etetni igen. A teljes horgászati szabályzat: https://sarberkito.hu/sarberki-horgaszto-horgaszati-szabalyai/',450,'hu');
 assert.doesNotMatch(t,/https?:|\.hu\//);assert.match(t,/a Sárberki honlapján olvasható/);
 assert.match(speakable('Full fishing rules: https://sarberkito.hu/x/.',450,'en'),/on the Sárberki website\.$/);
});
test('a closing thank-you does not repeat the previous answer',async()=>{
 let asked=0;const assistFn=async()=>{asked++;return 'A VIP faház kétszintes, klimatizált.';};
 const r=await voiceTurn({utterances:['A VIP faház milyen felszereltségű?','Mik a horgászati szabályok?','Köszönöm.'],assistFn});
 assert.equal(r.source,'thanks');assert.equal(asked,0);assert.match(r.reply,/^Szívesen!/);
});
test('a real question after the thanks still gets an answer',async()=>{
 const r=await voiceTurn({utterances:['Köszönöm.','A VIP faház milyen felszereltségű?']});
 assert.notEqual(r.source,'thanks');
});
