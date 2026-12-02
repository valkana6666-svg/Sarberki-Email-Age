// Owner's phone test 2026-12-02: cabin questions after „Szeretnék foglalni” were answered with the date request.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
const CLOCK=()=>new Date('2026-12-02T12:00:00Z');
const OPEN='Szeretnék foglalni. Faházat.';
const chat=q=>{const c=createChatInquirySession({language:'hu',clock:CLOCK});c.reply(OPEN);return c.reply(q);};
const NOT_CHOICE=/A kért háztípus/;
test('capacity questions get the maximum, not the cabin choice',()=>{
 for(const [q,re] of [['Luxus faházba hány fő fér el?',/Deluxe faház legfeljebb 6 fős/],['Mennyi hely van a deluxe faházban?',/legfeljebb 6 fős/],
  ['Az A-egységben és a B-egységben hány fő lehet elszállásolni? Hány fő fér el?',/A és a B egyenként 2 fős/]]){
  const r=chat(q);assert.equal(r.decision,null,q);assert.match(r.text,re,q);assert.doesNotMatch(r.text,NOT_CHOICE);}
});
test('price questions get the base price',()=>{
 for(const q of ['Mennyibe kerül a VIP faház?','Mennyibe kerül egy VIP faház egy éjszakára?','Mennyi az alapára a VIP faháznak?']){
  const r=chat(q);assert.equal(r.decision,null,q);assert.match(r.text,/63 000/,q);}
 assert.match(chat('Osztott faház C egység mennyibe kerül?').text,/C-é 46 000 Ft/);
});
test('split house layout, without house numbers',()=>{
 for(const q of ['Az osztott faházban milyen egységek vannak?','Az osztott faháznak hogy van az elosztása? Miért osztott faház?']){
  const r=chat(q);assert.match(r.text,/három külön apartman/,q);assert.doesNotMatch(r.text,/\d+\.\s*ház|ház\s*\d/);}
});
test('a cabin choice with stay facts is still a booking update',()=>{
 const c=createChatInquirySession({language:'hu',clock:CLOCK});c.reply(OPEN);
 const r=c.reply('VIP faház, 2027. július 10–12., 4 felnőtt, gyermek nincs');assert.ok(r.decision);
 assert.ok(!chat('VIP faházat szeretnék').text.includes('63 000 Ft/éj, ez 4 főre'));
});
test('phone: short spoken answers after the booking opening',async()=>{
 const u=[OPEN];
 for(const [q,re] of [['Luxus faházba hány fő fér el?',/hat fős/],['Mennyibe kerül a VIP faház?',/hatvanhárom ezer/],['Az osztott faházban milyen egységek vannak?',/három külön apartman/]]){
  u.push(q);const r=await voiceTurn({utterances:[...u],clock:CLOCK});assert.match(r.reply,re,q);assert.doesNotMatch(r.reply,NOT_CHOICE);}
});
test('other languages',()=>{
 const c=createChatInquirySession({language:'de',clock:CLOCK});
 assert.match(c.reply('Wie viele Personen passen in das VIP-Haus?').text,/höchstens 7 Personen/);
 const e=createChatInquirySession({language:'en',clock:CLOCK});
 assert.match(e.reply('How many people fit in the split house?').text,/three separate apartments/);
});
