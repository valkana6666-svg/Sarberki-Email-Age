// Owner's call 2026-12-06 11:05Z: after the stay (3 adults, 2 children, April 14–18, Deluxe) and the hot tub, „Rendben,
// akkor szeretnék foglalni.” asked the whole stay again; „Tizenegyedikére és ötödikére.” (days outside the stay) got the
// same „Melyik napokra?” question repeated. Fictional data, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
import {parseTubRequest,tubReply} from '../shared-core/voice-tub.mjs';

const U=['Jó napot kívánok! Érdeklődni szeretnék, hogy ööö, hány fő fér el egy Deluxe faházban?','Április 14-től 18-ig jönnénk. Három felnőtt, két gyermek, a gyermekek négy és hat évesek.','Delux, luxot szeretnék.','Dézsát is szeretnénk.','Tizenegyedikére és ötödikére.','Már mondtam, hogy március 15-ére és tizen- öt- tizenötödikére szeretném a dézsát.','Rendben, akkor szeretnék foglalni.'];
const offerFn=async({facts})=>({status:'AVAILABLE',text:'x',total:278600,deposit:139300,depositPct:50,arrival:facts.arrival,cabin:facts.cabin});
const clock=()=>new Date('2026-12-06T11:05:00Z');
const turn=n=>voiceTurn({utterances:U.slice(0,n),clock,offerFn,intake:true});

test('days outside the stay: said so, not the same question again',async()=>{
 const r=await turn(5);
 assert.equal(r.source,'tub');
 assert.match(r.reply,/nem esnek a tartózkodás idejére/);assert.match(r.reply,/április 14–18/);
 assert.doesNotMatch(r.reply,/felírtam/);
});
test('the day inside the stay is noted after the correction',async()=>{
 const r=await turn(6);assert.equal(r.source,'tub');assert.match(r.reply,/április 15\./);
});
test('„szeretnék foglalni” with the stay complete → the booking path (deposit + name), never the stay asked again',async()=>{
 const r=await turn(7);
 assert.equal(r.source,'accept_email');
 assert.doesNotMatch(r.reply,/érkezés és távozás dátumát/);
 assert.deepEqual({a:r.facts.arrival,d:r.facts.departure,ad:r.facts.adults,ch:r.facts.children},{a:'2027-04-14',d:'2027-04-18',ad:3,ch:2});
});
test('other booking-wish wordings also go to the booking path',async()=>{
 for(const w of ['Szeretnénk lefoglalni.','Akkor foglalni szeretnék.','Akarok foglalni.']){
  const r=await voiceTurn({utterances:[...U.slice(1,3),w],clock,offerFn,intake:true});
  assert.equal(r.source,'accept_email',w);
 }
});
test('tub reply: one day outside, other languages; days inside unchanged',()=>{
 const stay={arrival:'2027-04-14',departure:'2027-04-18',guests:5};
 const one=parseTubRequest('Dézsát is kérünk ötödikére.',stay);assert.deepEqual(one.outside,[5]);
 assert.match(tubReply(one,'hu'),/^Ez a nap \(5\.\) nem esik/);
 assert.match(tubReply(one,'en'),/outside the stay \(April 14–18\)/);
 const ok=parseTubRequest('Dézsát is kérünk tizenötödikére.',stay);assert.deepEqual(ok.days,['2027-04-15']);assert.deepEqual(ok.outside,[]);
 const none=parseTubRequest('Dézsát is szeretnénk.',stay);assert.match(tubReply(none,'hu'),/Melyik napokra szeretné\?/);
});

// Owner's retest 2026-12-06 11:23Z: accepted first, then the tub; „Tizennégyikére” (recognizer's form of 14th) was not
// read; the second day answer („Tizedik évre, és tizenötödik évre.”) restarted the stay summary.
const V=['2027. április 14-től 18-ig szeretnénk jönni. Három felnőtt és két gyermek. A gyermekek ööö, négy és hat évesek.','Deluxe faházat szeretnék.','Igen, szeretném lefoglalni.','Dézsát is szeretnék foglalni.','Tizennégyikére és ötödikére.','Tizedik évre, és tizenötödik évre.','Kovács Teszt vagyok.'];
const vt=n=>voiceTurn({utterances:V.slice(0,n),clock,offerFn,intake:true});
test('retest: „Tizennégyikére” is April 14; the 5th is named as outside',async()=>{
 const r=await vt(5);assert.equal(r.source,'tub');assert.match(r.reply,/április 14\./);assert.match(r.reply,/Ez a nap \(5\.\) nem esik/);
});
test('retest: the second day answer stays a tub turn (no stay summary), the earlier wrong day is not repeated',async()=>{
 const r=await vt(6);assert.equal(r.source,'tub');assert.match(r.reply,/április 14\. és április 15\./);
 assert.doesNotMatch(r.reply,/keresnek szállást/);assert.doesNotMatch(r.reply,/\(5\.\)/);
});
test('retest: the name after the tub → the e-mail is asked, not the stay',async()=>{
 const r=await vt(7);assert.equal(r.source,'ask_email');
});
test('tub after an accepted booking, days fine → the name and e-mail asked again',async()=>{
 const r=await voiceTurn({utterances:[...V.slice(0,4),'Tizennegyedikére.'],clock,offerFn,intake:true});
 assert.equal(r.source,'tub');assert.match(r.reply,/április 14\..*rögzítettem a foglaláshoz.*mondja meg a nevét/);
});

// Owner 2026-12-06: after the tub detour the booking goes on – the tub attached, the contact details asked again.
test('tub detour after the booking wish: „A dézsaigényt rögzítettem a foglaláshoz.” + name and e-mail; with the name given, only the e-mail',async()=>{
 const B=V.slice(0,3);
 const a=await voiceTurn({utterances:[...B,'Dézsát is szeretnék.','Tizennegyedikére és tizenötödikére.'],clock,offerFn,intake:true});
 assert.equal(a.source,'tub');assert.match(a.reply,/A dézsaigényt rögzítettem a foglaláshoz\. Kérem, mondja meg a nevét, majd lassan és tagoltan az e-mail-címét\.$/);
 const b=await voiceTurn({utterances:[...B,'Kovács Teszt vagyok.','Dézsát is kérünk tizenötödikére.'],clock,offerFn,intake:true});
 assert.match(b.reply,/A dézsaigényt rögzítettem a foglaláshoz\. Kérem, most mondja meg lassan és tagoltan az e-mail-címét is\.$/);
 const c=await voiceTurn({utterances:[...V.slice(0,2),'Dézsát is kérünk tizenötödikére.'],clock,offerFn,intake:true});
 assert.doesNotMatch(c.reply,/rögzítettem a foglaláshoz/,'no booking wish yet → no contact question');
});
