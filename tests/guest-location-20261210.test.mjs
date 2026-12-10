import test from 'node:test';import assert from 'node:assert/strict';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
// Owner 2026-12-10: reception, cabin layout, lake distance (phone and chat, same facts).
const say=async q=>(await voiceTurn({utterances:[q]})).reply;
test('reception: 24 hours, recognised as porta / recepció',async()=>{
 for(const q of ['Portaszolgálat van?','Van recepció?','Van portás éjszaka?'])assert.equal(await say(q),'Igen, huszonnégy órás recepció van.',q);
});
test('layout: the whole row for a general question, the group for a type question',async()=>{
 assert.match(await say('Milyen a faházak elhelyezkedése?'),/^A legelső faház a VIP faház, utána öt családi faház, majd négy osztott faház, végül négy Deluxe faház.*tizennégy faház.*kétszáz méterre/);
 assert.match(await say('Milyen a Deluxe faházak elhelyezkedése?'),/^A négy Deluxe faház egymás mellett helyezkedik el\. A családi faházak és az osztott faházak is egymás mellett vannak\.$/);
 assert.match(await say('Egymás mellett vannak a családi faházak?'),/^Az öt családi faház egymás mellett/);
 assert.match(await say('Hol van a különálló két fős ház?'),/^A különálló két fős ház a többi faháztól külön, körülbelül kétszáz méterre áll\.$/);
});
test('lake distance: right on the shore, a footpath between; the separate cabin is open',async()=>{
 for(const q of ['Milyen messze van a tópart?','Milyen messze vannak a házak a tótól?','Közel van a ház a vízhez?'])
  assert.equal(await say(q),'A faházak közvetlenül a tóparton vannak, csak egy sétálóút választja el őket a tóparttól.',q);
 assert.match(await say('Milyen messze van a különálló ház a tótól?'),/a tótól körülbelül ötven méterre/);
 assert.match(createChatInquirySession({language:'en'}).reply('How far are the cabins from the lake?').text,/right on the lakeshore/);
});
test('no layout line for a booking wish or a fishing ticket question',async()=>{
 assert.doesNotMatch(await say('Két Deluxe faházat szeretnénk egymás mellett.'),/egymás mellett helyezkedik/);
 assert.doesNotMatch(await say('Mennyibe kerül a napi jegy a tóra?'),/tóparton/);
});
test('a description question never gets the layout (owner 2026-12-10)',async()=>{
 for(const q of ['Milyen faház a Deluxe ház?','Milyen faház az osztott faház?','Milyen a Deluxe faház?','Milyen az osztott faház?','Milyen a családi faház?','Milyen a VIP faház?','Mi az az osztott faház?','Hol van a Deluxe faház fürdőszobája?','Hány fős a Deluxe?'])
  assert.doesNotMatch(await say(q),/egymás mellett|legelső faház|tóparton/,q);
 assert.match(await say('Hol vannak a Deluxe faházak?'),/^A négy Deluxe faház egymás mellett/);
});
test('campsite: description offers the fees; a price question or „igen” gets the 2027 base fees (owner 2026-12-10)',async()=>{
 assert.match(await say('Van kemping?'),/2027-től.*márciustól novemberig.*tíz méterre.*két ezer száz forintért.*Ha kéri, elmondom a díjakat\.$/);
 const fees=/^A kemping alapdíjai 2027-ben, naponta: személyenként ezernyolcszázötven forint; sátor, lakókocsi, autó vagy motor két ezer kétszáz forint; lakóautó három ezer hatszáz forint; áram két ezer hatszáz forint; kutya két ezer száz forint\. Az idegenforgalmi adó nincs benne\.$/;
 assert.match(await say('Mennyibe kerül a kemping?'),fees);
 const y=await voiceTurn({utterances:['Van kemping?','Igen, kérem.']});assert.equal(y.source,'camping_prices');assert.match(y.reply,fees);
 assert.notEqual((await voiceTurn({utterances:['Van wifi?','Igen.']})).source,'camping_prices');
});
