// Owner 2026-12-06: one Pushover 12 hours before a system option (still an option) expires. Synthetic XML, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {expiringOwnOptions,expiryReminderText,cancelExpiredOptions,hotelLocalNow,cabinNameOfUnit} from '../shared-core/server-previo-option-expiry.mjs';

const NOW=Date.parse('2026-12-07T23:50:00Z'); // the run whose window (12:35, 12:50] Budapest holds 12:44
const res=({resId=118916135,status=1,expires='2026-12-08 12:44:26',note='Chatből érkezett. A vendég véglegesítette.',voucher='SC-E4E4AE3834A87261',obj=2392197}={})=>
 `<reservation><resId>${resId}</resId><voucher>${voucher}</voucher><statusId>${status}</statusId><optionExpiration>${expires}</optionExpiration>`+
 `<term><from>2027-09-13 14:00:00</from><to>2027-09-16 10:00:00</to></term><object><objId>${obj}</objId></object><gNote>${note}</gNote></reservation>`;
const xml=(...r)=>`<reservations>${r.join('')}</reservations>`;

test('exactly one 15-minute run holds the 12-hour mark',()=>{
 const hits=[];for(let m=-60;m<=60;m+=15)if(expiringOwnOptions(xml(res()),NOW+m*60000).length)hits.push(m);
 assert.equal(hits.length,1);
});
test('only the system\'s own, unconfirmed options; manual, confirmed, cancelled are not reminded',()=>{
 for(const r of [res({status:2}),res({status:7}),res({note:'Kézzel rögzítve'}),res({voucher:'ABC-1'})])
  assert.equal(expiringOwnOptions(xml(r),NOW).length,0);
 assert.equal(expiringOwnOptions(xml(res({note:'Telefonról érkezett.'})),NOW).length,1);
});
test('the text: cabin type, dates, expiry, booking number – no guest data',()=>{
 const [r]=expiringOwnOptions(xml(res()),NOW);
 const t=expiryReminderText(r);
 assert.match(t,/Deluxe, 2027\.09\.13\. – 2027\.09\.16\., lejárat 2026\.12\.08\. 12:44, foglalási szám SC-E4E4AE3834A87261/);
 assert.match(t,/a rendszer lemondja/);
 assert.equal(cabinNameOfUnit('7/C'),'Osztott apartman');assert.equal(cabinNameOfUnit('1'),'VIP');
});
test('the scheduled job sends it once with the read it already makes, and still cancels nothing early',async()=>{
 const sent=[];
 const fetchImpl=async()=>({ok:true,text:async()=>xml(res())});
 const r=await cancelExpiredOptions({env:{OPTION_EXPIRY_CANCEL:'test-only',PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:'x'.repeat(20)},fetchImpl,now:()=>NOW,
  writer:{setStatus:async()=>{throw Error('must not cancel');}},notify:async(env,f,m)=>{sent.push(m);return true;}});
 assert.equal(sent.length,1);assert.deepEqual(r.reminded,[118916135]);assert.equal(r.checked,0);
 assert.ok(hotelLocalNow(NOW).startsWith('2026-12-08 00:50'));
});
