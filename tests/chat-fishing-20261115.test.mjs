import test from 'node:test';
import assert from 'node:assert/strict';
import {chatbotReply} from '../chatbot-v1.mjs';

// Owner iPhone chat test 2026-11-15: fishing questions get the specific approved answer.
test('rules question: general conditions + minimum sizes + rules link',()=>{
 const r=chatbotReply({message:'Mik a horgászati szabályok?',language:'hu'});
 assert.equal(r.intent,'fishing');assert.match(r.reply,/szakáll nélküli/);assert.match(r.reply,/Minimum méretek: süllő 30 cm/);
 assert.match(r.reply,/sarberkito\.hu\/sarberki-horgaszto-horgaszati-szabalyai\//);
});
test('ticket and hook questions get their own answers',()=>{
 assert.match(chatbotReply({message:'Mennyibe kerül a horgászjegy?',language:'hu'}).reply,/Normál tó: 12 órás 5 000 \/ 2 500 Ft; 24 órás 7 500 \/ 3 750 Ft/);
 assert.match(chatbotReply({message:'Szakállas horgot lehet használni a horgászatnál?',language:'hu'}).reply,/^Szakállas horog nem használható/);
 assert.match(chatbotReply({message:'Was sind die Regeln zum Angeln?',language:'de'}).reply,/Mindestmaße/);
});

test('with the request form shown, the chat reply does not ask for a phone number again',async()=>{
 const {withoutPhoneQuestion}=await import('../sarberki-chatbot-project/chat-view.mjs');
 const text='Szállás\nX\n\nAz ajánlathoz még szükségünk van\nMegírna egy telefonszámot, amelyen elérhetjük?\n\nFoglalás állapota\nY';
 assert.equal(withoutPhoneQuestion(text,'hu'),'Szállás\nX\n\nFoglalás állapota\nY');
 const two='Az ajánlathoz még szükségünk van\nKérjük, írja meg, hány felnőtt érkezik.\nMegírna egy telefonszámot, amelyen elérhetjük?\n\nZ';
 assert.equal(withoutPhoneQuestion(two,'hu'),'Az ajánlathoz még szükségünk van\nKérjük, írja meg, hány felnőtt érkezik.\n\nZ');
});

test('ticket words without a fishing word still get the ticket prices (owner iPhone test 2026-11-15)',()=>{
 assert.match(chatbotReply({message:'Mik a napijegy árak?',language:'hu'}).reply,/24 órás 7 500 \/ 3 750 Ft/);
 assert.match(chatbotReply({message:'Mennyi a hetijegy?',language:'hu'}).reply,/heti 32 500/);
 assert.equal(chatbotReply({message:'Mi a wifi jelszó?',language:'hu'}).intent,'unknown');
});

test('question battery (owner 2026-11-15): the rule part never answers a hook question with ticket prices',async()=>{
 assert.match(chatbotReply({message:'Szakállas horog engedélyezett?',language:'hu'}).reply,/^Szakállas horog nem használható/);
 const {chatAssistKnowledge}=await import('../shared-core/chat-assist.mjs');const kb=chatAssistKnowledge();
 assert.match(kb,/Összesen 15 ház/);assert.match(kb,/Dézsa a következő háztípusoknál van, a ház mellett: VIP apartman, Családi faház, Deluxe faház, Különálló 2 fős faház\. Aki olyan házban lakik, amely mellett nincs dézsa \(például az osztott apartmanok\), egy másik háznál lévő szabad dézsát bérelhet/); // owner 2026-11-24
 assert.match(kb,/Rekord tavon: 12 órás jegy felnőtteknek 7 500 Ft, gyermekeknek 3 750 Ft/);assert.doesNotMatch(kb,/\b(?:7|8|9|10)\/[ABC]\b/,'no internal house numbers');
});
