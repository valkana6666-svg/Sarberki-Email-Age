// Owner 2026-12-07 (PERM-20261207-EMAIL-AUTO): the automatic e-mail TEST chain decides per Gmail thread; only the
// owner's address, only to the test mailbox, no Cc/Bcc, no own/automated/forged mail, at most one answer per message.
import test from 'node:test';
import assert from 'node:assert/strict';
import {threadMessages,guardThread,planReply,ownWords,heldText,AUTO_GUEST,MAX_AUTO_REPLIES} from '../shared-core/server-email-auto-plan.mjs';

const ACC='sarberkiprojecttest@gmail.com',CLOCK=()=>new Date('2026-12-07T12:00:00Z');
const AUTH='mx.google.com; dkim=pass header.i=@gmail.com header.s=20230601; spf=pass smtp.mailfrom=valkana6666@gmail.com';
let n=0;
const msg=({from=AUTO_GUEST,to=ACC,cc,text='x',auto,offer,auth=AUTH,extra={}}={})=>{n++;const h={From:from,To:to,Subject:'Foglalás','Message-ID':`<m${n}@x>`,
 ...(cc?{Cc:cc}:{}),...(auto?{'X-Sarberki-Auto':auto}:{}),...(offer?{'X-Sarberki-Offer':String(offer)}:{}),...(from===ACC?{}:{'Authentication-Results':auth}),...extra};
 return {id:'id'+n,threadId:'t1',internalDate:String(1765000000000+n*1000),payload:{headers:Object.entries(h).map(([name,value])=>({name,value})),text}};};
const parse=list=>threadMessages({messages:list},{bodyOf:p=>p.text});

test('guard: only the owner\'s authenticated mail to the test mailbox, once per message, loop limit',()=>{
 const g=list=>guardThread(parse(list),{account:ACC}).reason??'OK';
 assert.equal(g([msg({text:'Jó napot'})]),'OK');
 assert.equal(g([msg({from:'someone@example.test'})]),'SENDER_NOT_ALLOWED');
 assert.equal(g([msg({to:ACC+', other@example.test'})]),'RECIPIENT_NOT_ALLOWED');
 assert.equal(g([msg({to:'other@example.test'})]),'RECIPIENT_NOT_ALLOWED');
 assert.equal(g([msg({cc:'other@example.test'})]),'CC_NOT_ALLOWED');
 assert.equal(g([msg({auth:'mx.google.com; dkim=fail; spf=softfail'})]),'SENDER_NOT_AUTHENTICATED','forged sender');
 assert.equal(g([msg({auth:'mx.google.com; dkim=pass header.i=@evil.example'})]),'SENDER_NOT_AUTHENTICATED');
 assert.equal(g([msg({extra:{'Auto-Submitted':'auto-replied'}})]),'AUTOMATED_MESSAGE');
 const a=msg();assert.equal(g([a,msg({from:ACC,auto:'id'+n})]),'LAST_IS_OURS');
 const b=msg();assert.equal(g([b,msg({from:ACC,auto:b.id}),{...b,internalDate:String(Number(b.internalDate)+99999)}]),'ALREADY_ANSWERED','same message re-read');
 const third=[msg(),msg({from:'x@example.test'}),msg()];assert.equal(g(third),'FOREIGN_SENDER_IN_THREAD');
 const loop=[];for(let i=0;i<MAX_AUTO_REPLIES;i++){const q=msg();loop.push(q,msg({from:ACC,auto:q.id}));}loop.push(msg());
 assert.equal(g(loop),'LOOP_LIMIT');
});
test('own words: the quoted earlier letter is dropped',()=>{
 assert.equal(ownWords('Elfogadom.\n\n2026. dec. 7. 12:00 Sárberki <x@y> ezt írta:\n> ajánlat 63 000 Ft'),'Elfogadom.');
 assert.equal(ownWords('Accept\nOn Mon, Dec 7 wrote:\n> offer'),'Accept');
});
const OK={status:'AVAILABLE',total:189000,text:'VIP faház, 2027. május 20–23., 2 felnőtt: 189 000 Ft.'};
const offerFn=r=>async()=>r;
const draftFn=async({language})=>'LEVÉL '+language;
test('plan: incomplete → ask (engine letter); complete → offer with the total; acceptance → accept; price change → new offer',async()=>{
 const ask=await planReply({msgs:parse([msg({text:'Jó napot! VIP faházat szeretnénk.'})]),account:ACC,offerFn:offerFn({status:'MISSING',reason:'DATES',text:'dátum?'}),draftFn,clock:CLOCK});
 assert.equal(ask.kind,'ask');assert.equal(ask.text,'LEVÉL hu');
 const m1=msg({text:'Jó napot! VIP faházat szeretnénk 2027. május 20-tól 23-ig, 2 felnőtt.'});
 const offer=await planReply({msgs:parse([m1]),account:ACC,offerFn:offerFn(OK),draftFn,clock:CLOCK});
 assert.equal(offer.kind,'offer');assert.equal(offer.offerTotal,189000);assert.match(offer.text,/189 000 Ft[\s\S]*Elfogadom/);
 assert.deepEqual({...offer.facts,units:undefined},{arrival:'2027-05-20',departure:'2027-05-23',adults:2,children:0,cabin:'vip',units:undefined});
 const thread=(t)=>parse([m1,msg({from:ACC,auto:m1.id,offer:189000}),msg({text:t})]);
 assert.equal((await planReply({msgs:thread('Elfogadom.\n\nX ezt írta:\n> 189 000'),account:ACC,offerFn:offerFn(OK),draftFn,clock:CLOCK})).kind,'accept');
 const re=await planReply({msgs:thread('Elfogadom'),account:ACC,offerFn:offerFn({...OK,total:199000}),draftFn,clock:CLOCK});
 assert.equal(re.kind,'reoffer');assert.equal(re.offerTotal,199000);assert.match(re.text,/megváltozott/);
 assert.notEqual((await planReply({msgs:thread('Sajnos nem felel meg.'),account:ACC,offerFn:offerFn(OK),draftFn,clock:CLOCK})).kind,'accept','decline');
 assert.notEqual((await planReply({msgs:parse([msg({text:'Elfogadom, VIP május 20-23, 2 fő'})]),account:ACC,offerFn:offerFn(OK),draftFn,clock:CLOCK})).kind,'accept','no offer yet');
});
test('plan: earlier details are kept across the thread; a correction wins',async()=>{
 const m1=msg({text:'Jó napot! VIP faházat szeretnénk 2027. május 20-tól 23-ig.'});
 const msgs=parse([m1,msg({from:ACC,auto:m1.id}),msg({text:'2 felnőtt és egy 6 éves gyerek leszünk.'}),msg({from:ACC,auto:'x'}),msg({text:'Bocsánat, inkább a Deluxe-ot kérnénk.'})]);
 let seen;const r=await planReply({msgs,account:ACC,offerFn:async({facts})=>{seen=facts;return OK;},draftFn,clock:CLOCK});
 assert.equal(r.kind,'offer');assert.deepEqual({...seen,units:undefined},{arrival:'2027-05-20',departure:'2027-05-23',adults:2,children:1,childAges:[6],cabin:'deluxe',units:undefined});
});
test('plan: German thread answered in German; held/failed confirmation texts',async()=>{
 const r=await planReply({msgs:parse([msg({text:'Guten Tag, wir möchten das VIP Haus vom 20. bis 23. Mai 2027 für 2 Erwachsene.'})]),account:ACC,offerFn:offerFn(OK),draftFn,clock:CLOCK});
 assert.equal(r.lang,'de');assert.match(r.text,/Annehmen/);
 assert.match(heldText('hu',{created:true,total:189000}),/48 órás foglalási opciót hoztunk létre.*189 000 Ft[\s\S]*személyesen fel fogja venni/);
 assert.match(heldText('en',{created:false}),/received your acceptance[\s\S]*contact you personally/);
});
