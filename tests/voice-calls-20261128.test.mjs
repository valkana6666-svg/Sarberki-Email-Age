// Owner 2026-11-28 („tanítgatni kellene”) – from the TEST agent's own calls of 11-27/28.
import test from 'node:test';import assert from 'node:assert/strict';
import {voiceFacts,speakable} from '../shared-core/voice-turn.mjs';
const clock=()=>new Date('2026-11-27T16:00:00Z');
test('„április 6-tól 10-ig” (month starting with an accented letter) is understood – also „ápr.” and „április 6. és 10. között”',()=>{
 for(const t of ['Deluxe április 6-tól 10-ig két felnőtt','Deluxe április 6-tól április 10-ig két felnőtt','Deluxe ápr. 6-tól 10-ig két felnőtt','Deluxe április 6. és 10. között két felnőtt'])
  assert.deepEqual(voiceFacts([t],{clock}).facts,{arrival:'2027-04-06',departure:'2027-04-10',adults:2,children:0,cabin:'deluxe'},t);
 assert.equal(voiceFacts(['Deluxe március 6-tól 10-ig két felnőtt'],{clock}).facts.arrival,'2027-03-06');
});
test('ticket prices with a thousands space („7 500”, „11 250”) are spoken as words, years stay',()=>{
 const s=speakable('felnőtteknek 7 500, a heti jegy 32 500, rekord 11 250 forint, 2027. március 4. és 30000 forint, 2 500.');
 assert.match(s,/hét ezer ötszáz.*harminckét ezer ötszáz.*tizenegy ezer kétszázötven forint/);assert.doesNotMatch(s,/\d/);assert.match(s,/kétezer-huszonhét március negyedike/);
});
// Owner 2026-11-28: „Ha minden információt ki tud venni az első mondatból, akkor vegyen ki belőle, ne kérdezzen vissza.”
const FIRST=[
 ['Jó napot kívánok! Szeretnék érdeklődni, 2027. március 10-étől 14-éig. Deluxe faházat szeretnék négy felnőttel és két gyermekkel. A gyermek öt éves és hét éves gyermekek.',{arrival:'2027-03-10',departure:'2027-03-14',adults:4,children:2,cabin:'deluxe'}],
 ['Szeretnék foglalni Deluxe faházat 2027. március 3-tól március 8-ig, három felnőtt és két gyermek, az egyik négy éves, a másik három éves.',{arrival:'2027-03-03',departure:'2027-03-08',adults:3,children:2,cabin:'deluxe'}],
 ['Deluxe faházat szeretnék április 6-tól 10-ig négy felnőtt és két gyerek, a gyerekek 8 és 12 évesek.',{arrival:'2027-04-06',departure:'2027-04-10',adults:4,children:2,cabin:'deluxe'}],
 ['Jó napot, VIP faházat kérnék május 15-étől 20-áig két felnőttnek.',{arrival:'2027-05-15',departure:'2027-05-20',adults:2,children:0,cabin:'vip'}],
 ['Családi faházat szeretnék június elsejétől ötödikéig, két felnőtt, két gyerek, három és öt évesek.',{arrival:'2027-06-01',departure:'2027-06-05',adults:2,children:2,cabin:'family'}],
 ['Szia, Deluxe házat foglalnék július tizedikétől tizenötödikéig négy főre, négy felnőtt.',{arrival:'2027-07-10',departure:'2027-07-15',adults:4,children:0,cabin:'deluxe'}],
 ['Szeretnék szállást április hatodikától április tizedikéig, Deluxe, két felnőtt és egy gyermek, aki hat éves.',{arrival:'2027-04-06',departure:'2027-04-10',adults:2,children:1,cabin:'deluxe'}],
 ['Augusztus 3-tól 7-ig Deluxe faház, két felnőtt, gyerek nincs.',{arrival:'2027-08-03',departure:'2027-08-07',adults:2,children:0,cabin:'deluxe'}],
 ['Jó napot kívánok, a Deluxe faház érdekelne október 10-től október 12-ig három felnőttnek.',{arrival:'2027-10-10',departure:'2027-10-12',adults:3,children:0,cabin:'deluxe'}],
 ['Egy VIP faházat szeretnék 2027 április 20-tól 25-ig, öt felnőtt.',{arrival:'2027-04-20',departure:'2027-04-25',adults:5,children:0,cabin:'vip'}],
 ['Deluxe faház kéne nekünk szeptember elsejétől negyedikéig, két felnőtt meg két gyerek, nyolc és tíz évesek.',{arrival:'2027-09-01',departure:'2027-09-04',adults:2,children:2,cabin:'deluxe'}]];
test('a complete first sentence gives every fact and the offer at once – no question back',async()=>{
 const {voiceTurn}=await import('../shared-core/voice-turn.mjs');
 for(const [said,want] of FIRST){
  const f=voiceFacts([said],{clock}).facts;assert.ok(f,said);for(const [k,v] of Object.entries(want))assert.equal(f[k],v,said+' '+k);
  let asked=0;const r=await voiceTurn({utterances:[said],clock,offerFn:async()=>{asked++;return {status:'UNKNOWN'};}});
  assert.equal(asked,1,'availability checked on the first turn: '+said);
  assert.doesNotMatch(r.reply,/mondja meg|hány felnőtt|melyik háztípus|életkor/i,'no question back: '+said);
 }
});
test('owner 2026-11-28: boats – „Csónakot nem lehet használni, de robot etetőhajót igen.” (4 languages)',async()=>{
 const {voiceTurn}=await import('../shared-core/voice-turn.mjs');
 for(const [q,a] of [['Csónakot lehet használni?',/^Csónakot nem lehet használni, de robot etetőhajót igen\.$/],['Lehet etetőhajót használni?',/robot etetőhajót igen/],['Can we use a boat?',/bait boat is allowed/],['Darf man ein Boot benutzen?',/Futterboot ist aber erlaubt/]])
  assert.match((await voiceTurn({utterances:[q],clock})).reply,a,q);
});
// Owner's call 2026-11-28 21:34 (Nagy Sándor): price asked again → only the price; „Igen, szeretném.” → booking steps;
// the name alone → asks for the e-mail; long amounts in natural groups (the agent mangled „…ötszáz” once).
test('Nagy Sándor call: price only, plain yes accepted, name alone asks for the e-mail, amounts in groups',async()=>{
 const {voiceTurn}=await import('../shared-core/voice-turn.mjs');
 const OFFER={status:'AVAILABLE',total:320500,deposit:157500,depositPct:50,arrival:'2027-03-20',text:'Jó hír: 2027. március 20. – 2027. március 25. között (5 éj, 4 fő) a kért háztípusban (Deluxe) jelenleg van szabad hely.\nÁr: 320 500 Ft (szállás + IFA).'};
 const U=['Ühüm. Ööö, szeretnék érdeklődni, hogy van-e szabad Deluxe faház, ööö, március 20-tól 25-éig, ööö, két felnőtt és két gyerek érkezne. A gyerek-- gyermekek kettő és ööö, négy évesek.','Mondják ezt, mennyibe kerül?','Igen, szeretném.','Nagy Sándor.'];
 const turn=n=>voiceTurn({utterances:U.slice(0,n),clock:()=>new Date('2026-11-28T21:00:00Z'),offerFn:async()=>OFFER,intake:true});
 assert.match((await turn(1)).reply,/^Jó hír: kétezer-huszonhét március huszadika.*Ár: háromszázhúsz ezer ötszáz forint\. Szeretné lefoglalni\?$/);
 assert.equal((await turn(2)).reply,'Ár: háromszázhúsz ezer ötszáz forint. Szeretné lefoglalni?');
 const yes=await turn(3);assert.equal(yes.source,'accept_email');assert.match(yes.reply,/százötvenhét ezer ötszáz forintot.*mondja meg a nevét/);
 const name=await turn(4);assert.equal(name.source,'ask_email');assert.match(name.reply,/e-mail-címét is/);
 // A yes after the booking is saved, or a name before any yes, is not taken as a booking step.
 assert.notEqual((await voiceTurn({utterances:U.slice(0,3),clock:()=>new Date('2026-11-28T21:00:00Z'),offerFn:async()=>OFFER,intake:true,booked:true})).source,'accept_email');
 assert.notEqual((await voiceTurn({utterances:[U[0],'Nagy Sándor.'],clock:()=>new Date('2026-11-28T21:00:00Z'),offerFn:async()=>OFFER,intake:true})).source,'ask_email');
 // „Is it free and how much?” is not a price-only question.
 assert.match((await voiceTurn({utterances:[U[0],'Szabad még és mennyibe kerül?'],clock:()=>new Date('2026-11-28T21:00:00Z'),offerFn:async()=>OFFER,intake:true})).reply,/^Jó hír/);
});
// Owner 2026-11-28 (calls of 11-27): the read-back must not sound as if the name were the e-mail address.
test('read-back: name and e-mail in two separate sentences (4 languages)',async()=>{
 const src=(await import('node:fs')).readFileSync(new URL('../shared-core/voice-request.mjs',import.meta.url),'utf8');
 for(const s of ["'A név: '+n+'. '","Az e-mail-cím: ${m}.","'Der Name: '+n+'. '","'The name: '+n+'. '","'Ime: '+n+'. '"])assert.ok(src.includes(s),s);
 assert.doesNotMatch(src,/n\+', '\}az e-mail-cím/,'the old „Név, az e-mail-cím:” form is gone');
});
