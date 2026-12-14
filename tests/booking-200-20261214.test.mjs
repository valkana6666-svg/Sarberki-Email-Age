// #9 7703009151 (2026-12-14): the 200 synthetic booking cases (write-free, in-memory Previo 73521 double) and the four
// errors the pack found, each pinned on its own. Fictional data only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCases,runAll,summarize,expectedPrice} from '../scripts/booking-200.mjs';
import {cabinFromText,dateRangeFromText} from '../sarberki-core.mjs';
import {expiredOwnOptions,expiringOwnOptions} from '../shared-core/server-previo-option-expiry.mjs';
import {EMAIL_NOTE} from '../shared-core/server-chat-prefill.mjs';

test('pack shape: 200 unique ids, 60/40/40/30/30, three channels, four languages',()=>{
 const c=buildCases(),fam={};for(const x of c)fam[x.family[0]]=(fam[x.family[0]]||0)+1;
 assert.equal(c.length,200);assert.equal(new Set(c.map(x=>x.id)).size,200);
 assert.deepEqual(fam,{A:60,B:40,C:40,D:30,E:30});
 assert.deepEqual(new Set(c.map(x=>x.channel)),new Set(['chat','email','phone']));
 assert.deepEqual(new Set(c.map(x=>x.lang)),new Set(['hu','de','en','si']));
});
test('independent price formula: owner and price-list examples',()=>{
 assert.equal(expectedPrice({cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2}),192300,'owner example');
 assert.equal(expectedPrice({cabin:'deluxe',arrival:'2027-08-21',departure:'2027-08-24',adults:2}),201600+3300,'08-22 last high-season night');
 assert.equal(expectedPrice({cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:5}),219000+8250);
 assert.equal(expectedPrice({cabin:'deluxe',arrival:'2027-06-01',departure:'2027-06-08',adults:2}),378000+7700,'7=6');
 assert.equal(expectedPrice({cabin:'family',arrival:'2027-05-14',departure:'2027-05-17',adults:3,ages:[5,6]}),184950);
 assert.equal(expectedPrice({cabin:'family',arrival:'2027-05-14',departure:'2027-05-17',adults:3,ages:[5,6],returning:true}),148950);
 assert.equal(expectedPrice({cabin:'small',arrival:'2027-06-10',departure:'2027-06-13',adults:3}),null,'extra bed for a child only');
});
test('found 1: Slovenian dates across the year end („januarja”)',()=>{
 const now=new Date('2026-12-14T10:00:00Z');
 assert.deepEqual(dateRangeFromText('od 30. decembra 2026 do 2. januarja 2027',now),{arrival:'2026-12-30',departure:'2027-01-02',inferredYear:false});
 assert.equal(dateRangeFromText('od 30. januarja do 2. februarja 2027',now)?.departure,'2027-02-02');
});
test('found 2: „deljeno hiško” and „standalone 2-person cabin” name the house type',()=>{
 assert.equal(cabinFromText('želimo rezervirati deljeno hiško'),'Osztott');
 assert.equal(cabinFromText('we would like the standalone 2-person cabin'),'Különálló 2 fős');
 assert.equal(cabinFromText('a detached two-person house'),'Különálló 2 fős');
 assert.notEqual(cabinFromText('a standalone question about the family cabin'),'Különálló 2 fős');
});
test('found 3: e-mail acceptance in natural sentences; a negation is never an acceptance',async()=>{
 const {planReply,threadMessages,AUTO_GUEST}=await import('../shared-core/server-email-auto-plan.mjs');
 const ACC='sarberkiprojecttest@gmail.com',AUTH='mx.google.com; dkim=pass header.i=@gmail.com';let n=0;
 const m=({from=AUTO_GUEST,text,offer})=>{n++;const h={From:from,To:from===ACC?AUTO_GUEST:ACC,'Message-ID':`<a${n}@x>`,...(offer?{'X-Sarberki-Offer':String(offer),'X-Sarberki-Auto':'a'+(n-1)}:{}),...(from===ACC?{}:{'Authentication-Results':AUTH})};
  return {id:'a'+n,threadId:'t',internalDate:String(1765000000000+n*1000),payload:{headers:Object.entries(h).map(([name,value])=>({name,value})),text}};};
 const OK={status:'AVAILABLE',total:189000,text:'x'},offerFn=async()=>OK,draftFn=async()=>'x',clock=()=>new Date('2026-12-14T10:00:00Z');
 const kind=async t=>(await planReply({msgs:threadMessages({messages:[m({text:'VIP faház 2027. május 20-23, 2 felnőtt.'}),m({from:ACC,text:'ajánlat',offer:189000}),m({text:t})]},{bodyOf:p=>p.text}),account:ACC,offerFn,draftFn,clock})).kind;
 for(const t of ['I accept the offer.','We accept.','Ich nehme das Angebot an.','Wir nehmen Ihr Angebot an.','Sprejemam ponudbo.','Elfogadom.','Accept'])assert.equal(await kind(t),'accept',t);
 for(const t of ["I don't accept the offer.",'Ich nehme das Angebot nicht an.','Ne sprejemam ponudbe.','Nem fogadom el.'])assert.notEqual(await kind(t),'accept',t);
});
test('found 4: the automatic e-mail chain\'s own option expires (48 h + 15 min) and is reminded like the others',()=>{
 const block=(note,status=1)=>`<reservations><reservation><resId>5</resId><voucher>SC-0123456789ABCDEF</voucher><status><statusId>${status}</statusId></status><optionExpiration>2026-12-16 11:00:00</optionExpiration><gNote>${note}</gNote></reservation></reservations>`;
 const at=Date.parse('2026-12-16T10:16:00Z');
 assert.deepEqual(expiredOwnOptions(block(EMAIL_NOTE),at).map(x=>x.resId),[5]);
 assert.deepEqual(expiredOwnOptions(block(EMAIL_NOTE),Date.parse('2026-12-16T10:14:00Z')),[],'grace 15 min');
 assert.deepEqual(expiredOwnOptions(block(EMAIL_NOTE,2),at),[],'confirmed is protected');
 assert.deepEqual(expiredOwnOptions(block('Kézi foglalás'),at),[],'a staff note is never cancelled');
 assert.equal(expiringOwnOptions(block(EMAIL_NOTE),Date.parse('2026-12-15T22:05:00Z')).length,1,'12 h reminder');
});
test('the 200 cases: no wrong stop, no undetected wrong success, no technical failure',{timeout:600000},async()=>{
 const {results}=await runAll(),s=summarize(results);
 const bad=results.filter(r=>r.result!=='PASS').map(r=>`${r.id} ${r.family} ${r.channel}/${r.lang}: ${r.detail}`);
 assert.deepEqual(bad,[]);
 assert.equal(s.categories.undetected_wrong_success,0);assert.equal(s.categories.wrong_stop,0);assert.equal(s.categories.technical_failure,0);
});
