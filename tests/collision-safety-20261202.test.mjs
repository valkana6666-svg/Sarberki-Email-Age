// P0 (owner product decision 2026-12-01, #9 7324230951): no double booking. Concurrent requests, a repeated request,
// an outside booking between the check and the write, and an uncertain Previo answer. A fake Previo holds the units:
// it refuses a unit that already has a reservation (Previo 1001 → UNIT_TAKEN). Synthetic data only, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {prefillChatBooking} from '../shared-core/server-chat-prefill.mjs';
import {unitsForCabin} from '../shared-core/server-test-mailbox-confirm.mjs';

const facts={arrival:'2027-05-14',departure:'2027-05-17',adults:2,children:0,childAges:[],cabin:'family'};
const NOW=Date.parse('2026-12-02T08:00:00Z');
const UNITS=unitsForCabin('family');
const err=code=>Object.assign(new Error(code),{code});
// A fake Previo: one reservation per unit for the stay; the same case gets its own reservation back (voucher reuse).
function fakePrevio({takenOutside=[]}={}){
 const byUnit=new Map(takenOutside.map(u=>[u,'outside'])),byCase=new Map(),writes=[];let next=500;
 return {writes,byUnit,byCase,
  check:async({unit})=>({status:byUnit.has(unit)?'taken':'free'}),
  writer:{createOption:async a=>{writes.push(a.unit);await new Promise(r=>setTimeout(r,5));
   if(byCase.has(a.caseId))return {resId:byCase.get(a.caseId).resId,created:false};
   if(byUnit.has(a.unit))throw err('UNIT_TAKEN');
   const resId=++next;byUnit.set(a.unit,a.caseId);byCase.set(a.caseId,{resId,unit:a.unit});return {resId,created:true};}}};
}
const run=(p,caseId,extra={})=>prefillChatBooking({env:{CHAT_PREVIO_PREFILL:'test-only'},tenantId:'sarberki-test',caseId,facts,name:'Teszt Ütközés',
 email:'sarberkito@gmail.com',phone:'+36 30 000 0000',writer:p.writer,unitCheckFn:p.check,now:()=>NOW,...extra});

test('the family type has several units (the test needs a second unit)',()=>assert.ok(UNITS.length>=2,String(UNITS)));
test('outside booking between check and write: Previo refuses the unit → the next free unit of the same type, one option',async()=>{
 const p=fakePrevio();
 const check=async({unit})=>({status:'free'}); // the check saw all free; the first unit is taken right after the check
 p.byUnit.set(UNITS[0],'outside');
 const r=await run({...p,check},'tm-collision000000000000001');
 assert.equal(r.status,'created');assert.equal(r.unit,UNITS[1]);assert.deepEqual(p.writes,[UNITS[0],UNITS[1]]);
 assert.equal([...p.byCase.keys()].length,1,'exactly one option');
});
test('every unit refused → failed UNIT_TAKEN, never „created”',async()=>{
 const p=fakePrevio();const check=async()=>({status:'free'});for(const u of UNITS)p.byUnit.set(u,'outside');
 const r=await run({...p,check},'tm-collision000000000000002');
 assert.equal(r.status,'failed');assert.equal(r.reason,'UNIT_TAKEN');assert.equal(p.byCase.size,0);
});
test('all taken already at the check → NO_FREE_UNIT, no write at all',async()=>{
 const p=fakePrevio({takenOutside:UNITS});const r=await run(p,'tm-collision000000000000003');
 assert.deepEqual(r,{status:'skipped',reason:'NO_FREE_UNIT'});assert.equal(p.writes.length,0);
});
test('uncertain Previo answer → stops at once (no second unit, no success claim)',async()=>{
 const p=fakePrevio();let calls=0;
 const writer={createOption:async()=>{calls++;throw err('PREVIO_WRITE_UNCERTAIN');}};
 const r=await run({...p,writer},'tm-collision000000000000004');
 assert.deepEqual(r,{status:'failed',reason:'PREVIO_WRITE_UNCERTAIN'});assert.equal(calls,1,'never tries another unit: the first may exist');
});
test('repeated request of the same case → the same reservation, not a second one',async()=>{
 const p=fakePrevio();const a=await run(p,'tm-collision000000000000005'),b=await run(p,'tm-collision000000000000005');
 assert.equal(a.status,'created');assert.equal(b.status,'created');assert.equal(a.resId,b.resId);assert.equal(b.created,false);assert.equal(p.byCase.size,1);
});
test('concurrent requests for the same type: different units or a clean failure – never two on one unit',async()=>{
 const p=fakePrevio();const check=async()=>({status:'free'}); // both see everything free at the same moment
 const ids=Array.from({length:UNITS.length+2},(_,i)=>'tm-collision1000000000000'+String(i).padStart(2,'0'));
 const rs=await Promise.all(ids.map(id=>run({...p,check},id)));
 const ok=rs.filter(r=>r.status==='created');
 assert.equal(new Set(ok.map(r=>r.unit)).size,ok.length,'no unit twice');
 assert.equal(ok.length,UNITS.length,'every unit used once');
 for(const r of rs.filter(r=>r.status!=='created'))assert.equal(r.reason,'UNIT_TAKEN');
 for(const [u,c] of p.byUnit)assert.equal(p.byCase.get(c)?.unit,u);
});
