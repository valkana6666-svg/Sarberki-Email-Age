// Owner 2026-12-15: where the check letter is on, the guest chat says the system e-mails a confirmation to check –
// not that „our team confirms”; elsewhere the old texts stay. The thank-you appears once (chat bubble only).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildChatOffer} from '../shared-core/server-chat-offer.mjs';
import {REQUEST_TEXT} from '../sarberki-chatbot-project/chat-request-client.mjs';

const capacityFn=async()=>({freeByCabin:{deluxe:2},complete:true,bookingCreated:false,writeAttempted:false});
const quoteFn=async()=>({status:'public_reference',cabin:'deluxe',accommodation:126000,tourismTax:2200,total:128200});
const facts={arrival:'2027-03-10',departure:'2027-03-12',adults:2,children:0,childAges:[],cabin:'deluxe'};
const offer=o=>buildChatOffer({facts,language:'hu',capacityFn,quoteFn,cancellationDays:14,alternatives:false,contactProvided:true,...o});
test('offer closing: check-letter wording only when the letter is on',async()=>{
 const on=await offer({checkMail:true}),off=await offer({});
 assert.equal(on.checkMail,true);assert.match(on.text,/A rendszer azonnal visszaigazoló e-mailt küld Önnek; kérjük, ellenőrizze benne az adatokat\./);
 assert.doesNotMatch(on.text,/Munkatársunk a megadott elérhetőségek/);
 assert.equal(off.checkMail,undefined);assert.match(off.text,/Munkatársunk a megadott elérhetőségek egyikén értesíti/);
});
test('note above the button: four languages, no „our team confirms”; the page picks it by the offer flag',()=>{
 for(const l of ['hu','de','en','si']){assert.ok(REQUEST_TEXT[l].confirmNoteMail,l);assert.doesNotMatch(REQUEST_TEXT[l].confirmNoteMail,/visszaigazolja|bestätigen sie|confirm it|potrdimo/i);}
 assert.match(REQUEST_TEXT.hu.confirmNoteMail,/48 órás előzetes foglalást rögzít\. Azonnal visszaigazoló e-mailt kap/);
 const view=readFileSync(new URL('../sarberki-chatbot-project/chat-view.mjs',import.meta.url),'utf8');
 assert.match(view,/next\.checkMail\?t\.confirmNoteMail:t\.confirmNote/);assert.match(view,/offer\.checkMail\?t\.confirmNoteMail:t\.confirmNote/);
 assert.doesNotMatch(view,/textContent:text\}\)\);append\('Sárberki',text/,'the thank-you is not shown twice');
});
