// Owner 2026-11-22 (PERM-20261122-OPTION-EXPIRY-CANCEL): expired options the system created are cancelled in Previo
// TEST. Synthetic only: no network, fictional data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {expiredOwnOptions,cancelExpiredOptions,hotelLocalNow,EXPIRY_MAX_PER_RUN} from '../shared-core/server-previo-option-expiry.mjs';

const NOW=Date.parse('2026-11-22T12:30:00Z'); // 13:30 in Budapest
const res=(resId,voucher,status,exp,note='Systém - Chatből érkezett. A vendég véglegesítette')=>`<reservation><resId>${resId}</resId><voucher>${voucher}</voucher><status><statusId>${status}</statusId></status>${exp?`<optionExpiration>${exp}</optionExpiration>`:''}<gNote>${note}</gNote></reservation>`;
const xml=rows=>'<?xml version="1.0"?><reservations>'+rows.join('')+'</reservations>';
const OWN='SC-0123456789ABCDEF',OWN2='SC-0123456789ABCDE0';

test('hotel-local clock (Budapest, winter +1 h, summer +2 h)',()=>{
 assert.equal(hotelLocalNow(NOW),'2026-11-22 13:30:00');
 assert.equal(hotelLocalNow(Date.parse('2027-07-01T10:00:00Z')),'2027-07-01 12:00:00');
});

test('only the system\'s own, still-option, expired (+15 min grace) bookings are due',()=>{
 const t=xml([
  res(1,OWN,1,'2026-11-21T10:06:23'),          // expired yesterday → due
  res(2,OWN,1,'2026-11-22 13:10:00'),          // expired 20 min ago → due
  res(3,OWN,1,'2026-11-22 13:20:00'),          // 10 min ago: inside the grace → not yet
  res(4,OWN,1,'2026-11-22 14:10:31'),          // not expired
  res(5,OWN,2,'2026-11-20 10:00:00'),          // confirmed → never
  res(6,'20260010',1,'2026-11-20 10:00:00'),   // made by hand in Previo → never
  res(7,OWN,7,'2026-11-20 10:00:00'),          // already cancelled
  res(8,OWN,1,null),                           // no expiry → never
  res(9,OWN,1,'garbage')]);
 assert.deepEqual(expiredOwnOptions(t,NOW).map(r=>r.resId),[1,2]);
});

test('off without its own switch or on another property; cancels, reads back, caps the run',async()=>{
 const env={OPTION_EXPIRY_CANCEL:'test-only',PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:'k'.repeat(20)};
 const calls=[];const writer={setStatus:async a=>{calls.push(a);return {ok:true};}};
 assert.equal((await cancelExpiredOptions({env:{...env,OPTION_EXPIRY_CANCEL:''},writer,now:()=>NOW})).status,'off');
 assert.equal((await cancelExpiredOptions({env:{...env,PREVIO_HOTEL_ID:'753011'},writer,now:()=>NOW})).status,'off');
 assert.equal((await cancelExpiredOptions({env,writer:null,now:()=>NOW})).status,'off');
 let cancelled=new Set();
 const rows=()=>xml([...Array(8)].map((_,i)=>res(100+i,OWN,cancelled.has(100+i)?7:1,'2026-11-21 10:00:00')).concat(res(200,OWN,2,'2026-11-21 10:00:00')));
 const fetchImpl=async()=>new Response(rows());
 const w={setStatus:async a=>{calls.push(a);if(a.resId!==101)cancelled.add(a.resId);return {ok:true};}};
 const r=await cancelExpiredOptions({env,writer:w,fetchImpl,now:()=>NOW});
 assert.equal(r.status,'ran');assert.equal(r.checked,EXPIRY_MAX_PER_RUN);
 assert.deepEqual(calls.map(c=>[c.resId,c.status]),[100,101,102,103,104].map(i=>[i,'cancelled']));
 assert.deepEqual(r.results.map(x=>[x.resId,x.cancelled]),[[100,true],[101,false],[102,true],[103,true],[104,true]],'101: Previo did not show 7 → not counted');
 // An unreadable Previo → nothing is written.
 calls.length=0;
 assert.equal((await cancelExpiredOptions({env,writer:w,fetchImpl:async()=>new Response('<error>x</error>'),now:()=>NOW})).status,'unknown');
 assert.equal(calls.length,0);
 // A failed write is reported, not retried in the same run.
 const bad={setStatus:async()=>{throw Object.assign(Error('x'),{code:'PREVIO_WRITE_FAILED'});}};
 const r2=await cancelExpiredOptions({env,writer:bad,fetchImpl:async()=>new Response(xml([res(1,OWN,1,'2026-11-21 10:00:00')])),now:()=>NOW});
 assert.deepEqual(r2.results,[{resId:1,voucher:OWN,write:'failed',code:'PREVIO_WRITE_FAILED'}]);
});

test('#9 7081585610: an option confirmed or extended after the first read is not cancelled (fresh re-read before each write)',async()=>{
 const env={OPTION_EXPIRY_CANCEL:'test-only',PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:'k'.repeat(20)};
 let reads=0;const calls=[];
 // First read: 1, 2, 3 all expired options. Before the writes: 1 confirmed by the staff, 2 extended, 3 unchanged.
 const fetchImpl=async()=>{reads++;return new Response(reads===1
  ?xml([res(1,OWN,1,'2026-11-21 10:00:00'),res(2,OWN,1,'2026-11-21 10:00:00'),res(3,OWN,1,'2026-11-21 10:00:00')])
  :xml([res(1,OWN,2,'2026-11-21 10:00:00'),res(2,OWN,1,'2026-11-24 10:00:00'),res(3,OWN,calls.some(c=>c.resId===3)?7:1,'2026-11-21 10:00:00')]));};
 const r=await cancelExpiredOptions({env,writer:{setStatus:async a=>{calls.push(a);return {ok:true};}},fetchImpl,now:()=>NOW});
 assert.deepEqual(calls.map(c=>c.resId),[3],'only the still-expired option is written');
 assert.deepEqual(r.results.map(x=>[x.resId,x.write]),[[1,'skipped'],[2,'skipped'],[3,'sent']]);
 assert.equal(r.results[2].cancelled,true);
 // An unreadable re-read never writes.
 calls.length=0;reads=0;
 const flaky=async()=>{reads++;return new Response(reads===1?xml([res(5,OWN,1,'2026-11-21 10:00:00')]):'<error>x</error>');};
 const r2=await cancelExpiredOptions({env,writer:{setStatus:async a=>{calls.push(a);}},fetchImpl:flaky,now:()=>NOW});
 assert.equal(calls.length,0);assert.equal(r2.results[0].write,'skipped');
});

test('owner 2026-11-23 („B”): an option without a system note (blank or staff-edited) is never cancelled',()=>{
 const t=xml([res(1,OWN,1,'2026-11-21 10:00:00'),res(2,OWN,1,'2026-11-21 10:00:00',''),res(3,OWN,1,'2026-11-21 10:00:00','Személyzet átírta')]);
 assert.deepEqual(expiredOwnOptions(t,NOW).map(r=>r.resId),[1]);
});

test('the chat pre-fill note carries the „Chatből” marker the auto-cancel relies on',async()=>{
 const {prefillNote}=await import('../shared-core/server-chat-prefill.mjs');
 for(const r of [null,{status:'eligible',lastStay:'2025-08-13',pct:20},{status:'possible',lastStay:'2025-08-13',pct:20}])assert.match(prefillNote(r,{returningDiscount:{amount:1}}),/^Chatből/);
});

// Owner 2026-12-02 (PERM-20261202-PHONE-EXPIRY-CANCEL): „A 48 órás lemondási opció telefonos foglalásra is legyen igaz.”
test('phone and (owner 2026-12-02) e-mail-path options expire the same way; confirmed and hand-made ones never',()=>{
 const t=xml([
  res(21,OWN,1,'2026-11-21 10:00:00','Systém - Telefonról érkezett. A hívó elfogadta az ajánlatot.'), // phone → due
  res(22,OWN2,1,'2026-11-21 10:00:00','A napi kezelőből érkezett. Árbontás.'),                          // e-mail path → due (owner 2026-12-02)
  res(23,OWN,2,'2026-11-21 10:00:00','Systém - Telefonról érkezett.'),                                  // confirmed → never
  res(24,'20260011',1,'2026-11-21 10:00:00','Telefonról érkezett.')]);                                  // hand-made → never
 assert.deepEqual(expiredOwnOptions(t,NOW).map(r=>r.resId),[21,22]);
});
