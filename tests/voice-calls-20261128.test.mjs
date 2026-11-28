// Owner 2026-11-28 („tanítgatni kellene”) – from the TEST agent's own calls of 11-27/28.
import test from 'node:test';import assert from 'node:assert/strict';
import {voiceFacts,speakable} from '../shared-core/voice-turn.mjs';
const clock=()=>new Date('2026-11-27T16:00:00Z');
test('„április 6-tól 10-ig” (month starting with an accented letter) is understood – also „ápr.” and „április 6. és 10. között”',()=>{
 for(const t of ['Deluxe április 6-tól 10-ig két felnőtt','Deluxe április 6-tól április 10-ig két felnőtt','Deluxe ápr. 6-tól 10-ig két felnőtt','Deluxe április 6. és 10. között két felnőtt'])
  assert.deepEqual(voiceFacts([t],{clock}).facts,{arrival:'2027-04-06',departure:'2027-04-10',adults:2,children:0,cabin:'deluxe'},t);
 assert.equal(voiceFacts(['Deluxe március 6-tól 10-ig két felnőtt'],{clock}).facts.arrival,'2027-03-06');
});
test('ticket prices with a thousands space („7 500”, „11 250”) are spoken as words, years stay',()=>{
 const s=speakable('felnőtteknek 7 500, a heti jegy 32 500, rekord 11 250 forint, 2027. március 4. és 30000 forint, 2 500.');
 assert.match(s,/hétezer-ötszáz.*harminckétezer-ötszáz.*tizenegyezer-kétszázötven forint/);assert.doesNotMatch(s,/\d/);assert.match(s,/kétezer-huszonhét március negyedike/);
});
