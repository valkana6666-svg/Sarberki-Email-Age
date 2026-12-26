// ChatGPT / owner 2026-11-28 and 2026-11-29 (#9 7246381404, 7253709816): the day's guest FAQ from ONE central source
// (business/sarberki/guest-facts.mjs), the same answer on the phone (voice-turn), in the chat (chat-session) and in the
// e-mail (inquiry adapter), in HU/DE/EN/SI. Synonyms, typos and speech-recognition variants; several questions in one
// message; negatives (no fact, no invented data); a question inside a stay conversation keeps the stay.
import test from 'node:test';import assert from 'node:assert/strict';
import {GUEST_FACTS,GUEST_FACTS_VERSION,guestFactAnswers,guestFactLines,guestFact} from '../business/sarberki/guest-facts.mjs';
import {voiceTurn,speakable} from '../shared-core/voice-turn.mjs';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {buildEmailInquiryDraft} from '../shared-core/inquiry-channel-adapters.mjs';
import {chatAssistKnowledge} from '../shared-core/chat-assist.mjs';
const clock=()=>new Date('2026-11-29T09:00:00Z');
// Per fact and language: several ways to ask (synonyms, typos without accents, speech-recognition forms).
const Q={
 wifi:{hu:['Van wifi a házban?','van vájfáj?','Lesz internet?','Van net a házakban?'],de:['Gibt es WLAN?','Habt ihr Internet?'],en:['Is there Wi-Fi?','do you have internet'],si:['Ali imate Wi-Fi?','Je internet?']},
 airConditioning:{hu:['Van klíma?','van legkondi a hazban?','Légkondicionáló van?'],de:['Gibt es eine Klimaanlage?','Ist das Haus klimatisiert?'],en:['Is there air conditioning?','Do the cabins have AC?'],si:['Ali je klimatska naprava?','Imate klimo?']},
 supermarket:{hu:['Van a közelben bolt?','Hol lehet élelmiszert vásárolni?','van spar a kozelben'],de:['Gibt es einen Supermarkt in der Nähe?','Wo kann man einkaufen?'],en:['Is there a supermarket nearby?','Where can we buy groceries?'],si:['Ali je v bližini trgovina?','Kje lahko nakupujemo?']},
 buffet:{hu:['Van büfé?','Van étterem?','Hol lehet meleg ételt enni?','Van valami kaja a területen?'],de:['Gibt es ein Restaurant?','Gibt es einen Imbiss mit warmer Küche?'],en:['Is there a restaurant?','Where can we eat hot food?'],si:['Ali je restavracija?','Je na območju bife s toplo hrano?']},
 hotTubExtras:{hu:['Kell kaució a dézsához?','Kapunk törölközőt a dézsához?'],de:['Gibt es eine Kaution für den Badezuber?'],en:['Is there a deposit for the hot tub?'],si:['Je za masažno kad varščina?']},
 noSwimming:{hu:['Lehet fürdeni a tóban?','Szabad úszni a tóban?','Lehet strandolni?','Bemehetnek a gyerekek a vízbe?'],de:['Darf man im See baden?'],en:['Can we swim in the lake?'],si:['Ali se lahko kopamo v jezeru?']},
 cabinHeating:{hu:['Van fűtés a faházban?','Mivel lehet fűteni a házat?','Fűthető a faház télen?','Nem lesz hideg a házban?'],de:['Ist die Hütte beheizt?','Gibt es eine Heizung?'],en:['Is the cabin heated?','Is there heating in the cabins?'],si:['Ali je hiška ogrevana?']},
 // Owner 2026-12-23: every firewood / fuel / tub-heating question → yes, free with the hot tub.
 firewood:{hu:['A dézsához jár tűzifa?','a dezsahoz van fa?','Van tűzifa?','Van fűtőanyag a dézsához?','Mivel tudunk tüzelni a dézsához?','Fát kell vinnünk?'],de:['Ist beim Badezuber Brennholz dabei?'],en:['Is firewood included with the hot tub?'],si:['Ali so pri kadi vključena drva?']},
 towelsLinen:{hu:['Van törölköző?','Kell ágyneműt vinni?'],de:['Gibt es Handtücher?','Ist Bettwäsche dabei?'],en:['Are towels provided?','Do we need to bring bed linen?'],si:['Ali so brisače?','Je posteljnina vključena?']},
 quietHours:{hu:['Lehet zenét hallgatni?','Van csendes pihenő?','Szabad bulizni este?'],de:['Ist Musik erlaubt?','Gibt es Ruhezeiten?'],en:['Can we play music?','Are there quiet hours?'],si:['Ali je glasba dovoljena?','Imate nočni mir?']},
 fireCooking:{hu:['Lehet bográcsozni?','Lehet szalonnát sütni?','Hol lehet tüzet rakni?','Van grill?'],de:['Darf man grillen?','Gibt es eine Feuerstelle?'],en:['Can we have a barbecue?','Is there a fire pit?'],si:['Lahko kuhamo v kotličku?','Je na voljo žar?']},
 kitchen:{hu:['Van hűtő?','Van kávéfőző?','Lehet főzni?','van mikro?'],de:['Gibt es einen Kühlschrank?','Gibt es eine Kaffeemaschine?'],en:['Is there a fridge?','Is there a kettle?'],si:['Ali je hladilnik?','Imate aparat za kavo?']},
 appliancesLaundry:{hu:['Van hajszárító?','Lehet mosni?','Van mosógép?','Van vasaló?'],de:['Gibt es einen Föhn?','Gibt es eine Waschmaschine?'],en:['Is there a hair dryer?','Can we do laundry?'],si:['Ali je sušilnik za lase?','Je pralni stroj?']},
 parking:{hu:['Hány autóval mehetünk?','Faházat bérelnénk, hol tudunk parkolni?'],de:['Wie viele Autos dürfen wir mitbringen?'],en:['How many cars can we bring?'],si:['Koliko avtov lahko pripeljemo?']},
 // Owner 2026-12-26: without a stay only the central car park.
 parkingVisitor:{hu:['Van parkoló?','Hol tudunk parkolni?','Horgászni jönnék, hol parkolhatok?'],de:['Gibt es Parkplätze?'],en:['Is there parking?'],si:['Ali je parkirišče?']},
 evCharging:{hu:['Van elektromos autó töltő?','Lehet villanyautót tölteni?'],de:['Gibt es eine Ladestation für Elektroautos?'],en:['Can I charge my electric car?','Is there an EV charger?'],si:['Ali je polnilnica za električni avto?']},
 bikes:{hu:['Lehet biciklit bérelni?','Van kerékpárkölcsönzés?'],de:['Kann man Fahrräder leihen?'],en:['Can we rent bikes?'],si:['Ali lahko izposodimo kolesa?']},
 nightFishing:{hu:['Lehet éjszaka horgászni?','Éjjel is lehet pecázni?'],de:['Darf man nachts angeln?'],en:['Can we fish at night?'],si:['Ali se lahko ponoči lovi?']},
 arrivalDeparture:{hu:['Hány órától lehet érkezni?','Lehet korábban érkezni?','Meddig kell elhagyni a házat? Lehet később távozni?'],de:['Ab wann ist Check-in?','Können wir früher anreisen?'],en:['What time is check-in?','Can we leave later?'],si:['Ob kateri uri je prihod?','Lahko pridemo prej, zgodnejši prihod?']},
 pets:{hu:['Hozhatunk kutyát?','Macskát vihetünk?','Mennyi a kutya felára?'],de:['Dürfen wir einen Hund mitbringen?'],en:['Are pets allowed?','Can we bring our dog?'],si:['Ali lahko pripeljemo psa?']},
 // Owner 2026-12-10: reception, cabin layout, lake distance.
 reception:{hu:['Portaszolgálat van?','Van recepció?','Éjszaka van portás?'],de:['Gibt es eine Rezeption?'],en:['Is there a reception?','Is the front desk open at night?'],si:['Ali imate recepcijo?']},
 layout:{hu:['Milyen a faházak elhelyezkedése?','Milyen sorrendben vannak a házak?'],de:['Wie ist die Lage der Häuser?'],en:['Where are the cabins located?'],si:['Kakšna je razporeditev hišk?']},
 layout_deluxe:{hu:['Milyen a Deluxe faházak elhelyezkedése?','Egymás mellett vannak a deluxe házak?'],de:['Stehen die Deluxe-Häuser nebeneinander?'],en:['Are the Deluxe cabins next to each other?'],si:['Ali hiške Deluxe stojijo druga ob drugi?']},
 layout_family:{hu:['Egymás mellett vannak a családi faházak?'],de:['Stehen die Familienhäuser nebeneinander?'],en:['Where are the Family cabins located?'],si:['Ali družinske hiške stojijo druga ob drugi?']},
 layout_split:{hu:['Milyen az osztott faházak elhelyezkedése?'],de:['Wo liegen die geteilten Häuser?'],en:['Where are the split houses located?'],si:['Kakšna je razporeditev deljenih hišk?']},
 layout_vip:{hu:['Hol van a VIP faház?','Milyen a VIP faház elhelyezkedése?'],de:['Wo liegt das VIP-Haus?'],en:['Where is the VIP cabin located?'],si:['Kje stoji hiška VIP?']},
 smallLocation:{hu:['Hol van a különálló két fős ház?','Milyen a különálló ház elhelyezkedése?'],de:['Wo liegt das separate Haus?'],en:['Where is the separate cabin located?'],si:['Kje stoji samostojna hiška?']},
 smallLake:{hu:['Milyen messze van a különálló ház a tótól?'],de:['Wie weit ist das separate Haus vom See entfernt?'],en:['How far is the separate cabin from the lake?'],si:['Kako daleč je samostojna hiška od jezera?']},
 campingPrices:{hu:['Mennyibe kerül a kemping?','Mennyi a kempingdíj?'],de:['Was kostet der Campingplatz?'],en:['How much is the campsite?'],si:['Koliko stane kamp?']},
 camping:{hu:['Van kemping?','Lehet sátorozni?','Jöhetünk lakóautóval kempingezni?','Hozhatunk sátrat?','Jöhetünk lakóautóval?'],de:['Gibt es einen Campingplatz?'],en:['Is there a campsite?','Can we come with a tent?'],si:['Ali imate kamp?']},
 lakeDistance:{hu:['Milyen messze van a tópart?','Milyen messze vannak a házak a tótól?','Közel van a ház a vízhez?','Hány méterre van a tó?'],de:['Wie weit ist es bis zum See?','Liegen die Häuser am Seeufer?'],en:['How far are the cabins from the lake?','Is the cabin close to the water?'],si:['Kako daleč je jezero?','Ali so hiške blizu vode?']}
};
test('one versioned source: 31 approved facts, four languages, nothing invented',()=>{
 assert.equal(GUEST_FACTS_VERSION,'2026-12-26.1');assert.equal(GUEST_FACTS.length,31);
 for(const f of GUEST_FACTS){assert.ok(f.approved,f.id);for(const l of ['hu','de','en','si'])assert.ok(f.text[l],f.id+l);}
 assert.deepEqual(Object.keys(Q).sort(),GUEST_FACTS.map(f=>f.id).sort(),'every fact has questions');
 const hu=guestFactLines('hu').join(' ');
 assert.doesNotMatch(hu,/óráig nyitva|fűtés|mosás\s+díja|Ft\/mosás|wifi\s+díj/i,'no opening hours, heating or laundry fee');
 // The campsite's opening (March–November, 24 h) is owner-approved (2026-12-10); the buffet still has no opening hours.
 assert.doesNotMatch(guestFact('buffet','hu'),/nyitva/);assert.match(guestFact('camping','hu'),/márciustól novemberig, éjjel-nappal nyitva/);
 assert.match(guestFact('fireCooking','hu'),/Grillrács nem minden háznál van/,'the grill grate is not promised');
 assert.match(guestFact('nightFishing','hu'),/Külön éjszakai jegy nincs/);assert.doesNotMatch(guestFactLines('hu').join(' '),/éjszakai vagy 24 órás jeggyel/,'no night ticket (owner 11-29)');
 assert.match(guestFact('pets','hu'),/2026-ban 2 000 Ft, 2027-ben 2 100 Ft/);
 assert.match(chatAssistKnowledge(),/Központi Wi-Fi van, normál sebességgel\.[\s\S]*Kisállat előzetes egyeztetéssel hozható/,'the chat/phone model knows the same lines');
 assert.doesNotMatch(chatAssistKnowledge(),/Tűzifa felár ellenében|Parkolási lehetőség van/,'old contradicting lines are gone');
});
for(const [id,langs] of Object.entries(Q))for(const [lang,qs] of Object.entries(langs))test(`${id} ${lang}: every phrasing → the approved sentence on phone, chat and e-mail`,async()=>{
 const want=guestFact(id,lang);
 for(const q of qs){
  assert.ok(guestFactAnswers(q,lang).includes(want),`matcher: ${q} → ${JSON.stringify(guestFactAnswers(q,lang))}`);
  const phone=await voiceTurn({utterances:[q],clock,language:lang});assert.ok(phone.reply.includes(speakable(want,2000,lang)),`phone: ${q} → ${phone.reply}`);
  const chat=createChatInquirySession({language:lang,clock}).reply(q);assert.ok(String(chat.text).includes(want),`chat: ${q} → ${chat.text}`);
  const mail=buildEmailInquiryDraft({message:q,language:lang,now:clock()});assert.ok(mail.text.includes(want),`e-mail: ${q}`);
 }
});
test('negatives: no fact where none was asked; a declined pet gets no pet line; unknown data is not invented',()=>{
 for(const [q,l] of [['Mikor érkezhetünk két felnőttel Deluxe-ba június 3-tól 6-ig?','hu'],['Mennyi a ház ára?','hu'],['Nem kérünk dézsát.','hu'],['Wir kommen ohne Hund.','de'],['We will not bring a dog.','en'],['Prišli bomo brez psa.','si'],['Kutya nélkül jövünk.','hu'],['Van szauna?','hu'],['Is there a swimming pool?','en'],['Slovenščina, prosim.','si']])
  assert.deepEqual(guestFactAnswers(q,l).filter(x=>x!==guestFact('arrivalDeparture',l)||!/június/.test(q)),[],q);
 assert.equal(createChatInquirySession({language:'hu',clock}).reply('Van szauna?').text.includes('Wi-Fi'),false);
});
test('several questions in one message get every answer (phone, chat, e-mail)',async()=>{
 const q='Van wifi és klíma? Lehet bográcsozni, és hozhatunk kutyát?',ids=['wifi','airConditioning','fireCooking','pets'];
 const want=ids.map(i=>guestFact(i,'hu'));
 assert.deepEqual(guestFactAnswers(q,'hu').filter(x=>want.includes(x)).length,4);
 const chat=createChatInquirySession({language:'hu',clock}).reply(q).text,phone=(await voiceTurn({utterances:[q],clock})).reply,mail=buildEmailInquiryDraft({message:q,language:'hu',now:clock()}).text;
 for(const w of want){assert.ok(chat.includes(w),'chat '+w);assert.ok(mail.includes(w),'mail '+w);}
 // The phone keeps a reply short (≤450 characters): the first answers are said, the rest would follow on asking.
 for(const w of want.slice(0,2))assert.ok(phone.includes(speakable(w,2000,'hu')),'phone '+w);assert.ok(phone.length<=450);
});
test('multi-turn: a FAQ question inside a stay keeps the stay; the e-mail with a stay adds the answers under extra information',()=>{
 const chat=createChatInquirySession({language:'hu',clock});chat.reply('Deluxe faházat szeretnénk 2027. június 10-től 13-ig, 2 felnőtt.');
 const before=chat.snapshot(),r=chat.reply('Van mosógép?');
 assert.ok(r.text.includes(guestFact('appliancesLaundry','hu')));assert.deepEqual(chat.snapshot(),before,'stay facts unchanged');
 const mail=buildEmailInquiryDraft({message:'Deluxe 2027. június 10-13, 2 felnőtt. Van wifi? Hány autóval jöhetünk?',language:'hu',now:clock()}).text;
 assert.match(mail,/Kiegészítő információk[\s\S]*Központi Wi-Fi van[\s\S]*ingyenes parkolás/);assert.doesNotMatch(mail,/Horgászat\nKözponti/);
});
test('phone wording: distance and amounts said in words',()=>{
 assert.equal(speakable(guestFact('supermarket','hu'),700,'hu'),'A horgásztótól egy kilométeren belül SPAR szupermarket található.');
 assert.match(speakable(guestFact('pets','hu'),700,'hu'),/kétezer-huszonhatban két ezer forint|2026-ban két ezer forint|két ezer forint/);
});
