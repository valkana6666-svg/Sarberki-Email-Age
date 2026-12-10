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
import {normalizeSpoken} from '../shared-core/voice-normalize.mjs';
import {fishingQuestion} from '../fishing-rules.mjs';
test('sound-alike cabin names go to the right cabin (owner 2026-12-10)',()=>{
 for(const [said,cabin] of [['a Dénusz-faházba hány fő fér el?','Deluxe'],['A Linux faház milyen?','Deluxe'],['A Linuxban hány fő fér?','Deluxe'],['A Csonádi faházat kérnénk','Családi'],
  ['a Csonádiba mennénk','Családi'],['Az Oszott apartman','Osztott'],['Fip faház','VIP'],['vipp faház','VIP'],['a családos faház','Családi']])assert.match(normalizeSpoken(said),new RegExp(cabin),said);
 for(const said of ['különböző faházakban','melyik faház','a csendes faház','a kisebb faház','a nagyobb faház','egy másik faház','a legjobb faház','Fip','a Deluxe-ba','A VIP-be'])
  assert.equal(normalizeSpoken(said),said,said);
});
test('phone: „other tickets” gives the short tickets not said yet, the passes only named; „igen” gives the passes',async()=>{
 const u=['Mennyibe kerül a horgásznapi jegy?','Van még másfajta horgászjegy is?','Igen, kérem.'];
 const a=await voiceTurn({utterances:u.slice(0,2)});
 assert.equal(a.source,'fishing_tickets');assert.match(a.reply,/tizenkét órás jegy.*heti jegy/);assert.doesNotMatch(a.reply,/huszonnégy órás jegy felnőtteknek|normál tóra is érvényes|Faházvendégeknek/);
 assert.match(a.reply,/Éves és féléves bérlet is van; ha kéri, elmondom az árukat\.$/);
 const b=await voiceTurn({utterances:u});assert.equal(b.source,'fishing_tickets');assert.match(b.reply,/éves bérlet felnőtteknek nyolcvanhat ezer/);
 assert.equal((await voiceTurn({utterances:['Igen, kérem.']})).source==='fishing_tickets',false);
 // The chat (no `told`) keeps the 12-08 rule: other tickets = the passes.
 assert.match(fishingQuestion('Van más horgászjegy is?','hu').answer,/éves bérlet/);
});
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
test('the separate 2-person cabin is known; its equipment is not invented (owner call 2026-12-10)',()=>{
 const ask=q=>createChatInquirySession({language:'hu'}).reply(q).text;
 assert.match(ask('A különálló két fős faház milyen felszereltségű?'),/földszintes, klimatizált.*összetolható egyszemélyes ágy.*pótágy.*Külön fürdőszobája.*hűtő, mikrohullámú sütő és kétzónás főzőlap.*saját stégje van, saját dézsája külön bérelhető/);
 assert.match(ask('Van stég a különálló háznál?'),/saját stégje van/);
 assert.match(ask('Van dézsa a különálló házhoz?'),/saját dézsa tartozik/);assert.match(ask('Van terasza a különálló háznak?'),/terasza van/);
 assert.match(ask('Milyen a különálló két fős ház?'),/földszintes.*kétszáz méterre.*összetolható.*televízió/);
 assert.match(ask('Milyen faházak vannak?'),/különálló két fős ház/);
 assert.match(ask('Klímás a különálló ház?'),/klimatizált/);
});
