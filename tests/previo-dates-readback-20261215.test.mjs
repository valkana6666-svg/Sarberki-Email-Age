// Owner 2026-12-15 („Igen, csináld meg”): a new Previo option counts as written only when the read-back shows exactly the
// accepted stay dates; otherwise PREVIO_DATES_MISMATCH and a staff warning. Synthetic, in-memory Previo 73521 double.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mockPrevio} from '../scripts/booking-200.mjs';
import {prefillChatBooking,DATES_MISMATCH_TEXT} from '../shared-core/server-chat-prefill.mjs';
import {previoBookingWriter} from '../shared-core/server-previo-booking-sync.mjs';
import {previoUnitChecker,previoCollisionChecker} from '../shared-core/server-previo-unit-check.mjs';
import {sameStayDates} from '../shared-core/server-previo-reservation-write.mjs';

const ENV={CHAT_PREVIO_PREFILL:'test-only',PREVIO_WRITE_ENABLED:'sandbox-73521-only',PREVIO_READ_API_ENABLED:'sandbox-73521-only',PREVIO_HOTEL_ID:'73521',
 PREVIO_WRITE_PERMISSION_ID:'PERM-20261215-DATES-READBACK-MOCK',PREVIO_API_KEY:'mock-key-not-real-0000'};
const facts={arrival:'2027-10-20',departure:'2027-10-23',adults:2,children:0,cabin:'deluxe'};
const run=prev=>prefillChatBooking({env:ENV,fetchImpl:prev.fetch,tenantId:'sarberki-test',caseId:'tm-dates-readback-0001',facts,name:'Teszt Elek',email:'',phone:'',
 writer:previoBookingWriter(ENV,prev.fetch,{pauseMs:0}),unitCheckFn:previoUnitChecker(ENV,prev.fetch),collideFn:previoCollisionChecker(ENV,prev.fetch),collisionPauseMs:0,historyFn:null,now:()=>Date.parse('2026-12-15T10:00:00Z')});

test('same dates: success as before',async()=>{
 const r=await run(mockPrevio());assert.equal(r.status,'created');
 assert.equal(sameStayDates({from:'2027-10-20',to:'2027-10-23'},{arrival:'2027-10-20',departure:'2027-10-23'}),true);
 assert.equal(sameStayDates({from:null,to:null},{arrival:'2027-10-20',departure:'2027-10-23'}),false,'missing dates are never a success');
});
test('Previo shows other dates → never success, PREVIO_DATES_MISMATCH',async()=>{
 const r=await run(mockPrevio({faults:{shiftDates:true}}));
 assert.deepEqual(r,{status:'failed',reason:'PREVIO_DATES_MISMATCH'});
});
test('answer lost, record found by booking number with other dates → PREVIO_DATES_MISMATCH',async()=>{
 const r=await run(mockPrevio({faults:{shiftDates:true,createTimeout:1}}));
 assert.equal(r.reason,'PREVIO_DATES_MISMATCH');
});
test('staff warning text, used by chat, e-mail and phone',async()=>{
 assert.match(DATES_MISMATCH_TEXT,/dátuma eltér.*ellenőrizd/);
 const {readFileSync}=await import('node:fs');
 for(const f of ['netlify/functions/chat-intake.mjs','shared-core/server-email-auto.mjs','shared-core/voice-request.mjs'])
  assert.match(readFileSync(f,'utf8'),/PREVIO_DATES_MISMATCH'\?DATES_MISMATCH_TEXT/,f);
});
