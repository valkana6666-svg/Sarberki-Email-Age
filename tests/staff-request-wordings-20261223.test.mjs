// Owner 2026-12-23 („mindenféle nyelvi formáját értelmezze … minden ezzel kapcsolatos variációt próbálj meg betáplálni”):
// cancellation and change requests in many wordings (HU/EN/DE/SI) reach the staff on the chat, the phone and in e-mail;
// questions about the terms, late-arrival questions and new bookings do not.
import test from 'node:test';
import assert from 'node:assert/strict';
import {staffRequestKind} from '../shared-core/cancellation-request.mjs';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
import {buildChatInquiryReply} from '../shared-core/inquiry-channel-adapters.mjs';
const CANCEL=[
'Vissza szeretném mondani a foglalást','Visszamondanám a foglalásunkat','Le szeretném mondani a foglalást','Lemondjuk a foglalást','Le kell mondanunk a szállást, mert közbejött valami',
'Szeretném lemondani a foglalást, mert nem tudunk jönni','Sajnos nem tudunk menni, töröljék a foglalásunkat','Kérem, töröljék a foglalásomat','Sztornóznám a foglalást','Mégsem jövünk, kérem a foglalás törlését',
'Sajnos mégsem tudunk jönni','Mégsem megyünk','Le tudom mondani a foglalásom?','Lemondhatom a foglalást?',
'I would like to cancel my booking','Please cancel our reservation','We have to cancel our stay','Can I cancel my booking?','Unfortunately we cannot come, please cancel','We can\'t make it anymore, please cancel the booking',
'Ich möchte meine Buchung stornieren','Bitte stornieren Sie unsere Reservierung','Wir müssen leider absagen','Wir können leider nicht kommen, bitte stornieren',
'Rad bi odpovedal rezervacijo','Prosim, prekličite našo rezervacijo','Žal ne moremo priti, prosim odpovejte rezervacijo'];
const MODIFY=[
'A foglalásunkat egy nappal később szeretnénk kezdeni','Egy nappal később szeretnék érkezni','Egy nappal később érkeznénk','Két nappal korábban jönnénk','Egy nappal korábban szeretnénk hazamenni','Egy nappal tovább maradnánk',
'Még egy éjszakát maradnánk','Meghosszabbítanánk a foglalást egy éjszakával','Szeretném meghosszabbítani a tartózkodásunkat','Szeretném módosítani a foglalások időpontját','Módosítani szeretném az időpontot','Szeretnénk megváltoztatni az érkezés dátumát',
'Át tudnánk tenni a foglalást augusztusra?','Áttehetnénk a foglalást egy héttel később?','Lehetne egy nappal később érkezni?','Később tudunk csak érkezni, egy nappal','Eggyel többen leszünk','Eggyel kevesebben jönnénk','Változtatni szeretnék a foglaláson','Időpontot szeretnénk cserélni',
'We would like to arrive one day later','Can we change our dates?','I need to change the dates of my reservation','We want to extend our stay by one night','We would like to leave a day early','Can I move my reservation to August?','Could we push our booking back by a day?','We\'d like to stay one more night','Can we come a day earlier?',
'Wir möchten einen Tag später anreisen','Können wir unsere Anreise um einen Tag verschieben?','Wir möchten unseren Aufenthalt verlängern','Können wir das Datum ändern?','Wir würden gerne einen Tag früher abreisen','Wir möchten eine Nacht länger bleiben',
'Ali lahko spremenimo datum rezervacije?','Prišli bi dan kasneje','Želimo podaljšati bivanje','Radi bi prišli en dan prej','Ostali bi eno noč dlje'];
const NEW=[
'Július 10-13 között szeretnénk foglalni 2 főre','Később szeretnénk foglalni','Hánykor lehet legkésőbb érkezni?','Ha később érkezünk, az gond?','Mik a lemondási feltételek?','Ha lemondom, mennyit kell fizetni?','Mennyibe kerül egy éjszaka?','Lehet módosítani a menüt?',
'Szeretnénk 3 éjszakára foglalni augusztusban','Késő este érkeznénk, gond?','What is your cancellation policy?','Can we arrive late in the evening?','We would like to book 2 nights in July','Wie sind die Stornobedingungen?','Wir möchten im August 3 Nächte buchen','Kakšni so pogoji odpovedi?','Radi bi rezervirali 2 noči',
'Szeretnék egy éjszakát foglalni','Nem szeretném lemondani, csak kérdezem','Egy nappal később érkezik a csomag?','A nyaralásunk július 10-én kezdődik, 2 fő'];
const clock=()=>new Date('2026-12-23T10:00:00Z');
const CASES=[[CANCEL,'cancellation'],[MODIFY,'modification'],[NEW,undefined]];
test('detection over all wordings',()=>{for(const [list,exp] of CASES)for(const t of list)assert.equal(staffRequestKind(t)??undefined,exp,t);});
test('chat, phone and e-mail agree',async()=>{
 for(const [list,exp] of CASES)for(const t of list){
  assert.equal(createChatInquirySession({clock}).reply(t).staffRequest,exp,'chat: '+t);
  const v=await voiceTurn({utterances:[t],clock});assert.equal(/_(?:request|contact)$/.test(v.source||'')?v.source.replace(/_(?:request|contact)$/,''):undefined,exp,'phone: '+t);
  const tx=buildChatInquiryReply({message:t,language:'hu',now:clock()}).text;
  assert.equal(/lemondási kérelm/.test(tx)?'cancellation':/foglalásmódosítási kérelm/.test(tx)?'modification':undefined,exp,'e-mail: '+t);
 }
});
test('edge cases: alternatives, other accommodation, conditionals, extras',()=>{
 assert.equal(staffRequestKind('Nem tudunk jönni pénteken, csak szombaton'),'modification');
 for(const t of ['Lemondtam a másik szállást, ezért önöknél foglalnék','Ha nem tudunk jönni, mi történik?','Szeretnénk lemondani a dézsát','Please cancel the hot tub','Lemondható a foglalás?','Módosítanám a dátumot július 12-re.'])assert.equal(staffRequestKind(t),null,t);
});
