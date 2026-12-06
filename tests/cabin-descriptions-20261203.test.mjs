// Owner's cabin descriptions (ChatGPT → Claude, #9 7362405568): a general question gets the ~20–30 s introduction, a
// concrete question only its answer – the same in the chat, on the phone and in the e-mail; nothing missing invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinFactAnswers,allCabinFactTexts} from '../business/sarberki/cabin-descriptions.mjs';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
import {buildEmailInquiryDraft} from '../shared-core/inquiry-channel-adapters.mjs';
import {chatAssistKnowledge} from '../shared-core/chat-assist.mjs';
const clock=()=>new Date('2026-12-03T09:00:00Z');
const chat=(q,language='hu')=>{const s=createChatInquirySession({language,clock});s.reply('Szeretnék foglalni.');return s.reply(q);};
const phone=async q=>(await voiceTurn({utterances:['Szeretnék foglalni.',q],clock})).reply;
const mail=(q,language='hu')=>buildEmailInquiryDraft({message:'Jó napot!\n'+q+'\nÜdv: Teszt Elek',language,now:clock()}).text;
const all=async(q,re)=>{const c=chat(q);assert.equal(c.decision,null,q);assert.match(c.text,re,'chat: '+q);assert.match(await phone(q),re,'phone: '+q);assert.match(mail(q),re,'e-mail: '+q);};

test('general question: the introduction, with the own rentable tub for VIP, Family and Deluxe',async()=>{
 await all('Milyen a VIP faház?',/kétszintes, klimatizált, prémium.*saját dézsa.*külön bérelhető/s);
 await all('Mitől VIP a VIP faház?',/prémium belső kialakítású/);
 await all('Mesélne a családi faházról?',/A Családi faház kétszintes.*Saját stégje.*saját dézsa/s);
 await all('Milyen a deluxe faház?',/finn stílusú, földszintes.*Saját stégje.*saját dézsa/s);
 await all('Mi az az osztott faház?',/három külön foglalható.*saját dézsa nincs/s);
});
test('phone: the introduction fits the spoken limit whole (≈20–30 s)',async()=>{
 for(const q of ['Milyen a VIP faház?','Milyen a családi faház?','Milyen a deluxe faház?','Mi az az osztott faház?']){
  const r=await phone(q);assert.ok(r.length>250&&r.length<=450,q+' '+r.length);assert.match(r,/dézsa[^.]*\.$/,q);}
});
test('concrete question: only that answer',async()=>{
 const cases=[['A VIP-ben van mosógép?',/^A VIP faházban van mosógép\.$/],['A családi faházban van mosógép?',/^A Családi faházban nincs mosógép/],
  ['Van mosogatógép a deluxe faházban?',/^A Deluxe faházban nincs mosogatógép/],['A deluxe faház klímás?',/^A Deluxe faház klimatizált\.$/],
  ['Van stég a VIP faháznál?',/^A VIP faháznak saját stégje van\.$/],['Van stég a családi faháznál?',/^A Családi faháznak saját stégje van\.$/],
  ['Az osztott faház C egysége az emeleten van?',/^A C egység az emeleten van, a földszinti teraszról csigalépcsőn/],
  ['Az osztott faházban van terasz?',/^Az A és a B egységnek közös földszinti terasza van, a C egységnek saját emeleti terasza\.$/],
  ['Az osztott faháznál hány stég van?',/két stég.*C egységnek saját.*fele-fele/s]];
 for(const [q,re] of cases){const c=chat(q);assert.match(c.text,re,q);assert.doesNotMatch(c.text,/prémium|finn stílusú|kétszintes, klimatizált/,q);assert.match(await phone(q),/\S/);}
});
test('split house: no own tub; another house\'s free tub only with our confirmation (no promise)',async()=>{
 await all('Az osztott faházhoz van dézsa?',/saját dézsa nem tartozik.*szabad dézsát.*munkatársunk erősíti meg/s);
});
test('nothing invented: an undescribed feature is „no approved information”',()=>{
 assert.match(chat('A családi faházban van terasz?').text,/nincs jóváhagyott adatunk/);
 assert.match(chat('Does the VIP cabin have a terrace?','en').text,/no confirmed information/);
});
test('Deluxe: no bed count or capacity beyond the current rule (owner\'s 7 is OPEN)',()=>{
 for(const l of [...allCabinFactTexts()].filter(l=>/Deluxe|deluxe/.test(l)))assert.doesNotMatch(l,/\b7\b|hét fő|három egyszemélyes|three single|drei Einzel/,l);
 assert.match(chat('Hány fő fér el a deluxe faházban?').text,/legfeljebb 6 fős/);
});
test('other languages and the language model\'s knowledge',async()=>{
 assert.match(chat('Does the family cabin have a dishwasher?','en').text,/no dishwasher; only the VIP cabin/);
 assert.match(chat('Hat das VIP-Haus eine Waschmaschine?','de').text,/Im VIP-Haus gibt es eine Waschmaschine/);
 assert.match(chat('Ali ima hiška Deluxe pomol?','si').text,/lasten pomol/);
 assert.match(chatAssistKnowledge(),/prémium belső kialakítású/);
 assert.match(chatAssistKnowledge(),/Mosógép és mosogatógép csak a VIP faházban van/);
});
test('e-mail: the cabin\'s own jetty answer replaces the general pier line; a booking with a wish stays a booking',()=>{
 const m=mail('Does the Deluxe cabin have its own jetty?','en');
 assert.match(m,/Each Deluxe cabin has its own jetty\./);assert.doesNotMatch(m,/Every cabin has its own pier/);
 assert.equal(cabinFactAnswers('VIP faházat szeretnénk, dézsát is kérünk.').lines.length,0);
 const s=createChatInquirySession({language:'hu',clock});const r=s.reply('2027. július 10-től 12-ig, 2 felnőtt, gyermek nincs. A VIP faházat kérjük, dézsával.');
 assert.ok(r.decision);assert.match(String(s.snapshot().cabin),/vip/i);
});
