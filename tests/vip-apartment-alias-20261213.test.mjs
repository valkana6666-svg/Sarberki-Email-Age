// Owner 2026-12-13: „azt a VIP apartmant is VIP faháznak értse” – chat, phone and e-mail read it as the VIP cabin.
import test from 'node:test';import assert from 'node:assert/strict';
import {vipApartmentAsCabin} from '../business/sarberki/cabin-aliases.mjs';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
import {normalizeInquiryInput} from '../intake-normalize.mjs';
test('the words',()=>{
 for(const [a,b] of [['VIP apartman','VIP faház'],['a VIP apartmanban','a VIP faházban'],['VIP apartmant kérünk','VIP faházat kérünk'],['vip-apartmanra','vip faházra'],
  ['Wie ist das VIP-Apartment?','Wie ist das VIP-Haus?'],['the VIP apartment','the VIP cabin'],['VIP apartmaju','VIP hiški'],['Családi apartman','Családi faház'],['a családi apartmanban','a családi faházban'],['Deluxe apartmant','Deluxe faházat'],['különálló apartman','különálló faház'],['das Familien-Apartment','das Familienhaus'],['Wie ist das Deluxe-Apartment?','Wie ist das Deluxe-Haus?'],['a family apartment','a family cabin'],['Deluxe apartma','Deluxe hiška'],['družinski apartma','družinska hiška'],['osztott apartman','osztott apartman'],['4 fős apartman','4 fős apartman']])assert.equal(vipApartmentAsCabin(a),b,a);
});
test('Családi / Deluxe apartman: the cabin in chat and on the phone',async()=>{
 const a=createChatInquirySession().reply('Hány fő fér el a családi apartmanban?');assert.match(a.text,/Családi faház legfeljebb 8/);assert.doesNotMatch(a.text,/osztott/i);
 const p=await voiceTurn({utterances:['Mennyibe kerül a Deluxe apartman?'],assistFn:async()=>'x'});assert.match(p.reply,/^A Deluxe faház alapára/);
 const c=createChatInquirySession();c.reply('Családi apartmant szeretnénk 2027. július 10-től 13-ig 4 főre');assert.equal(c.snapshot().cabin,'Családi');
});
test('chat, phone and e-mail: the VIP cabin, no split-house extras',async()=>{
 const s=createChatInquirySession();const r=s.reply('Hány fő fér el a VIP apartmanban?');assert.match(r.text,/VIP faház legfeljebb 7/);assert.doesNotMatch(r.text,/osztott/i);
 const p=await voiceTurn({utterances:['Mennyibe kerül a VIP apartman?'],assistFn:async()=>'x'});assert.match(p.reply,/^A VIP faház alapára/);
 const c=createChatInquirySession();c.reply('VIP apartmant szeretnénk 2027. július 10-től 13-ig 4 főre');assert.equal(c.snapshot().cabin,'VIP');
 assert.equal(normalizeInquiryInput({sourceChannel:'gmail',rawText:'Szabad a VIP apartman 2027. július 10-től 13-ig 4 főre?'}).normalized.cabin,'VIP','e-mail');
});
