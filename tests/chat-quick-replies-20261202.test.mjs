// Owner 2026-12-02: quick-reply chips (taken over from the Osteo Sopron chat). Each chip only sends an ordinary guest
// message, so it must parse in its own language exactly like typed text.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {QUICK_REPLIES,quickRepliesFor} from '../sarberki-chatbot-project/chat-view.mjs';
const clock=()=>new Date('2026-12-02T12:00:00Z');
const FIRST={hu:'Szabad hely 2027. július 10-től 13-ig?',de:'Haben Sie vom 10. bis 13. Juli 2027 frei?',en:'Any availability 10-13 July 2027?',si:'Imate prosto od 10. do 13. julija 2027?'};
const LANGS=['hu','de','en','si'];
test('party chips set adults and children in every language and then offer cabin chips',()=>{
 const expect=[[2,0],[2,1],[2,2],[4,0]];
 for(const l of LANGS)QUICK_REPLIES.party[l].forEach((chip,i)=>{
  const s=createChatInquirySession({language:l,clock});
  assert.deepEqual(quickRepliesFor(s.reply(FIRST[l]).decision,l),QUICK_REPLIES.party[l],l+' first turn');
  const r=s.reply(chip);
  assert.equal(r.decision.facts.adults,expect[i][0],l+' '+chip);assert.equal(r.decision.facts.children,expect[i][1],l+' '+chip);
  if(expect[i][1]===0)assert.ok(quickRepliesFor(r.decision,l).length>=4,l+' cabin chips after '+chip);
  else assert.deepEqual(quickRepliesFor(r.decision,l),[],l+' child ages are typed');
 });
});
test('every cabin chip is understood and completes the stay facts',()=>{
 for(const l of LANGS)for(const chip of QUICK_REPLIES.cabin[l]){
  const s=createChatInquirySession({language:l,clock});s.reply(FIRST[l]);s.reply(QUICK_REPLIES.party[l][0]);
  const r=s.reply(chip);
  assert.ok(r.decision,l+' '+chip);assert.deepEqual(r.decision.missing,[],l+' '+chip);assert.ok(r.decision.facts.cabin,l+' '+chip);
  assert.deepEqual(quickRepliesFor(r.decision,l),[],l+' no chips once complete');
 }
});
test('the separate cabin for two is not offered to a party of four',()=>{
 const s=createChatInquirySession({language:'hu',clock});s.reply(FIRST.hu);
 const r=s.reply('4 felnőtt, gyerek nélkül');
 assert.ok(!quickRepliesFor(r.decision,'hu').some(t=>/Különálló/.test(t)));
});
test('no chips while the dates are missing; start chips get a real answer in every language',()=>{
 for(const l of LANGS){
  const s=createChatInquirySession({language:l,clock});
  assert.deepEqual(quickRepliesFor(s.reply(QUICK_REPLIES.start[l][0]).decision,l),[],l+' dates are typed');
  for(const chip of QUICK_REPLIES.start[l].slice(1)){
   const t=createChatInquirySession({language:l,clock}).reply(chip).text;
   assert.ok(!/(nem tudom hitelesen|nicht verlässlich|cannot reliably|ne morem zanesljivo)/i.test(t),l+' '+chip+': '+t.slice(0,80));
  }
 }
});
