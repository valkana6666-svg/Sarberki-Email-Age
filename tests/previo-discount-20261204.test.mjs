// Owner 2026-12-04 („kezdd a százalék gombbal”): the Previo „%” button as one API discount line (TEST only, switch OFF).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseAccountItems,discountPlan,discountItemXml,discountName} from '../shared-core/previo-discount-line.mjs';
import {previoDiscountService} from '../shared-core/server-previo-discount.mjs';
const item=(coaId,name,price,count,type,seg,rate)=>`<item><coaId>${coaId}</coaId><count>${count}</count><name>${name}</name><price>${price}</price><itemType>${type}</itemType><segId>${seg}</segId><vat><vatId>1</vatId><rate>${rate}</rate><label>${rate} %</label></vat></item>`;
const ACC=item(1,'Szálláshely szolgáltatás (szoba: 11)',73000,5,1,20,5),TAX=item(2,'Idegenforgalmi adó (vendég: 4)',2200,5,4,6,0);
const PREVIO_LINE=item(3,'Kedvezmény 20 % - Szállás',-73000,1,9,14,5);
test('plan = Previo\'s own „%” line: 20 % of the accommodation lines only, VAT of the stay, tourist tax untouched',()=>{
 const p=discountPlan({items:parseAccountItems(`<account>${ACC}${TAX}</account>`),pct:20});
 assert.deepEqual(p,{ok:true,pct:20,name:'Kedvezmény 20 % - Szállás',amount:73000,accommodation:365000,vatRate:5,totalBefore:376000,totalAfter:303000});
 assert.equal(discountItemXml({comId:'9001',plan:p}),'<comId>9001</comId><currency><code>HUF</code></currency><account><item><name>Kedvezmény 20 % - Szállás</name><count>1</count><price>-73000</price><taxRate>5</taxRate><segId>14</segId></item></account>');
 assert.equal(discountPlan({items:parseAccountItems(ACC.replace('73000','37714.285714286').replace('<count>5','<count>7')),pct:20}).amount,52800);
});
test('never a second discount: an existing discount line or a price that already carries our deduction',()=>{
 assert.equal(discountPlan({items:parseAccountItems(ACC+TAX+PREVIO_LINE),pct:20}).reason,'ALREADY_DISCOUNTED');
 assert.equal(discountPlan({items:parseAccountItems(ACC),note:'Visszatérő vendég. 20 százalék törzsvendég kedvezmény jár neki. Az árból a 20 százalék már le lett vonva (25200 Ft).',pct:20}).reason,'PRICE_ALREADY_DISCOUNTED');
 assert.equal(discountPlan({items:parseAccountItems(ACC),note:' Árbontás. Hetedik éjszaka ingyen 1 éjszaka levonva 37800 Ft.',pct:20}).reason,'PRICE_ALREADY_DISCOUNTED');
 assert.equal(discountPlan({items:parseAccountItems(TAX),pct:20}).reason,'NO_ACCOMMODATION_LINE');
 assert.equal(discountPlan({items:parseAccountItems(ACC+item(4,'Szállás 2',100,1,1,20,27)),pct:20}).reason,'ACCOMMODATION_VAT_UNCLEAR');
 for(const pct of [0,10,15,25,30,51,12.5,'20'])assert.equal(discountPlan({items:parseAccountItems(ACC),pct}).reason,'DISCOUNT_PCT_INVALID','owner 12-04: only 20 %');
 assert.equal(discountName(20),'Kedvezmény 20 % - Szállás');
});
const ENV={PREVIO_DISCOUNT:'test-only',PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:'k'.repeat(32)};
function previo({added=true,note=''}={}){
 const calls=[];let items=ACC+TAX;
 const f=async(url,o)=>{const m=url.split('/').pop();calls.push({m,body:o.body,headers:o.headers});
  if(m==='searchReservations')return new Response(`<reservations><reservation><resId>555</resId><comId>9001</comId><statusId>2</statusId><note>${note}</note></reservation></reservations>`);
  if(m==='getAccountItems')return new Response(`<account>${items}</account>`);
  if(m==='addAccountItem'){if(added)items+=PREVIO_LINE;return new Response('<hotelAccount><account><item><name>x</name></item></account></hotelAccount>');}
  return new Response('<error><code>9</code></error>');};
 return {calls,f};
}
const Q={resId:555,arrival:'2027-03-10',departure:'2027-03-15'};
test('service: OFF by default, TEST 73521 only; write once after a fresh read, read back',async()=>{
 for(const env of [{},{...ENV,PREVIO_DISCOUNT:'on'},{...ENV,PREVIO_HOTEL_ID:'753011'},{...ENV,PREVIO_API_KEY:''}])assert.equal(previoDiscountService(env,()=>{}),null);
 const {calls,f}=previo();const s=previoDiscountService(ENV,f);
 assert.equal((await s.preview({...Q,pct:20})).amount,73000);
 assert.ok(!calls.some(c=>c.m==='addAccountItem'),'preview never writes');
 const r=await s.apply({...Q,pct:20,expectedAmount:73000});assert.equal(r.status,'added');
 const adds=calls.filter(c=>c.m==='addAccountItem');assert.equal(adds.length,1);
 assert.match(adds[0].body,/<hotId>73521<\/hotId><comId>9001<\/comId>.*<price>-73000<\/price><taxRate>5<\/taxRate><segId>14<\/segId>/);
 assert.equal(adds[0].headers['X-Previo-Hotel-Id'],'73521');
 await assert.rejects(s.apply({...Q,pct:20,expectedAmount:73000}),{code:'ALREADY_DISCOUNTED'},'a second press adds nothing');
});
test('service: changed amount, unverified write and already-discounted price stop safely',async()=>{
 let p=previo();await assert.rejects(previoDiscountService(ENV,p.f).apply({...Q,pct:20,expectedAmount:70000}),{code:'DISCOUNT_CHANGED'});
 assert.ok(!p.calls.some(c=>c.m==='addAccountItem'));
 p=previo({added:false});await assert.rejects(previoDiscountService(ENV,p.f).apply({...Q,pct:20,expectedAmount:73000}),{code:'PREVIO_WRITE_UNCERTAIN'});
 p=previo({note:'Törzsvendég kedvezmény 20 százalék levonva 25200 Ft.'});await assert.rejects(previoDiscountService(ENV,p.f).apply({...Q,pct:20,expectedAmount:73000}),{code:'PRICE_ALREADY_DISCOUNTED'});
});
test('endpoint wiring: approval role, TEST only, own switch',()=>{
 const bc=readFileSync('netlify/functions/booking-cases.mjs','utf8');
 assert.match(bc,/'test-mailbox-final-letter','test-mailbox-discount'\]\.includes\(input\.action\)\?session\.protectedApproval/);
 assert.match(bc,/const service=live\?null:previoDiscountService\(env,fetchImpl\);if\(!service\)return cookieResponse\(409,\{error:'DISCOUNT_DISABLED'\}\)/);
 assert.match(bc,/input\.action==='test-mailbox-discount-preview'[\s\S]{0,200}\|\|live\|\|/);
});
