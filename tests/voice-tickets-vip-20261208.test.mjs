// Owner's calls 2026-12-08: the ticket answer was a jumble („felnőtt/gyermek áruk rendre öt ezer/két ezer ötszáz…”) and
// the record lake was cut off; the VIP cabin upstairs was told as „three single rooms” (it is one room with three single beds).
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn,speakable} from '../shared-core/voice-turn.mjs';
import {allCabinFactTexts} from '../business/sarberki/cabin-descriptions.mjs';

test('phone: a ticket question gets both lakes, each ticket with the adult and the child price by name',async()=>{
 let asked=0;
 const r=await voiceTurn({utterances:['Érdeklődni szeretnék, hogy milyen jegyeket lehet venni a horgásztóra? Milyen horgászjegyek vannak?'],language:'hu',assistFn:async()=>{asked++;return 'x';}});
 assert.equal(r.source,'fishing_tickets');assert.equal(asked,0,'not left to the model');
 assert.match(r.reply,/^Normál tó: tizenkét órás jegy felnőtteknek öt ezer forint, gyermekeknek két ezer ötszáz forint; huszonnégy órás jegy/);
 assert.match(r.reply,/Rekord tó: tizenkét órás jegy felnőtteknek hét ezer ötszáz forint/);
 assert.match(r.reply,/heti jegy felnőtteknek negyvennyolc ezer hétszázötven forint, gyermekeknek huszonnégy ezer ötszáz forint\./);
 assert.doesNotMatch(r.reply,/\/|rendre|bérlet/);
});

// Owner 2026-12-10 (replaces 12-08 for the phone): „other tickets” = the short tickets not said yet, the passes named;
// the pass prices come on „igen” or on a pass question.
test('phone: other tickets → the short tickets, the passes named; a pass question → the three passes of both lakes',async()=>{
 const r=await voiceTurn({utterances:['Vannak még másfajta horgászjegyek is?'],language:'hu'});
 assert.match(r.reply,/tizenkét órás jegy.*huszonnégy órás jegy.*heti jegy/);assert.match(r.reply,/Éves és féléves bérlet is van/);
 const p=await voiceTurn({utterances:['Mennyibe kerül a horgászbérlet?'],language:'hu'});
 assert.match(p.reply,/első féléves bérlet felnőtteknek negyvenhárom ezer forint/);assert.match(p.reply,/második féléves bérlet felnőtteknek ötvenhárom ezer forint/);
 assert.match(p.reply,/Rekord tó: éves bérlet felnőtteknek százhuszonkilenc ezer forint/);
});

test('a number pair with a slash is said with „illetve”',()=>{
 assert.equal(speakable('Ár: 5 000/2 500 Ft.',700,'hu'),'Ár: öt ezer, illetve két ezer ötszáz forint.');
});

test('VIP cabin upstairs: a bedroom with a double bed and one bedroom with three single beds',()=>{
 const vip=[...allCabinFactTexts()].filter(l=>/VIP/.test(l)&&/emelet|fent|upstairs|oben|zgoraj/.test(l));
 assert.ok(vip.length>0);
 for(const l of vip)assert.doesNotMatch(l,/három egyszemélyes szoba|three single rooms|drei Einzelzimmer|tri enoposteljne sobe/,l);
 assert.ok(vip.some(l=>/egy hálószoba három egyszemélyes ággyal/.test(l)));
});
