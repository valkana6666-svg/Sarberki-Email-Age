// Owner 2026-12-21: „van-e kiadó faház, szabad faház, üres faház, ennek mindenféle szinonimáját ismerje föl a rendszer”.
// Every way of asking „is there a free place?” is an availability question on chat and phone: the guest is asked for
// the dates and the number of guests (the real availability check follows), never the cabin list or „cannot answer”.
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {AVAILABILITY_RE} from '../shared-core/availability-words.mjs';
import {languageFromText} from '../sarberki-core.mjs';
const Q=['Van kiadó faház?','Van szabad faház?','Van üres faház?','Lenne még szabad helyük?','Van még hely?','Van még kiadó szállás?',
 'Tudnak szállást adni?','Akad még üres ház?','Van szabad kapacitás?','Foglalható még faház?','Van elérhető faház?','Nincs még betelve?',
 'Van még szoba?','Kiadó-e még valamelyik ház?','Van-e még üresen faház?','Van-e nálatok még hely?','Szabadok még a faházak?','Tele vannak már?',
 // owner 2026-12-21 (2): inquiry / rental wording
 'Érdeklődnék faház iránt.','Érdekelne egy faház.','Szállás felől érdeklődnék.','Érdeklődni szeretnék szállás ügyében.',
 'Kérdezni szeretném, hogy lehetne-e faházat bérelni.','Faházat szeretnék bérelni.','Szeretnénk kivenni egy faházat.',
 'Egy faházat szeretnék kibérelni.','Érdeklődnék.','Jó napot, érdeklődnék.','Információt szeretnék kérni szállásról.',
 'Szeretném megkérdezni, lenne-e helyük.','Megkérdezném, van-e kiadó ház.'];
const now=new Date('2026-12-21T09:00:00Z');
test('all synonyms are availability questions (chat and phone ask for dates)',async()=>{
 for(const q of Q){
  assert.ok(AVAILABILITY_RE.test(q),q);
  const v=await voiceTurn({utterances:[q],clock:()=>now,offerFn:async()=>({ok:true,reply:'x'})});
  assert.match(v.reply,/érkez|dátum|mikor/i,'voice: '+q);assert.doesNotMatch(v.reply,/nem tudom hitelesen|találhatók|Familien/i,'voice: '+q);
  const c=createChatInquirySession({now}).reply(q),t=String(c?.text||c?.response?.reply||'');
  assert.doesNotMatch(t,/nem tudom hitelesen|Vielen Dank/i,'chat: '+q);
 }
});
test('not every question is an availability question; languages stay right',()=>{
 for(const q of ['Mennyi egy éjszaka?','Hány fős a VIP faház?','Lehet horgászni éjszaka?','Van wifi?'])assert.equal(AVAILABILITY_RE.test(q),false,q);
 assert.equal(languageFromText('Akad még üres ház?'),'hu');assert.equal(languageFromText('Ist noch ein Haus frei?'),'de');
 assert.equal(languageFromText('Is there any free cabin?'),'en');assert.equal(languageFromText('Ali imate še prosto hiško?'),'si');
});
test('an inquiry about something specific keeps its own answer',async()=>{
 for(const [q,re] of [['Érdeklődnék, hogy a faházba vihetünk-e kutyát?',/Kisállat/],['Érdeklődnék a horgászjegy áráról.',/[Hh]orgászjegy|Normál tó/],
  ['Érdekelne, hány fős a Deluxe faház.',/hat fős|6 fős/],['Érdeklődnék, van-e wifi a faházban?',/Wi-Fi/],['Érdeklődnék, mennyibe kerül a dézsa?',/Dézsa/]]){
  const c=createChatInquirySession({now}).reply(q);assert.match(String(c?.text||c?.response?.reply||''),re,q);}
});
