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
// Owner's call 2026-12-13: the agent sent a stale caller list; the platform history is the source.
import {callerUtterances} from '../shared-core/voice-turn.mjs';
test('the platform history wins over a stale caller list; the newest sentence is never lost',async()=>{
 const said=['Hol található a különálló faház?','Milyen felszerelés van a különálló faháznak?','A Deluxe faháznak milyen felszereltsége van?','Deluxe faházban van mikrohullámú sütő?'];
 const hist=n=>JSON.stringify({'x-elevenlabs-history':true,entries:said.slice(0,n).flatMap(m=>[{role:'agent',message:'…'},{role:'user',message:m}])});
 assert.deepEqual(callerUtterances({caller_messages:[said[0],said[1]+','],conversation_history:hist(4)}),said,'stale list');
 assert.deepEqual(callerUtterances({caller_messages:said,conversation_history:hist(3)}),said,'history one behind: the newest from the list');
 assert.deepEqual(callerUtterances({caller_messages:said}),said,'no history');
 assert.deepEqual(callerUtterances({caller_messages:said,conversation_history:'nonsense'}),said);
 const r=await voiceTurn({utterances:callerUtterances({caller_messages:[said[0],said[1]],conversation_history:hist(4)})});
 assert.match(r.reply,/Deluxe faházban van mikrohullámú sütő/);
});
test('„mikor hullámos utca” is the microwave',()=>{
 assert.equal(normalizeSpoken('Mikor hullámos utca van?'),'mikrohullámú sütő van?');
 assert.equal(normalizeSpoken('Mikor érkezhetünk?'),'Mikor érkezhetünk?');
});
import {guestFactAnswers,guestFact} from '../business/sarberki/guest-facts.mjs';
test('„Hol helyezkednek el a tóparton a Deluxe faházak?” gives the Deluxe place in the row and the lakeshore',()=>{
 const a=guestFactAnswers('Hol helyezkednek el a tóparton a Deluxe faházak?','hu');
 assert.ok(a.includes(guestFact('layout_deluxe','hu')));assert.ok(a.includes(guestFact('lakeDistance','hu')));
 assert.deepEqual(guestFactAnswers('Milyen messze van a Deluxe faház a tótól?','hu'),[guestFact('lakeDistance','hu')]);
});

// Owner's test call 2026-12-14.
test('call 12-14: a location question after the microwave question is answered alone',async()=>{
 const {voiceTurn}=await import('../shared-core/voice-turn.mjs');
 const r=await voiceTurn({utterances:['Hány fős a VIP faház?','Van benne mikrohullámú sütő?','Hogy helyezkednek el a házak? Milyen messze vannak a tótól?']});
 assert.doesNotMatch(r.reply,/mikrohullám/);assert.match(r.reply,/tóparton/);
});
test('call 12-14: „nem szeretnék foglalni mégsem” is a polite goodbye, never a booking',async()=>{
 const {voiceTurn}=await import('../shared-core/voice-turn.mjs');
 const stay='Szeretnék egy Deluxe faházat bérelni 2027. június 10-től 13-ig, két felnőtt részére.';
 const offerFn=async()=>({status:'AVAILABLE',total:192300,deposit:94500,text:'x'});
 const no=await voiceTurn({utterances:[stay,'Köszönöm szépen! Csak információ érdekelt. Igen, igen! Ööö, nem, nem, nem szeretnék foglalni mégsem.'],offerFn});
 assert.equal(no.source,'decline');assert.match(no.reply,/köszönjük az érdeklődést/);
 assert.equal((await voiceTurn({utterances:[stay,'Igen, szeretném lefoglalni.'],offerFn})).source,'accept');
 assert.equal((await voiceTurn({utterances:[stay,'Nem kérünk dézsát, csak a házat foglalnánk le.'],offerFn})).source,'accept');
});
test('call 12-14: „harmincháromkor” = hajnali háromkor, and a late arrival goes to the model',async()=>{
 const {normalizeSpoken}=await import('../shared-core/voice-normalize.mjs');
 const {voiceTurn}=await import('../shared-core/voice-turn.mjs');
 assert.match(normalizeSpoken('Harmincháromkor érkeznénk, az gond?'),/hajnali háromkor érkeznénk/);
 let asked=null;const assistFn=async({message})=>{asked=message;return 'Igen, előzetes jelzéssel.';};
 const r=await voiceTurn({utterances:['Harmincháromkor érkeznénk, az gond?'],assistFn});
 assert.equal(r.source,'assist');assert.match(asked,/hajnali háromkor/);
 asked=null;assert.equal((await voiceTurn({utterances:['Mikor lehet érkezni?'],assistFn})).source,'engine');assert.equal(asked,null);
});
