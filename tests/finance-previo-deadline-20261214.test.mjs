// Owner 2026-12-14 („Igen”): computed deposit deadline for bookings entered by hand in Previo (finance view, display only).
import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeFinance,financeGroup,financeRowText,previoDepositDeadline,previoDepositStatus} from '../napi-kezelo/penzugy-view.mjs';
const item=(x={})=>({key:'p-1',resIds:[1],voucher:'X1',state:'confirmed',rooms:1,from:'2027-06-10',to:'2027-06-13',price:195600,currency:'HUF',house:'Deluxe',unit:'11',
 optionExpiration:null,created:'2026-11-09',payment:{state:'none_recorded',paid:0,due:null,payments:0,reasons:[],lastPaymentOn:null},source:{group:'unknown',channel:null},...x});
const row=x=>mergeFinance([],[item(x)])[0];
const NOW=Date.parse('2026-11-12T10:00:00Z');

test('more than 14 days before arrival: 7 days from the day it was entered (end of that day, Budapest)',()=>{
 assert.deepEqual(previoDepositDeadline(item()),{basis:'created',hours:168,deadlineUtc:'2026-11-16T22:59:59.000Z'});
 assert.equal(previoDepositStatus(row(),NOW).state,'pending');
 assert.equal(financeGroup(row(),Date.parse('2026-11-17T00:00:00Z')),'overdue');
 assert.match(financeRowText(row(),Date.parse('2026-11-20T00:00:00Z')).lines.join('\n'),/számított, a Previóba vitel napjától 7 nap[\s\S]*Határidő lejárt \(3 napja\)/);
});
test('14 days or fewer: 24 hours (exactly 14 included, as the business rules say); 15 days: 7 days',()=>{
 assert.equal(previoDepositDeadline(item({created:'2027-06-01'})).hours,24);
 assert.equal(previoDepositDeadline(item({created:'2027-05-27'})).hours,24);
 assert.equal(previoDepositDeadline(item({created:'2027-05-26'})).hours,168);
});
test('an option: its option expiry is the deadline',()=>{
 const d=previoDepositDeadline(item({state:'option',optionExpiration:'2026-11-19T10:47:41'}));
 assert.deepEqual(d,{basis:'option',deadlineUtc:'2026-11-19T09:47:41.000Z'});
});
test('paid on time / late; doubt and unread payments are never called overdue',()=>{
 assert.equal(previoDepositStatus(row({payment:{state:'deposit_paid',paid:97800,lastPaymentOn:'2026-11-14'}}),NOW).state,'ontime');
 assert.equal(previoDepositStatus(row({payment:{state:'paid_in_full',paid:195600,lastPaymentOn:'2026-11-20'}}),NOW).state,'late');
 const late=Date.parse('2026-12-01T00:00:00Z');
 assert.equal(financeGroup(row({payment:null}),late),'nopay');
 assert.equal(financeGroup(row({payment:{state:'ambiguous'}}),late),'nopay');
 assert.equal(previoDepositStatus(row({payment:{state:'partial',paid:50000}}),late).state,'overdue');
});
test('portal and own bookings get no computed deadline; cancelled and past arrivals are left alone',()=>{
 assert.equal(row({source:{group:'external',channel:'Booking.com XML'}}).previoDeposit,undefined);
 assert.equal(row({voucher:'SC-0123456789ABCDEF'}).previoDeposit,undefined);
 assert.equal(row({state:'cancelled'}).previoDeposit,null);
 assert.equal(previoDepositStatus(row(),Date.parse('2027-06-11T10:00:00Z')).state,'arrived');
 assert.equal(financeGroup(row(),Date.parse('2027-06-11T10:00:00Z')),'nopay');
});
