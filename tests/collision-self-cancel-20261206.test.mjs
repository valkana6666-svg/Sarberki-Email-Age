// Owner 2026-12-06 (PERM-20261206-COLLISION-SELF-CANCEL): the live probe (run 47619554951) showed that Previo TEST
// accepts two CONCURRENT options on one unit. A fake Previo that behaves the same way (no refusal) checks the fix: after
// the write the later option (higher resId) moves to the next free unit of the same type, or is cancelled. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {prefillChatBooking} from '../shared-core/server-chat-prefill.mjs';
import {collisionVerdict} from '../shared-core/server-previo-unit-check.mjs';
import {unitsForCabin} from '../shared-core/server-test-mailbox-confirm.mjs';

const NOW=Date.parse('2026-12-06T08:00:00Z');
const pricing=cabin=>({quote:{status:'public_reference',cabin,accommodation:100000,total:100000},decision:null});
const err=code=>Object.assign(new Error(code),{code});
// Fake Previo: overlapping options are accepted (as live). Reservations: {resId, caseId, unit, statusId}.
function previo({outside=[]}={}){
 const rows=outside.map((unit,i)=>({resId:100+i,caseId:'outside',unit,statusId:2}));let next=500;const log=[];
 const active=r=>r.statusId!==7;
 return {rows,log,
  check:async({unit})=>({status:rows.some(r=>active(r)&&r.unit===unit)?'taken':'free'}),
  collide:async({unit,resId})=>{
   if(!rows.some(r=>r.resId===resId))return 'unknown';
   return rows.some(r=>active(r)&&r.unit===unit&&r.resId!==resId&&r.resId<resId)?'lost':'clear';},
  writer:{
   createOption:async a=>{await new Promise(r=>setTimeout(r,5));const resId=++next;rows.push({resId,caseId:a.caseId,unit:a.unit,statusId:1});log.push('create '+a.unit);return {resId,created:true};},
   modifyBooking:async a=>{const r=rows.find(x=>x.resId===a.resId);if(!r||r.statusId!==1)throw err('PREVIO_BOOKING_NOT_ACTIVE');r.unit=a.unit;log.push('move '+a.unit);return {};},
   cancelOwnOption:async a=>{const r=rows.find(x=>x.resId===a.resId&&x.caseId===a.caseId);if(!r||r.statusId!==1)throw err('PREVIO_BOOKING_NOT_ACTIVE');r.statusId=7;log.push('cancel '+a.resId);return true;}}};
}
const run=(p,caseId,cabin,extra={})=>prefillChatBooking({env:{CHAT_PREVIO_PREFILL:'test-only'},tenantId:'sarberki-test',caseId,
 facts:{arrival:'2027-09-06',departure:'2027-09-09',adults:2,children:0,childAges:[],cabin},name:'Teszt Ütközés',email:'sarberkito@gmail.com',phone:'',
 pricing:pricing(cabin),writer:p.writer,unitCheckFn:p.check,collideFn:p.collide,collisionPauseMs:0,now:()=>NOW,...extra});
const activeOn=(p,unit)=>p.rows.filter(r=>r.statusId!==7&&r.unit===unit).length;

test('verdict: a lower resId on the same unit and nights wins; a higher one or another unit does not; own missing → unknown',()=>{
 const base={objId:7,arrival:'2027-09-06',departure:'2027-09-09',resId:20};
 const r=(resId,objId=7,statusId=1,from='2027-09-06',to='2027-09-09')=>({resId,objId,statusId,from,to});
 assert.equal(collisionVerdict([r(20),r(10)],base),'lost');
 assert.equal(collisionVerdict([r(20),r(30)],base),'clear');
 assert.equal(collisionVerdict([r(20),r(10,8)],base),'clear');
 assert.equal(collisionVerdict([r(20),r(10,7,7)],base),'clear','a cancelled one does not count');
 assert.equal(collisionVerdict([r(20),r(10,7,1,'2027-09-09','2027-09-12')],base),'clear','departure day = next arrival');
 assert.equal(collisionVerdict([r(10)],base),'unknown');
});
test('VIP (one unit): two concurrent pre-fills → exactly one active option, the later one cancelled',async()=>{
 const p=previo();
 const [a,b]=await Promise.all([run(p,'tm-c1','vip'),run(p,'tm-c2','vip')]);
 assert.equal(activeOn(p,'1'),1);
 assert.deepEqual([a.status,b.status].sort(),['created','failed']);
 const lost=[a,b].find(x=>x.status==='failed');assert.equal(lost.reason,'UNIT_TAKEN');assert.equal(lost.collisionCancelled,true);
 const won=[a,b].find(x=>x.status==='created');assert.ok(won.resId<lost.resId,'the earlier option stays');
});
test('Deluxe (several units): the later option moves to the next free unit → two options on two units',async()=>{
 const p=previo(),U=unitsForCabin('deluxe');
 const [a,b]=await Promise.all([run(p,'tm-d1','deluxe'),run(p,'tm-d2','deluxe')]);
 assert.equal(a.status,'created');assert.equal(b.status,'created');
 assert.deepEqual([a.unit,b.unit].sort(),[U[0],U[1]].sort());
 for(const u of U)assert.ok(activeOn(p,u)<=1,'unit '+u);
 assert.ok(p.log.includes('move '+U[1]));
});
test('lost and every other unit taken → cancelled, never „created”',async()=>{
 const U=unitsForCabin('deluxe'),p=previo({outside:U.slice(1)});
 const [a,b]=await Promise.all([run(p,'tm-e1','deluxe'),run(p,'tm-e2','deluxe')]);
 assert.equal(activeOn(p,U[0]),1);assert.equal([a,b].filter(x=>x.status==='created').length,1);
});
test('cancel cannot be verified → COLLISION_CANCEL_FAILED (no success claimed)',async()=>{
 const p=previo();p.writer.cancelOwnOption=async()=>{throw err('PREVIO_CANCEL_UNVERIFIED');};
 const [a,b]=await Promise.all([run(p,'tm-f1','vip'),run(p,'tm-f2','vip')]);
 const lost=[a,b].find(x=>x.status!=='created');assert.equal(lost.status,'failed');assert.equal(lost.reason,'COLLISION_CANCEL_FAILED');
});
test('check answer unknown twice → the option stays, marked for the staff',async()=>{
 const p=previo();let n=0;const r=await run(p,'tm-g1','vip',{collideFn:async()=>{n++;return 'unknown';}});
 assert.equal(r.status,'created');assert.equal(r.collision,'unknown');assert.equal(n,2);
});
test('no checker (switch off) → the earlier behaviour, no extra call',async()=>{
 const p=previo();const r=await run(p,'tm-h1','vip',{collideFn:null});
 assert.equal(r.status,'created');assert.equal(r.collision,undefined);assert.deepEqual(p.log,['create 1']);
});
