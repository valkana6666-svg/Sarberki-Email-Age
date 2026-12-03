// Live tricky chat run 2026-12-03 (96/100): fixes for the three low-severity misses.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {guestFactAnswers} from '../business/sarberki/guest-facts.mjs';
import {chatbotReply} from '../chatbot-v1.mjs';
const C=()=>new Date('2026-12-03T12:00:00Z');
test('a price question about the stay in progress gets the stay, even when the model labels it a question',()=>{
 for(const [l,a,b] of [['hu','Szia, Deluxe ház 2027. június 3-tól 6-ig, két felnőtt.','Can you answer in English please? How much is it?'],
  ['de','Hallo, Deluxe Haus vom 3. bis 6. Juni 2027, zwei Erwachsene.','Koliko stane?'],['si','Pozdravljeni, Deluxe hiška od 3. do 6. junija 2027, dva odrasla.','Mennyibe kerül?']]){
  const s=createChatInquirySession({language:l,clock:C});s.reply(a);const r=s.reply(b,{question:true});
  assert.notEqual(r.routedBy,'intent',b);assert.ok(r.decision,b);}
 const s=createChatInquirySession({language:'hu',clock:C});s.reply('Szia, Deluxe ház 2027. június 3-tól 6-ig, két felnőtt.');
 assert.equal(s.reply('Van helikopter-leszálló?',{question:true}).routedBy,'intent');
});
test('Slovenian „nazaj” is not noise; „odpovemo” is a cancellation',()=>{
 assert.deepEqual(guestFactAnswers('Ali dobimo predplačilo nazaj, če odpovemo?','si'),[]);
 assert.equal(guestFactAnswers('Nagy a zaj este?','hu').length,1);
 const r=chatbotReply({message:'Ali dobimo predplačilo nazaj, če odpovemo?',language:'si'});
 assert.equal(r.intent,'cancel');assert.match(r.reply,/14 dni/);
});
