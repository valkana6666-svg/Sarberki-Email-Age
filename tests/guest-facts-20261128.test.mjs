// ChatGPT / owner 2026-11-28 (#9 7246381404): Wi-Fi, air conditioning, SPAR within 1 km, hot-food buffet April–October –
// one central source (business/sarberki/guest-facts.mjs), the same answer on the phone, in the chat and in the e-mail,
// in HU/DE/EN/SI. Nothing invented: no fee, no opening hours, no heating, no per-type difference.
import test from 'node:test';import assert from 'node:assert/strict';
import {GUEST_FACTS,guestFactAnswers,guestFactLines} from '../business/sarberki/guest-facts.mjs';
import {voiceTurn,speakable} from '../shared-core/voice-turn.mjs';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {buildEmailInquiryDraft} from '../shared-core/inquiry-channel-adapters.mjs';
import {chatAssistKnowledge} from '../shared-core/chat-assist.mjs';
const clock=()=>new Date('2026-11-28T21:00:00Z');
const Q={
 hu:{wifi:'Van wifi a házban?',airConditioning:'Van klíma?',supermarket:'Van a közelben bolt?',buffet:'Lehet a területen meleg ételt enni, van büfé?'},
 de:{wifi:'Gibt es WLAN?',airConditioning:'Gibt es eine Klimaanlage?',supermarket:'Gibt es einen Supermarkt in der Nähe?',buffet:'Gibt es einen Imbiss mit warmer Küche?'},
 en:{wifi:'Is there Wi-Fi?',airConditioning:'Is there air conditioning?',supermarket:'Is there a supermarket nearby?',buffet:'Is there a buffet or restaurant with hot food?'},
 si:{wifi:'Ali imate Wi-Fi?',airConditioning:'Ali je v hiški klimatska naprava?',supermarket:'Ali je v bližini trgovina?',buffet:'Ali je na območju bife s toplo hrano?'}};
const fact=(id,lang)=>GUEST_FACTS.find(f=>f.id===id).text[lang];
test('the four facts: one source, four languages, nothing invented',()=>{
 assert.equal(GUEST_FACTS.length,4);for(const f of GUEST_FACTS)for(const l of ['hu','de','en','si'])assert.ok(f.text[l],f.id+l);
 assert.doesNotMatch(guestFactLines('hu').join(' '),/Ft|forint|díj|óráig|nyitva|fűtés/,'no fee, hours or heating');
 assert.match(chatAssistKnowledge(),/Van Wi-Fi\.[\s\S]*Áprilistól októberig a horgásztó területén melegkonyhás büfé működik; étterem nincs\./,'the chat/phone model knows the same lines');
 assert.doesNotMatch(chatAssistKnowledge(),/büfé és étterem/,'the older, unconfirmed „étterem” line is gone');
 assert.deepEqual(guestFactAnswers('Mikor érkezhetünk?','hu'),[]);
 assert.equal(speakable(fact('supermarket','hu'),700,'hu'),'A horgásztótól egy kilométeren belül SPAR szupermarket található.','phone says the distance in words');
});
for(const lang of ['hu','de','en','si'])for(const id of Object.keys(Q[lang]))test(`${lang} ${id}: phone, chat and e-mail give the approved sentence`,async()=>{
 const q=Q[lang][id],want=fact(id,lang);
 assert.deepEqual(guestFactAnswers(q,lang),[want],'matcher');
 const phone=await voiceTurn({utterances:[q],clock,language:lang});assert.ok(phone.reply.includes(speakable(want,700,lang)),'phone: '+phone.reply);
 const chat=createChatInquirySession({language:lang,clock}).reply(q);assert.ok(String(chat.text).includes(want),'chat: '+chat.text);
 const mail=buildEmailInquiryDraft({message:q,language:lang,now:clock()});assert.ok(JSON.stringify(mail).includes(want),'e-mail');
});
