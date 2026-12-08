// Owner 2026-12-08: a ticket question gets the 12-hour, 24-hour and weekly tickets; the yearly, first half-year (43 000)
// and second half-year (53 000) passes only when the guest asks for other tickets or for these passes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fishingQuestion as f} from '../fishing-rules.mjs';
import {chatAssistKnowledge} from '../shared-core/chat-assist.mjs';

test('a general ticket question: 12-hour, 24-hour and weekly, no passes',()=>{
 for(const q of ['Mennyibe kerül a horgászjegy?','How much is a fishing ticket?']){
  const a=f(q,/How/.test(q)?'en':'hu').answer;
  assert.match(a,/12 órás 5 000|12-hour 5,000/);assert.match(a,/24 órás 7 500|24-hour 7,500/);assert.match(a,/heti 32 500|weekly 32,500/);
  assert.doesNotMatch(a,/bérlet|pass|86/);
 }
});

test('other tickets asked: yearly, first and second half-year passes',()=>{
 for(const [q,l] of [['Vannak még másfajta horgászjegyek is?','hu'],['Van más jegy is?','hu'],['Are there other fishing tickets?','en'],['Gibt es andere Angelkarten?','de']]){
  const a=f(q,l).answer;
  assert.match(a,/86[ .,]000/,q);assert.match(a,/43[ .,]000/,q);assert.match(a,/53[ .,]000/,q);assert.match(a,/129[ .,]000/,q);assert.match(a,/80[ .,]000/,q);
 }
 const hu=f('Vannak még másfajta horgászjegyek?','hu').answer;
 assert.match(hu,/első féléves bérlet 43 000 \/ 21 500 Ft/);assert.match(hu,/második féléves bérlet 53 000 \/ 26 500 Ft/);assert.match(hu,/éves bérlet 86 000 \/ 43 000 Ft/);
});

test('a specific pass question lists only that; monthly or two-week: there is none',()=>{
 const y=f('Van éves bérlet?','hu').answer;assert.match(y,/éves bérlet 86 000/);assert.doesNotMatch(y,/féléves|heti/);
 const h=f('Mennyi a féléves jegy?','hu').answer;assert.match(h,/első féléves bérlet 43 000/);assert.match(h,/második féléves bérlet 53 000/);assert.doesNotMatch(h,/ éves bérlet 86/);
 assert.match(f('Van havi horgászjegy?','hu').answer,/Havi vagy kéthetes jegy nincs\./);
 assert.doesNotMatch(f('Mennyibe kerül a horgászjegy?','hu').answer,/Havi/);
 assert.doesNotMatch(f('A faház bérlők milyen horgászjegyet vehetnek?','hu').answer,/bérlet \d|éves/,'„bérlők” is not a pass question');
});

test('the AI assistant knows the passes and when to give them',()=>{
 const k=chatAssistKnowledge();
 assert.match(k,/általános kérdésre a 12 órás, a 24 órás és a heti jegyet mondd/);
 assert.match(k,/Normál tavon: 12 órás jegy felnőtteknek 5 000 Ft, gyermekeknek 2 500 Ft; 24 órás jegy felnőtteknek 7 500 Ft, gyermekeknek 3 750 Ft; heti jegy felnőtteknek 32 500 Ft, gyermekeknek 16 250 Ft\./);
 assert.match(k,/Rekord tavon: 12 órás jegy felnőtteknek 7 500 Ft, gyermekeknek 3 750 Ft; 24 órás jegy felnőtteknek 11 250 Ft, gyermekeknek 5 650 Ft/);
 assert.match(k,/első féléves bérlet felnőtteknek 43 000 Ft, gyermekeknek 21 500 Ft; második féléves bérlet felnőtteknek 53 000 Ft, gyermekeknek 26 500 Ft/);
 assert.match(k,/Tavanként külön mondatban/);
 assert.match(k,/Havi vagy kéthetes jegy nincs/);
});
