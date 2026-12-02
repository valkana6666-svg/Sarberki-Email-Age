// Owner E2E test 2026-12-02 (Work, PERM-20261202-EMAIL-E2E): three-part signature names were not recognised (empty guest
// name), and the e-mail price step ignored the returning-guest check. Fictional data only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {nameFromText} from '../sarberki-core.mjs';
import {priceTestMailboxCase} from '../shared-core/server-test-mailbox-price.mjs';
import {PRICE_LINE} from '../shared-core/price-insert-sentence.mjs';
import {fetchPublicPriceReference} from '../price-source/public-price-fallback.mjs';
import {applyReturningDiscount,returningGuestLine} from '../shared-core/returning-guest.mjs';

test('signature names with three parts (same line or own line); two parts and one given name unchanged',()=>{
 assert.equal(nameFromText('Mennyibe kerül, és van-e szabad hely?\nKöszönöm, Teszt Levél Gergő'),'Teszt Levél Gergő');
 assert.equal(nameFromText('Mennyi lenne az ár? Köszönettel: Teszt Törzs Anna'),'Teszt Törzs Anna');
 assert.equal(nameFromText('Kérdésem lenne.\nKovácsné Kiss Anna'),'Kovácsné Kiss Anna');
 assert.equal(nameFromText('Köszönettel: Kiss Anna'),'Kiss Anna');assert.equal(nameFromText('Üdv: Péter'),'Péter');
 assert.equal(nameFromText('Jönnénk két felnőttel. Köszönöm szépen előre is a gyors választ'),null,'a sentence after the sign-off word is not a name');
});

const record=()=>({tenantId:'sarberki-test',caseId:'tm-1a23744694a3fbbf',revision:2,
 data:{state:{values:{arrival:'2027-09-20',departure:'2027-09-27',adults:2,children:0,child_ages:'',language:'hu'}},
  drafts:[{text:'Tisztelt Teszt Törzs Anna!\n\n'+PRICE_LINE.hu+'\n\nÜdvözlettel:\nSárberki',operatorReviewText:'Ellenőrző szöveg.'}]}});
const run=async decision=>{const saved=[];const r=await priceTestMailboxCase({record:record(),cabin:'family',availabilityConfirmed:true,attestationKey:'e5'.repeat(32),
 transport:async(p,{body})=>{saved.push(body);return {case_id:body.p_case,revision:3};},quoteFn:i=>applyReturningDiscount(fetchPublicPriceReference(i),decision),
 returningLine:returningGuestLine(decision),clock:()=>'2026-12-02T16:00:00Z'});return {r,draft:saved[0].p_draft};};

test('e-mail price: an eligible returning guest gets 20% and 7=6 in the guest price; the operator sees the check and the deduction',async()=>{
 const {r,draft}=await run({status:'eligible',pct:20,matchedBy:['name','email'],lastStay:'2026-11-02'});
 assert.equal(r.quote.total,271700);assert.match(draft.text,/271 700 Ft/);
 assert.match(draft.operatorReviewText,/Törzsvendég \(név és e-mail-cím egyezik/);
 assert.match(draft.operatorReviewText,/Törzsvendég kedvezmény 20 százalék levonva/);assert.match(draft.operatorReviewText,/Levonás ellenőrizve/);
 assert.doesNotMatch(draft.text,/Törzsvendég|Levonás|Árbontás/,'the guest text has no operator notes');
});
test('e-mail price: possible / no returning guest → list price with 7=6 only, no discount promised',async()=>{
 const p=await run({status:'possible',matchedBy:['email'],lastStay:'2026-11-02'});
 assert.equal(p.r.quote.total,337700);assert.match(p.draft.operatorReviewText,/Lehetséges törzsvendég/);assert.doesNotMatch(p.draft.operatorReviewText,/20 százalék levonva/);
 const n=await run(null);assert.equal(n.r.quote.total,337700);assert.doesNotMatch(n.draft.operatorReviewText,/Törzsvendég/);
});

test('e-mail price: the Previo list price is compared before our own discounts (no false „ELTÉR”)',async()=>{
 const decision={status:'eligible',pct:20,matchedBy:['name','email'],lastStay:'2026-11-02'};const saved=[];
 await priceTestMailboxCase({record:record(),cabin:'family',availabilityConfirmed:true,attestationKey:'e5'.repeat(32),
  transport:async(p,{body})=>{saved.push(body);return {case_id:body.p_case,revision:3};},quoteFn:i=>applyReturningDiscount(fetchPublicPriceReference(i),decision),
  priceCheckFn:async()=>({status:'read',total:392700}),clock:()=>'2026-12-02T16:00:00Z'});
 assert.match(saved[0].p_draft.operatorReviewText,/392 700 Ft – egyezik/);assert.doesNotMatch(saved[0].p_draft.operatorReviewText,/ELTÉR/);
});

import {bookedFollowupDraft} from '../shared-core/server-test-mailbox-followup.mjs';
test('booked case: a reply that changes the stay is flagged for the operator; the guest is told it is being checked (4 languages)',()=>{
 const before={arrival:'2027-09-20',departure:'2027-09-27',adults:'2',language:'de'};
 const r=bookedFollowupDraft({before,after:{...before,departure:'2027-09-29'},booking:{status:'finalized',unit:'2',previo:{reference:'V2-1'}},text:'Können wir bis 29. bleiben?'});
 assert.match(r.text,/prüfen die gewünschte Änderung/);assert.doesNotMatch(r.text,/\b2\b(?!\d)/);
 assert.match(r.operatorReviewText,/departure: 2027-09-27 → 2027-09-29/);assert.match(r.operatorReviewText,/NEM változott/);
 for(const language of ['hu','en','si'])assert.ok(bookedFollowupDraft({before:{language},after:{language},booking:{status:'finalized',previo:{reference:'V2-1'}}}).text.length>40);
});

import {readFileSync} from 'node:fs';
test('the booked-case check reads the shape the database writes (sc_tm_confirm_booking: status finalized, previo.reference)',()=>{
 const sql=readFileSync(new URL('../deployment/test-mailbox/booking-multiunit.sql',import.meta.url),'utf8');
 assert.match(sql,/jsonb_build_object\('booking',jsonb_build_object\('status','finalized'/);assert.match(sql,/'previo',jsonb_build_object\('reference',p_booking->>'previoReference'/);
 const src=readFileSync(new URL('../shared-core/server-test-mailbox-followup.mjs',import.meta.url),'utf8');
 assert.match(src,/\['finalized','deposit_received'\]\.includes\(row\.data\.booking\?\.status\)/);
});
