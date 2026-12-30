// Owner 2026-12-26 call analysis: two fixes, synthetic only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SPELL_AGAIN} from '../shared-core/voice-request.mjs';
import {GUEST_FACTS} from '../business/sarberki/guest-facts.mjs';

const fact=id=>GUEST_FACTS.find(f=>f.id===id);
const asks=(f,t)=>typeof f.ask==='function'?f.ask(t):f.ask.test(t);

test('misheard „fűteni” as „szúrni” with the hot tub → firewood answer; without the tub nothing',()=>{
 for(const t of ['Hogyan tudjuk szúrni a dézsát?','Mivel szúrjuk a dézsát?','Hogyan kell begyújtani a dézsát?','Mivel melegítjük a dézsát?'])assert.ok(asks(fact('firewood'),t),t);
 for(const t of ['Szúr a szúnyog a tónál?','Mivel lehet fűteni a faházat?'])assert.equal(asks(fact('firewood'),t),false,t);
});

test('spell-again requests, also as the transcript heard them',()=>{
 for(const t of ['De tűzz el még egyszer az e-mail címet!','Elbetűzd el még egyszer!','Tűzd el!','Te betűzd be, amit az előbb elbetűztél.'])assert.match(t,SPELL_AGAIN,t);
 for(const t of ['Jól értetted.','Igen, rögzítheti.','Tűzifa van?'])assert.doesNotMatch(t,SPELL_AGAIN,t);
});

test('agent prompt: a spell-again request re-reads via the request tool, never asks the caller to spell',()=>{
 const p=readFileSync(new URL('../docs/V3-ELEVENLABS-PROMPT.md',import.meta.url),'utf8');
 assert.match(p,/azt kéri, hogy \*\*te\*\* betűzd[\s\S]{0,400}preview: true-val[\s\S]{0,120}a hívót ilyenkor ne kérd betűzésre/);
});

test('phone turn: after the tub price, „Hogyan tudjuk szúrni a dézsát?” gets the firewood answer, not the price again',async()=>{
 const {voiceTurn}=await import('../shared-core/voice-turn.mjs');
 const r=await voiceTurn({utterances:['Mennyibe kerül egy dézsa egy- egy napra?','Hogyan tudjuk szúrni a dézsát?'],clock:()=>new Date('2026-12-26T13:00:00Z')});
 assert.match(r.reply,/tűzifa/);assert.doesNotMatch(r.reply,/harminc ezer|30 000/);
});

test('parking (owner 12-26): no stay → only the central car park; staying or booking talk → the per-house cars',async()=>{
 const {guestFactAnswers}=await import('../business/sarberki/guest-facts.mjs');
 const visitor=t=>{const a=guestFactAnswers(t).join(' ');assert.match(a,/központi parkolóban parkol, közvetlenül a tó bejárata mellett/,t);assert.doesNotMatch(a,/apartmanjaihoz|3 autó/,t);};
 const guest=(t,ctx)=>{const a=guestFactAnswers(t,'hu',ctx).join(' ');assert.match(a,/apartmanjaihoz 1-1 autó/,t);assert.doesNotMatch(a,/közvetlenül a tó bejárata/,t);};
 for(const t of ['Hogy van a parkolás?','Horgászni jönnék, hol tudok parkolni?','Csak sétálni jönnék, hol hagyjam az autót?','A büfébe jönnénk, van parkoló?',
  'Akkor a központi parkolóban ingyenesen otthagyhatom az autómat?','Aki nem lakik a tónál és nem horgászni jön, az hol parkolhat?','Nem vagyok szállóvendég, hol parkolhatok?'])visitor(t);
 for(const t of ['Szállóvendég vagyok, hol parkolok?','Faházat szeretnék bérelni, hol tudok parkolni?','Egy apartmant foglalnék, hol tudok parkolni?','A házakhoz jár parkoló?','Az apartmanokhoz van parkolás?'])guest(t);
 guest('Hol tudok parkolni?',{staying:true});
 assert.match(guestFactAnswers('Where can I park? I am coming fishing.','en').join(' '),/central car park right next to the lake entrance/);
});

test('phone: after a booking request the same parking question gets the guest answer',async()=>{
 const {voiceTurn}=await import('../shared-core/voice-turn.mjs');
 const clock=()=>new Date('2026-12-26T13:00:00Z');
 const alone=await voiceTurn({utterances:['Hogy van a parkolás?'],clock});
 assert.match(alone.reply,/közvetlenül a tó bejárata mellett/);assert.doesNotMatch(alone.reply,/apartmanjaihoz/);
 const booking=await voiceTurn({utterances:['Szeretnék foglalni egy Deluxe faházat május 22-től május 29-ig, négy felnőtt.','Hogy van a parkolás?'],clock});
 assert.match(booking.reply,/apartmanjaihoz|3 autó/);
});
test('Slovenian grill phrasings („žarimo”, „na žaru”, no háček) find the fire-pit fact (analysis 2026-12-30)',async()=>{
 const {guestFactAnswers}=await import('../business/sarberki/guest-facts.mjs');
 for(const q of ['Ali lahko žarimo?','Ali lahko zarimo?','Lahko pečemo na žaru?'])assert.equal(guestFactAnswers(q,'si').length,1,q);
 assert.equal(guestFactAnswers('Imate bar?','si').length,0);
});
