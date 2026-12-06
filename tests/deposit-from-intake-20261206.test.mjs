// Owner 2026-12-06: the payment window counts from when the booking came in (chat / phone / e-mail), not from the
// approval or the Previo confirmation. A deadline that would already be past at the recording falls back to the
// recording time (the database requires a deadline after it). Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBookingConfirmation} from '../shared-core/booking-confirmation-draft.mjs';
import {bookingReceivedAt} from '../shared-core/server-test-mailbox-confirm.mjs';

const values={arrival:'2027-09-13',departure:'2027-09-16',adults:'2',children:'0'};
const quote={status:'public_reference',accommodation:189000,tourismTax:3300,total:192300,cabin:'deluxe'};
const build=(recordedAt,depositFrom)=>buildBookingConfirmation({values,quote,previo:{reference:'V2-1',recordedAt},language:'hu',depositFrom});
const H=3600000;

test('deadline = booking arrival + window (not the approval time)',()=>{
 const rec='2026-12-08T10:00:00.000Z',arrived='2026-12-06T11:44:00.000Z';
 const old=build(rec,null).deposit,now=build(rec,arrived).deposit;
 assert.equal(Date.parse(old.receiptDeadlineUtc)-Date.parse(rec),old.windowHours*H);
 assert.equal(Date.parse(now.receiptDeadlineUtc)-Date.parse(arrived),now.windowHours*H);
 assert.ok(Date.parse(now.receiptDeadlineUtc)<Date.parse(old.receiptDeadlineUtc));
 assert.match(build(rec,arrived).operatorReviewText,/a foglalás beérkezésétől/);
});
test('arrival so long ago that the deadline has passed → from the recording (as before); a future or bad time is ignored',()=>{
 const rec='2026-12-20T10:00:00.000Z';
 assert.equal(build(rec,'2026-12-06T10:00:00.000Z').deposit.receiptDeadlineUtc,build(rec,null).deposit.receiptDeadlineUtc);
 assert.equal(build(rec,'2026-12-21T10:00:00.000Z').deposit.receiptDeadlineUtc,build(rec,null).deposit.receiptDeadlineUtc);
 assert.equal(build(rec,'nem dátum').deposit.receiptDeadlineUtc,build(rec,null).deposit.receiptDeadlineUtc);
});
test('the booking arrival: chat/phone receipt first; e-mail = latest guest message up to the given time',()=>{
 assert.equal(bookingReceivedAt({sourceReceipt:{provider:'chat',received_at:'2026-12-06T11:44:00Z'},messages:[{received_at:'2026-12-07T08:00:00Z'}]}),'2026-12-06T11:44:00Z');
 assert.equal(bookingReceivedAt({sourceReceipt:{provider:'gmail',received_at:'2026-12-01T08:00:00Z'},messages:[{received_at:'2026-12-01T08:00:00Z'},{received_at:'2026-12-04T08:00:00Z'}]},'2026-12-05T00:00:00Z'),'2026-12-04T08:00:00Z','e-mail: the booking letter, not the first one');
 const mail={messages:[{received_at:'2026-12-01T08:00:00Z'},{received_at:'2026-12-03T09:00:00Z'},{received_at:'2026-12-09T09:00:00Z'}]};
 assert.equal(bookingReceivedAt(mail,'2026-12-05T00:00:00Z'),'2026-12-03T09:00:00Z');
 assert.equal(bookingReceivedAt({messages:[]}),null);
});
