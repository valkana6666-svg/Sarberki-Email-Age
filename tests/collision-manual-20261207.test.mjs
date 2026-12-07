// Owner 2026-12-07 (PERM-20261207-COLLISION-MANUAL, „Engedélyezem az ütközésvédelmet a kézi úton is.”): the daily
// view's one-click e-mail option gets the same after-write collision check as the chat/phone pre-fill.
import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmTestMailboxBooking,unitsForCabin} from '../shared-core/server-test-mailbox-confirm.mjs';

const KEY='e5'.repeat(32);
const record=()=>({tenantId:'sarberki-test',caseId:'tm-1a2b3c4d5e6f7a8b',revision:3,data:{state:{values:{arrival:'2027-06-15',departure:'2027-06-17',adults:'2',children:'0',unit:'Deluxe',language:'hu',name:'Teszt Elek'}},drafts:[],messages:[]}});
function db(){const rpc=[];return {rpc,transport:async(path,o={})=>{if(path.startsWith('/rest/v1/sc_cases'))return [];rpc.push({path,body:o.body});return {case_id:o.body.p_case,revision:4,data:{booking:{status:'finalized'}}};}};}
function writer(){const log=[];return {log,async createOption(o){log.push(['create',o.unit]);return {resId:500,voucher:'SC-1C34DDF72181C38A',created:true};},
 async modifyBooking(o){log.push(['modify',o.unit]);return {};},async cancelOwnOption(o){log.push(['cancel',o.resId]);return {};},previoTarget:'73521'};}
const [first,second]=unitsForCabin('deluxe');
const run=(collideFn,w,unitCheckFn=async()=>({status:'free'}))=>{const d=db();return {d,p:confirmTestMailboxBooking({record:record(),previoAuto:true,previoWriter:w,unit:first,attestationKey:KEY,
 transport:d.transport,unitCheckFn,collideFn,collisionPauseMs:0,quoteFn:()=>({status:'public_reference',cabin:'deluxe',accommodation:100000,tourismTax:2200,total:102200,unitBreakdown:[]})})};};

test('clear → the option stays on the chosen unit',async()=>{
 const w=writer(),{d,p}=run(async()=>'clear',w);await p;
 assert.deepEqual(w.log,[['create',first]]);assert.equal(d.rpc[0].body.p_booking.unit,first);
});
test('lost → moved to the next free unit of the type; the stored booking says the new unit; operator told',async()=>{
 const w=writer();let n=0;const {d,p}=run(async()=>n++===0?'lost':'clear',w);await p;
 assert.deepEqual(w.log,[['create',first],['modify',second]]);
 assert.equal(d.rpc[0].body.p_booking.unit,second);assert.match(d.rpc[0].body.p_draft.operatorReviewText,/Ütközésvédelem/);
});
test('lost and no free unit left → own option cancelled, nothing saved, UNIT_TAKEN_IN_PREVIO',async()=>{
 const w=writer(),{d,p}=run(async()=>'lost',w,async({unit})=>({status:unit===first?'free':'taken'}));
 await assert.rejects(p,/UNIT_TAKEN_IN_PREVIO/);
 assert.deepEqual(w.log.at(-1),['cancel',500]);assert.equal(d.rpc.length,0);
});
test('cancel fails → PREVIO_ORPHAN_OPTION (the staff must act); unknown answer → kept with a warning',async()=>{
 const w=writer();w.cancelOwnOption=async()=>{throw Error('x');};
 await assert.rejects(run(async()=>'lost',w,async({unit})=>({status:unit===first?'free':'taken'})).p,/PREVIO_ORPHAN_OPTION/);
 const w2=writer(),{d,p}=run(async()=>'unknown',w2);await p;
 assert.deepEqual(w2.log,[['create',first]]);assert.match(d.rpc[0].body.p_draft.operatorReviewText,/nem adott választ/);
});
test('without a collision checker (live, or no writer) nothing changes',async()=>{
 const w=writer(),{p}=run(null,w);await p;assert.deepEqual(w.log,[['create',first]]);
});
