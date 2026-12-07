// Owner 2026-12-07: „mi a / mi az a / mitől / miért / mi az, hogy / mit jelent / mit tud / miért hívják … VIP / Deluxe /
// osztott / családi faház” – every such question gets that cabin's introduction (phone, without the language model).
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
import {cabinFactAnswers} from '../business/sarberki/cabin-descriptions.mjs';

const cab={VIP:'A VIP faház',Deluxe:'A Deluxe faház',osztott:'Az osztott faház',családi:'A Családi faház'};
const forms=n=>[`Mi a ${n} faház?`,`Mi az a ${n} faház?`,`Mitől ${n} a ${n} faház?`,`Mitől ${n} faház?`,`Miért ${n} a faház?`,`Miért ${n} faház?`,`Miért ${n} a ${n} faház?`,
 `Mi az, hogy ${n} faház?`,`Milyen a ${n} faház?`,`Mit jelent a ${n} faház?`,`Mit tud a ${n} faház?`,`Mi az a ${n}?`,`Miért hívják ${n} faháznak?`,`Mesélne a ${n} faházról?`,`Miben más a ${n} faház?`];
test('every „what / why / what makes” form, with or without the question mark, lower case too → the introduction',async()=>{
 for(const [n,start] of Object.entries(cab))for(const q of forms(n))for(const qq of [q,q.toLowerCase(),q.replace('?','')]){
  const r=await voiceTurn({utterances:[qq],clock:()=>new Date('2026-12-07T10:00:00Z')});assert.ok(String(r.reply).startsWith(start),qq+' → '+String(r.reply).slice(0,60));}
});
test('a concrete question stays concrete (price, capacity, layout, one feature)',()=>{
 assert.equal(cabinFactAnswers('Mi a VIP faház ára?','hu').lines.length,0);
 assert.equal(cabinFactAnswers('Hány fő fér el a családi faházban?','hu').lines.length,0);
 assert.deepEqual(cabinFactAnswers('Van mosógép a Deluxe faházban?','hu').lines,['A Deluxe faházban nincs mosógép (mosógép csak a VIP faházban van); egyedi kérésre a saját mosodánkban mosni tudunk.']);
 assert.match(cabinFactAnswers('Mi van lent az osztott faházban?','hu').lines[0]||'',/^Az A és a B egység lent van/);
});
