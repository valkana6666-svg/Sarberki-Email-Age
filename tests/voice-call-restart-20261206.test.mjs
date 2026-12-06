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
test('retest: „Tizennégyikére” is April 14; in the booking the summary names the 5th as outside',async()=>{
 const r=await vt(5);assert.equal(r.source,'tub');assert.match(r.reply,/A faház mellé dézsafürdőt is kért: április 14\./);assert.match(r.reply,/A\(z\) 5\. nap nem esik a tartózkodás idejére/);
 assert.match(r.reply,/mondja meg a nevét/);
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
 assert.equal(r.source,'tub');assert.match(r.reply,/^Összefoglalom a foglalási igényét: Deluxe faház.*A faház mellé dézsafürdőt is kért: április 14\..*mondja meg a nevét/);
});

// Owner 2026-12-06: booking wish, then the tub – only the missing tub days are asked („the cabin booking is taken”); when
// clear, the whole booking is read back once with the tub days, then the name and e-mail (only the e-mail if named).
test('tub in the booking: days missing → „felvettük” + which days; a wrong day → only the day question; clear → summary + contact',async()=>{
 const B=V.slice(0,3),go=u=>voiceTurn({utterances:[...B,...u],clock,offerFn,intake:true});
 const a=await go(['Dézsát is szeretnék.']);
 assert.match(a.reply,/^A faházfoglalási igényét felvettük\. A dézsa öt főre.*melyik napokra szeretné a dézsát\.$/);
 const b=await go(['Dézsát is szeretnék.','Ötödikére.']);
 assert.match(b.reply,/^A megadott nap \(5\.\) nem esik a tartózkodás idejére/);assert.doesNotMatch(b.reply,/felvettük/);
 const c=await go(['Dézsát is szeretnék.','Ötödikére.','Tizennegyedikére és tizenötödikére.']);
 assert.match(c.reply,/^Összefoglalom a foglalási igényét: Deluxe faház, .*négy éj, öt fő \(három felnőtt, két gyermek\), a szállás ára kétszázhetvennyolc ezer hatszáz forint\. A faház mellé dézsafürdőt is kért: április 14\. és április 15\., öt főre, összesen hatvan ezer forint/);
 assert.match(c.reply,/kérem, mondja meg a nevét, majd lassan és tagoltan az e-mail-címét\.$/);
 const d=await go(['Kovács Teszt vagyok.','Dézsát is kérünk tizenötödikére.']);
 assert.match(d.reply,/^Összefoglalom.*Kérem, most mondja meg lassan és tagoltan az e-mail-címét is\.$/);
 const e=await voiceTurn({utterances:[...V.slice(0,2),'Dézsát is kérünk tizenötödikére.'],clock,offerFn,intake:true});
 assert.doesNotMatch(e.reply,/Összefoglalom|felvettük/,'no booking wish yet → the plain tub answer');
});

// Owner's call 2026-12-06 11:40: „Igen, és dézsát is” was not a booking wish; the 15th replaced the 14th; „azt
// rögzítette?” asked the days again and then the name and e-mail already given.
const W=['Április 14-étől 18-áig jönnénk. Három felnőtt, két gyermek. A gyermek négy és hat évesek.','Deluxe. Deluxe faházat szeretnénk.','Igen, és dézsát is szeretnénk.','Tizennegyedikére és ötödikére.','Április 15-ére és 15-ére szeretném a dézsát.','Rendben. Szeretnék foglalni.','Nagy Péter a név.','Az e-mail cím: teszt kukac gmail.com.','Dézsa fürdőt is foglaltam, azt rögzítette?'];
const wt=n=>voiceTurn({utterances:W.slice(0,n),clock,offerFn,intake:true});
test('11:40 call: „Igen, és dézsát is” → in the booking, only the tub days asked',async()=>{
 assert.match((await wt(3)).reply,/^A faházfoglalási igényét felvettük\./);
});
test('11:40 call: the days of several tub sentences are merged (14 + 15)',async()=>{
 const r=await wt(5);assert.match(r.reply,/A faház mellé dézsafürdőt is kért: április 14\. és április 15\., öt főre, összesen hatvan ezer forint/);
 const a=await wt(6);assert.equal(a.source,'accept_email');assert.match(a.reply,/A dézsát is felírtam \(április 14\. és április 15\.\)\. A foglaló csak a faházra vonatkozik: a dézsa díját, összesen hatvan ezer forintot, a helyszínen külön kell fizetni\. A foglaláshoz/);
});
test('11:40 call: „azt rögzítette?” → confirmed with the days; name and e-mail not asked again',async()=>{
 const r=await wt(9);assert.equal(r.source,'tub');
 assert.match(r.reply,/^Igen, a dézsát felírtam: április 14\. és április 15\./);
 assert.match(r.reply,/már megadta: ezekkel rögzíthetem a foglalási igényt\?$/);
 assert.doesNotMatch(r.reply,/melyik napokra|mondja meg a nevét/);
});

// Owner's call 2026-12-06 12:06: „…és dézsa is érdekelne” got the name question; „A dézsát csak április 14-től 15-éig
// szeretném.” was read as a new stay → „melyik év?”.
const X=['Deluxe faházat szeretnék. Április 14-től 18-ig. Három felnőtt, két gyermek. A gyermeknek négy és hat évesek.','Igen, szeretném lefoglalni, és dézsa is érdekelne.'];
const xt=u=>voiceTurn({utterances:[...X,...u],clock,offerFn,intake:true});
test('12:06 call: booking yes + tub interest → the deposit, then only the tub days asked (no name yet)',async()=>{
 const r=await xt([]);assert.match(r.reply,/A faházfoglalási igényét felvettük\..*melyik napokra szeretné a dézsát\.$/);assert.doesNotMatch(r.reply,/nevét/);
});
test('12:06 call: „április 14-től 15-éig” is the tub (24 hours from the 14th), never a new stay or a year question',async()=>{
 const r=await xt(['A dézsát csak ööö, április 14-től 15-éig szeretném.']);
 assert.equal(r.source,'tub');assert.doesNotMatch(r.reply,/melyik év/);
 assert.match(r.reply,/A faház mellé dézsafürdőt is kért: április 14\., öt főre, összesen harminc ezer forint.*mondja meg a nevét/);
 const b=await xt(['Tizennegyedikére és tizenötödikére.']);assert.equal(b.source,'tub');assert.match(b.reply,/április 14\. és április 15\./);
});
test('a stay sentence with a range and a tub stays a stay',async()=>{
 const {isTubRequest}=await import('../shared-core/voice-tub.mjs');
 assert.equal(isTubRequest('Április 14-től 18-ig jönnénk három felnőttel, dézsát is kérünk.'),false);
 assert.equal(isTubRequest('A dézsát április 14-től 15-ig kérjük.'),true);
});

// Owner 2026-12-06: with a tub, the guest must hear that the deposit covers the cabin only and the tub is paid on site.
test('tub wished at the booking yes: the deposit is said to cover the cabin only, the tub is paid on site, days still asked',async()=>{
 const r=await xt([]);
 assert.match(r.reply,/a foglaló csak a faházra vonatkozik, a dézsát a helyszínen külön kell fizetni\./);
 assert.match(r.reply,/melyik napokra szeretné a dézsát\.$/);
});
