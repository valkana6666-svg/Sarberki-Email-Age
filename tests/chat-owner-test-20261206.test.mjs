// Owner chat test 2026-12-06 (iPhone, TEST f296bdf): with the dates and the party given, „A Deluxe érdekelne. Mennyibe
// kerülne?” got the general price list (the cabin was never chosen, no offer, no booking button), and „Rendben,
// lefoglalnám.” got „Rendben, köszönjük!”. Both now go the booking way. Synthetic text only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatInquirySession,shortTurnKind} from '../sarberki-chatbot-project/chat-session.mjs';
import {requestFacts} from '../sarberki-chatbot-project/chat-request-client.mjs';
import {cabinChoice,cabinQuestionAnswer} from '../business/sarberki/cabin-question.mjs';

const start=()=>{const s=createChatInquirySession({clock:()=>new Date('2026-12-06T10:00:00Z')});
 for(const m of ['Jó napot! Szeptemberben jönnénk pihenni, van még szabad hely?','2027. szeptember 13-tól 16-ig gondoltuk.','Ketten jönnénk, két felnőtt, gyerek nincs.'])s.reply(m);
 s.reply('Milyen házaik vannak? Valami kényelmesebbet szeretnénk.',{question:true});return s;};
for(const asked of [false,true])test(`cabin named with the stay known (model label question=${asked}) → cabin chosen, booking turn`,()=>{
 const s=start(),r=s.reply('A Deluxe érdekelne. Mennyibe kerülne?',{question:asked});
 assert.ok(r.decision);
 assert.deepEqual(requestFacts(s.snapshot()),{arrival:'2027-09-13',departure:'2027-09-16',adults:2,children:0,cabin:'deluxe'});
});
test('„Rendben, lefoglalnám.” after the choice → booking turn with the same stay, not a thank-you or the dates again',()=>{
 const s=start();s.reply('A Deluxe érdekelne. Mennyibe kerülne?');
 const r=s.reply('Rendben, lefoglalnám.');
 assert.ok(r.decision);assert.doesNotMatch(r.text,/köszönjük! Ha bármi|írja meg az érkezés/);
 assert.equal(requestFacts(s.snapshot()).cabin,'deluxe');
});
test('a booking wish is never a thanks; a plain thanks still is',()=>{
 assert.equal(shortTurnKind('Rendben, lefoglalnám.'),null);
 assert.equal(shortTurnKind('Oké, foglalom.'),null);
 assert.equal(shortTurnKind('Rendben, köszönöm.'),'thanks');
});
test('cabin questions stay questions: capacity, layout, tub, two cabins; no stay → the price list as before',()=>{
 assert.equal(cabinChoice('A Deluxe érdekelne. Mennyibe kerülne?'),true);
 assert.equal(cabinChoice('Hány fő fér el a Deluxe faházban?'),false);
 assert.equal(cabinChoice('Milyen egységek vannak az osztott faházban?'),false);
 assert.equal(cabinChoice('A VIP vagy a Deluxe olcsóbb?'),false);
 assert.equal(cabinChoice('Van dézsa a Deluxe faházhoz?'),false);
 assert.equal(cabinChoice('És a családi házban van kandalló?'),false);
 assert.ok(cabinQuestionAnswer('Mennyibe kerül a VIP faház egy éjszakára?','hu'));
 const s=start();const r=s.reply('Hány fő fér el a Deluxe faházban?');assert.equal(r.decision,null);
});
// Owner 2026-12-06 (second test): the chips lost the thread – „Deluxe faház” (labelled a question by the model) got
// the cabin's base price, and „Szeptember 13-tól 16-ig szeretnénk foglalni.” asked for the dates again.
const fresh=()=>createChatInquirySession({clock:()=>new Date('2026-12-06T10:00:00Z')});
test('dates with a booking wish open the booking; the party chip and the cabin chip continue it (any model label)',()=>{
 for(const asked of [false,true]){
  const s=fresh();
  const d=s.reply('Szeptember 13-tól 16-ig szeretnénk foglalni.');assert.ok(d.decision);assert.doesNotMatch(d.text,/írja meg az érkezés és távozás/);
  assert.ok(s.reply('2 felnőtt és 2 gyerek',{question:asked}).decision);
  assert.ok(s.reply('5 és 8 évesek',{question:asked}).decision);
  const c=s.reply('Deluxe faház',{question:asked});assert.ok(c.decision);
  assert.deepEqual(requestFacts(s.snapshot()),{arrival:'2027-09-13',departure:'2027-09-16',adults:2,children:2,childAges:[5,8],cabin:'deluxe',units:1});
 }
});
test('a bare cabin name without a stay is still the general answer path (no stay invented)',()=>{
 const s=fresh();const r=s.reply('Deluxe faház',{question:true});assert.equal(requestFacts(s.snapshot()),null);void r;
});
test('„lefoglalnám” asks for name, e-mail and phone and names the real button in every language',async()=>{
 const {BOOK_ASK,BOOK_WISH}=await import('../sarberki-chatbot-project/chat-view.mjs');
 const {REQUEST_TEXT}=await import('../sarberki-chatbot-project/chat-request-client.mjs').catch(()=>({}));
 assert.ok(BOOK_WISH.test('Rendben, lefoglalnám.'));assert.ok(!BOOK_WISH.test('Rendben, köszönöm.'));
 assert.match(BOOK_ASK.hu,/nevét, e-mail-címét és telefonszámát/);
 if(REQUEST_TEXT)for(const l of ['hu','de','en','si'])assert.ok(BOOK_ASK[l].includes(REQUEST_TEXT[l].confirm),l);
});
