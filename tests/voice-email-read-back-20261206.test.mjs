// Owner's call 2026-12-06 13:38: after the booking was saved, „Még egyszer olvasd vissza az e-mail címet.” was answered
// with the guest-house address. The caller's OWN dictated address is read back (digits one by one); never ours.
// Same call: „De a Lux faházhoz tartozik klíma?” = Deluxe. Owner 12-06: the Family introduction names its own jetty.
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn,dictatedEmail} from '../shared-core/voice-turn.mjs';
import {cabinFactAnswers,cabinsIn} from '../business/sarberki/cabin-descriptions.mjs';

const clock=()=>new Date('2026-12-06T13:40:00Z');
const B=['Szeretnék foglalni egy Deluxe faházat április 22-től április 25-éig, négy felnőtt részére, gyerek nélkül.','Igen, szeretném lefoglalni.'];
const turn=u=>voiceTurn({utterances:[...B,...u],clock,intake:true});

test('read back after the save: the dictated address, never info@',async()=>{
 const r=await turn(['Teszt Pista a név. Az e-mail cím pedig teszt6666@example.test.','Igen, jól értetted és rögzítheted.','Még egyszer olvasd vissza az e-mail címet.']);
 assert.equal(r.source,'email_read_back');assert.equal(r.reply,'Az Ön által megadott e-mail-cím: teszt hat hat hat hat kukac example pont test. Betűzve: Té. E. Es. Zé. Té. Hat. Hat. Hat. Hat. Kukac example pont test. Jól értettem?');
 assert.doesNotMatch(r.reply,/info|sarberkito/);
});
test('spoken address (kukac/pont) and other wordings; the latest dictation wins',async()=>{
 assert.match((await turn(['Teszt Elek vagyok, az e-mail-címem kovacs pont anna kukac gmail pont com.','Mi is volt az e-mail címem?'])).reply,/Ká\. O\. Vé\. A\. Cé\. Es\. Pont\. A\. En\. En\. A\. Kukac gmail pont com\. Jól értettem\?$/);
 assert.equal(dictatedEmail(['e-mail: elso kukac example pont test','javítom, az e-mail-cím masodik kukac example pont test']),'masodik@example.test');
 assert.equal(dictatedEmail(['Teszt Elek a név, minden rendben.']),null);
});
test('no address yet → asked for it; a question about OUR address is not a read-back',async()=>{
 assert.match((await turn(['Még egyszer olvasd vissza az e-mail címet.'])).reply,/^Még nem adott meg e-mail-címet/);
 assert.notEqual((await turn(['Teszt Elek, e-mail kitalalt kukac example pont test','Mi az e-mail címetek?'])).source,'email_read_back');
});
test('„De a Lux” / „de luxe” = Deluxe; the Family introduction names the own jetty (HU/DE/EN/SI)',()=>{
 assert.deepEqual(cabinsIn('De a Lux faházhoz tartozik klíma?'),['deluxe']);assert.deepEqual(cabinsIn('a de luxe házban'),['deluxe']);
 assert.deepEqual(cabinFactAnswers('De a Lux faházhoz tartozik klíma?','hu').lines,['A Deluxe faház klimatizált.']);
 for(const [q,l,re] of [['Milyen a családi faház?','hu',/Saját stégje van/],['Wie ist das Familienhaus?','de',/eigenen Steg/],['What is the family cabin like?','en',/own jetty/],['Kakšna je družinska hiška?','si',/lasten pomol/]])
  assert.match(cabinFactAnswers(q,l).lines[0]||'',re,q);
});

// Owner 2026-12-06 („legyen csak a javított ház”): a self-correction answers only the cabin named after it.
test('self-correction: only the corrected cabin; „illetve” (= and) keeps both',async()=>{
 const q='Milyen elosztása van a családi faháznak? Olyan, ami a csa-- ööö, bocsánat, milyen elosztása van az osztott faháznak?';
 const r=await voiceTurn({utterances:[q],clock});assert.match(r.reply,/^Az A és a B egység lent van/);assert.doesNotMatch(r.reply,/Családi/);
 assert.deepEqual(cabinFactAnswers('Nem a VIP, hanem a Deluxe faházban van mosogatógép?','hu').lines,['A Deluxe faházban nincs mosogatógép, mosogatógép csak a VIP faházban van.']);
 assert.deepEqual(cabinFactAnswers('Is there a dishwasher in the family cabin, sorry, I mean the VIP cabin?','en').lines,['The VIP cabin has a dishwasher.']);
 assert.equal(cabinFactAnswers('Van klíma a VIP-ben, illetve a családi faházban?','hu').lines.length,2);
 assert.equal(cabinFactAnswers('Elnézést, a VIP faházban van klíma?','hu').lines[0],'A VIP faház klimatizált.');
});
