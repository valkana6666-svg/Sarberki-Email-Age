// Owner's test calls 2026-12-23 (fictional data): the small faults found in the transcripts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn,dictatedEmail} from '../shared-core/voice-turn.mjs';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
const clock=()=>new Date('2026-12-23T18:00:00Z');

test('an address said as „x@, kukac, gmail.com … az e-mail cím” is found and read back',async()=>{
 assert.equal(dictatedEmail(['Nagy Ottó, teszt6666@, kukac, example.test az e-mail cím.']),'teszt6666@example.test');
 assert.equal(dictatedEmail(['Nagy Ottó, anna, kukac, example.test az e-mail']),'anna@example.test');
 const r=await voiceTurn({utterances:['Nagy Ottó, teszt6666@, kukac, example.test az e-mail cím.','Még egyszer mondd el a e-mail címet!'],clock});
 assert.equal(r.source,'email_read_back');assert.match(r.reply,/kukac example pont test/);
});
test('„nem jönne gyermek, csak hat fő” drops the child and keeps the dates',()=>{
 const s=createChatInquirySession({clock});
 for(const u of ['Szeretnék foglalni egy Deluxe faházat november 12-től november 23-ig.','Hat felnőtt érkezne és egy gyermek.','Hat éves a gyermek.','Akkor nem szeretné-- de akkor nem jönne gyermek, csak hat fő. Hat felnőtt.'])s.reply(u);
 const sn=s.snapshot();assert.equal(sn.adults,6);assert.equal(sn.children,0);assert.equal(sn.dates.arrival,'2027-11-12');
});
test('per-night price for N adults in the cabin talked about; over the maximum: who fits',async()=>{
 const five=await voiceTurn({utterances:['A Deluxe faháznak milyen felszereltsége van?','Öt fő- öt főnek mennyibe kerül egy éjszaka?'],clock});
 assert.equal(five.source,'cabin_price');assert.match(five.reply,/Deluxe faház egy éjszakája öt felnőttre hetvenhárom ezer forint/);
 const many=await voiceTurn({utterances:['A Deluxe faház érdekelne.','Kilenc főnek mennyibe kerül egy éjszaka?'],clock});
 assert.notEqual(many.reply,undefined);
 const none=await voiceTurn({utterances:['Öt főnek mennyibe kerül egy éjszaka?'],clock});assert.notEqual(none.source,'cabin_price','no cabin named: not guessed');
});
test('a goodbye gets a goodbye; a plain greeting does not',async()=>{
 assert.equal((await voiceTurn({utterances:['Igen, foglalhatod.','Köszönöm, viszhall, szia!'],clock})).source,'goodbye');
 assert.equal((await voiceTurn({utterances:['Danke, auf Wiederhören!'],clock})).reply,'Vielen Dank für Ihren Anruf! Auf Wiederhören!');
 assert.notEqual((await voiceTurn({utterances:['Szia, szeretnék foglalni'],clock})).source,'goodbye');
});
test('the central car park by the lake entrance is named (owner 2026-12-23)',async()=>{
 const r=await voiceTurn({utterances:['Parkolás. Hogy lehet parkolni?','Van központi parkoló a tó területén kívül?'],clock});
 assert.match(r.reply,/csak a szállóvendégek hajthatnak be/);assert.match(r.reply,/központi parkolóban parkol, közvetlenül a tó bejárata mellett/); // owner 12-26 wording
});
test('firewood questions in many forms: yes, free with the hot tub (owner 2026-12-23); cabin heating is not firewood',async()=>{
 for(const q of ['Van tűzifa?','Van fűtőanyag a dézsához?','Mivel tudunk fűteni a dézsához?','Mivel tudunk tüzelni a dézsához?','Fát kell vinnünk?','Kapunk fát a dézsához?','Van tüzelő?','Fizetni kell a tűzifáért?']){
  const r=await voiceTurn({utterances:[q],clock});assert.match(r.reply,/^Igen, tűzifa van: a dézsához ingyenesen jár/,q);}
 assert.match((await voiceTurn({utterances:['Gibt es Brennholz für den Badezuber?'],clock})).reply,/^Ja, Brennholz gibt es/);
 assert.doesNotMatch((await voiceTurn({utterances:['Van fűtés a faházban?'],clock})).reply,/tűzifa/);
 assert.match((await voiceTurn({utterances:['Van törölköző a dézsához?'],clock})).reply,/törölközőt a dézsához külön nem adunk/);
});
test('the central car park is free',async()=>{
 assert.match((await voiceTurn({utterances:['Horgászni jönnék, hol tudok parkolni?'],clock})).reply,/közvetlenül a tó bejárata mellett; a parkolás ingyenes/);
});
import {voiceRequest,spellEmail,asksToSpellAgain} from '../shared-core/voice-request.mjs';
test('owner 2026-12-24: the address whole, then spelled one letter per short sentence',()=>{
 assert.equal(spellEmail('teszt66@example.test','hu'),'teszt hat hat kukac example pont test. Betűzve: Té. E. Es. Zé. Té. Hat. Hat. Kukac example pont test');
 assert.match(spellEmail('anna@example.test','en'),/^anna at example dot test\. Spelled: A\. N\. N\. A\. At example dot test$/);
});
test('owner 2026-12-24: „betűzd ki még egyszer” after the read-back spells again and never goes on',async()=>{
 for(const q of ['Betűzd ki még egyszer!','Mondd még egyszer!','Nem értettem, még egyszer.','Lassabban, kérem.']){
  const r=await voiceTurn({utterances:['Nagy Ottó, teszt66@example.test.',q],clock});
  assert.equal(r.source,'email_read_back',q);assert.match(r.reply,/Betűzve: Té\. E\. Es\. Zé\. Té\. Hat\. Hat\..*Jól értettem\?$/,q);}
 for(const q of ['Igen, foglalhatod.','Igen, jól értetted és rögzítheted.'])assert.equal(asksToSpellAgain(q),false,q);
 assert.equal(asksToSpellAgain('Igen, de betűzd ki még egyszer.'),true);
 let created=0;
 const r=await voiceRequest({utterances:['Deluxe faház 2027. június 10-től 13-ig, két felnőtt.','Igen.','Nagy Ottó, teszt66@example.test.','Betűzd ki még egyszer!'],email:'teszt66@example.test',name:'Nagy Ottó',consent:true,callerId:'+36300000001',language:'hu',clock,
  offerFn:async()=>({status:'AVAILABLE',total:100000}),createFn:async()=>{created++;return {caseId:'x'};}});
 assert.equal(r.status,'SPELL_AGAIN');assert.equal(created,0,'nothing saved');assert.match(r.reply,/Betűzve: Té\. E\./);
});
