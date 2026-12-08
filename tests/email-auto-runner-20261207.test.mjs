// Owner 2026-12-07 (PERM-20261207-EMAIL-AUTO): the scheduled runner of the automatic e-mail TEST chain, end to end on a
// simulated Gmail (no network): incomplete → only the missing data; complete → offer; acceptance → request + exactly one
// option + Pushover + confirmation; a second run sends nothing; off switch, wrong mailbox, Previo unknown, send failure.
import test from 'node:test';
import assert from 'node:assert/strict';
import {runEmailAuto,autoReplyMime} from '../shared-core/server-email-auto.mjs';
import {intakeCaseId} from '../shared-core/server-intake.mjs';
import {AUTO_GUEST} from '../shared-core/server-email-auto-plan.mjs';
import {prefillChatBooking,EMAIL_NOTE} from '../shared-core/server-chat-prefill.mjs';

const ACC='sarberkiprojecttest@gmail.com',AUTH='mx.google.com; dkim=pass header.i=@gmail.com header.s=x; spf=pass';
const ENV={EMAIL_AUTO:'test-only',GMAIL_AUTO_CLIENT_ID:'client-id-1',GMAIL_AUTO_CLIENT_SECRET:'client-secret-1',GMAIL_AUTO_REFRESH_TOKEN:'refresh-token-1',
 SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',SUPABASE_PUBLISHABLE_KEY:'pk'};
const CLOCK=()=>new Date('2026-12-07T12:00:00Z');
const enc=t=>Buffer.from(t,'utf8').toString('base64url');
const free=async()=>({status:'available',free:{}}); // replaced per test

// A simulated Gmail: one thread; sent messages are appended to it (as Gmail does), headers kept.
function mailbox({profile=ACC,sendStatus=200}={}){
 const thread={id:'thr00001',messages:[]};let n=0;const sent=[],rpc=[];
 const add=(from,text,extra={})=>{n++;const h={From:from,To:from===ACC?AUTO_GUEST:ACC,Subject:'Foglalás','Message-ID':`<g${n}@mail.gmail.com>`,...(from===ACC?{}:{'Authentication-Results':AUTH}),...extra};
  thread.messages.push({id:'msg0000'+n,threadId:thread.id,internalDate:String(1765100000000+n*1000),payload:{mimeType:'text/plain',headers:Object.entries(h).map(([name,value])=>({name,value})),body:{data:enc(text)}}});};
 const fetchImpl=async(url,opts={})=>{
  const ok=b=>new Response(JSON.stringify(b),{status:200,headers:{'content-type':'application/json'}});
  if(url.startsWith('https://oauth2.googleapis.com/token'))return ok({access_token:'at'});
  if(url.endsWith('/profile'))return ok({emailAddress:profile});
  if(url.includes('/threads?'))return ok({threads:[{id:thread.id}]});
  if(url.includes('/threads/'+thread.id))return ok(thread);
  if(url.endsWith('/messages/send')){
   if(sendStatus!==200)return new Response('{}',{status:sendStatus});
   const body=JSON.parse(opts.body),raw=Buffer.from(body.raw,'base64url').toString('utf8');sent.push({raw,threadId:body.threadId});
   const [head,...rest]=raw.split('\r\n\r\n');const h={};for(const l of head.split('\r\n')){const i=l.indexOf(':');h[l.slice(0,i)]=l.slice(i+2);}
   const plain=Buffer.from(raw.split('Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n')[1].split('\r\n--')[0].replace(/\r\n/g,''),'base64').toString('utf8');
   add(ACC,plain,{[AUTO_KEY]:h['X-Sarberki-Auto'],...(h['X-Sarberki-Stage']?{'X-Sarberki-Stage':h['X-Sarberki-Stage']}:{}),...(h['X-Sarberki-Offer']?{'X-Sarberki-Offer':h['X-Sarberki-Offer']}:{}),'Auto-Submitted':'auto-replied'});
   return ok({id:'sent'+n});
  }
  if(url.includes('/rest/v1/rpc/sc_intake_create')){const request=JSON.parse(opts.body);
   // Deployed sc_intake_create contract (read back from TEST PostgreSQL): chat ids must match this shape.
   if(request.p_data.sourceReceipt.provider==='chat'&&!/^chat_[a-f0-9]{16}_[a-f0-9]{16}$/.test(request.p_data.sourceReceipt.external_id))
    return new Response(JSON.stringify({code:'22023',message:'invalid chat intake id'}),{status:400});
   rpc.push(request);return rpc.length===1?ok({revision:1}):new Response(JSON.stringify({code:'23505'}),{status:409});}
  throw Error('unexpected '+url);
 };
 return {thread,add,fetchImpl,sent,rpc};
}
const AUTO_KEY='X-Sarberki-Auto';
const capacity=(state={status:'free'})=>async({cabin})=>state.status==='free'?{freeByCabin:{[cabin]:3},complete:true,bookingCreated:false,writeAttempted:false}:Promise.reject(Error('PREVIO'));

test('runner: missing data → one letter with only the missing items; same message twice → nothing more',async()=>{
 const mb=mailbox();mb.add(AUTO_GUEST,'Jó napot! A VIP faházat szeretnénk, 2 felnőtt.');
 const r=await runEmailAuto({env:ENV,fetchImpl:mb.fetchImpl,clock:CLOCK,capacityFn:capacity()});
 assert.equal(r.sent,1);const raw=mb.sent[0].raw;
 assert.match(raw,/^From: sarberkiprojecttest@gmail\.com\r\nTo: valkana6666@gmail\.com\r\n/);assert.doesNotMatch(raw,/^(?:Cc|Bcc):/im);
 assert.match(raw,/X-Sarberki-Auto: msg00001/);assert.match(raw,/In-Reply-To: <g1@mail\.gmail\.com>/);assert.match(raw,/Auto-Submitted: auto-replied/);
 const text=mb.thread.messages.at(-1).payload.body.data;const plain=Buffer.from(text,'base64url').toString();
 assert.match(plain,/érkezés és a távozás napját/);assert.doesNotMatch(plain,/felnőtt érkezik|háztípust/);
 const again=await runEmailAuto({env:ENV,fetchImpl:mb.fetchImpl,clock:CLOCK,capacityFn:capacity()});
 assert.equal(again.sent,0);assert.equal(again.skipped.LAST_IS_OURS,1);
});

test('runner: off switch, wrong mailbox, missing grant → nothing read or sent',async()=>{
 const mb=mailbox();mb.add(AUTO_GUEST,'Jó napot!');
 assert.equal((await runEmailAuto({env:{...ENV,EMAIL_AUTO:'on'},fetchImpl:mb.fetchImpl,capacityFn:capacity()})).status,'off');
 assert.equal((await runEmailAuto({env:{...ENV,GMAIL_AUTO_REFRESH_TOKEN:''},fetchImpl:mb.fetchImpl,capacityFn:capacity()})).stage,'setup');
 const other=mailbox({profile:'someone@example.test'});other.add(AUTO_GUEST,'Jó napot!');
 assert.equal((await runEmailAuto({env:ENV,fetchImpl:other.fetchImpl,capacityFn:capacity()})).stage,'wrong-mailbox');
 assert.equal(mb.sent.length+other.sent.length,0);
});

test('runner: send refused → stops, nothing marked; Previo unknown → waits without a letter',async()=>{
 const mb=mailbox({sendStatus:500});mb.add(AUTO_GUEST,'Jó napot! VIP faház?');
 const r=await runEmailAuto({env:ENV,fetchImpl:mb.fetchImpl,clock:CLOCK,capacityFn:capacity()});
 assert.equal(r.status,'failed');assert.equal(r.stage,'send');
 const p=mailbox();p.add(AUTO_GUEST,'Jó napot! VIP faházat szeretnénk 2027. május 20-tól 23-ig, 2 felnőtt.');
 const w=await runEmailAuto({env:ENV,fetchImpl:p.fetchImpl,clock:CLOCK,capacityFn:capacity({status:'down'})});
 assert.equal(w.sent,0);assert.equal(w.skipped.WAIT,1);
});

test('reply MIME: a header injection in the subject or id is refused',()=>{
 const last={id:'msg00001',rfcId:'<a@b>',references:'',subject:'Foglalás'};
 assert.match(autoReplyMime({last,text:'x',offerTotal:5}),/X-Sarberki-Offer: 5/);
 assert.throws(()=>autoReplyMime({last:{...last,subject:'a\r\nBcc: x@y.z'},text:'x'}),/BAD_HEADER/);
 assert.throws(()=>autoReplyMime({last:{...last,id:'a b'},text:'x'}),/BAD_HEADER/);
});

const plainOf=m=>Buffer.from(m.payload.body.data,'base64url').toString();
test('runner E2E: incomplete → completed → offer → acceptance → exactly one option + Pushover + confirmation; reruns send nothing',async()=>{
 const mb=mailbox(),writes=[],notes=[];
 const env={...ENV,ISOLATED_APPROVAL_ATTESTATION_KEY:'a'.repeat(64)};
 const quoteFn=async q=>({status:'public_reference',cabin:q.cabin,accommodation:181500,tourismTax:3300,total:184800});
 const writer={async createOption(o){writes.push(o);return {created:true,resId:900001};}};
 const prefill=args=>prefillChatBooking({...args,writer,unitCheckFn:async()=>({status:'free'}),collideFn:async()=>'clear',collisionPauseMs:0});
 const run=()=>runEmailAuto({env,fetchImpl:mb.fetchImpl,clock:CLOCK,capacityFn:capacity(),quoteFn,prefill,intakeToken:async()=>({token:'jwt'}),notify:async(...a)=>{notes.push(a);return true;}});
 mb.add(AUTO_GUEST,'Jó napot! A Családi faházat szeretnénk 2027. május 20-tól 23-ig.');
 assert.equal((await run()).sent,1);assert.match(plainOf(mb.thread.messages.at(-1)),/hány felnőtt érkezik/);
 assert.doesNotMatch(plainOf(mb.thread.messages.at(-1)),/távozás napját|háztípust/);
 mb.add(AUTO_GUEST,'2 felnőtt leszünk.');
 assert.equal((await run()).sent,1);const offer=mb.thread.messages.at(-1);
 assert.match(plainOf(offer),/184 800 Ft[\s\S]*Elfogadom/);assert.doesNotMatch(plainOf(offer),/Foglalás véglegesítése/);
 assert.equal(offer.payload.headers.find(h=>h.name==='X-Sarberki-Offer').value,'184800');
 mb.add(AUTO_GUEST,'Elfogadom.\n\n2026. dec. 7. Sárberki <x@y> ezt írta:\n> 184 800 Ft');
 assert.equal((await run()).sent,1);
 assert.equal(writes.length,1,'exactly one option');assert.equal(writes[0].channel,'email');assert.match(writes[0].note,new RegExp('^'+EMAIL_NOTE.slice(0,20)));
 assert.equal(writes[0].values.arrival,'2027-05-20');assert.equal(Date.parse(writes[0].optionExpiresUtc)-CLOCK().getTime(),48*3600000);
 assert.equal(mb.rpc.length,1);assert.equal(mb.rpc[0].p_data.sourceReceipt.provider,'chat');assert.match(mb.rpc[0].p_data.sourceReceipt.external_id,/^chat_[a-f0-9]{16}_[a-f0-9]{16}$/);
 assert.equal(mb.rpc[0].p_case,intakeCaseId('chat','email_thr00001'),'existing case id stays stable');
 assert.match(mb.rpc[0].p_data.messages[0].text,/^E-mailes foglalási igény/);
 assert.equal(notes.length,1);assert.equal(notes[0][2],'email');assert.equal(notes[0][4],intakeCaseId('chat','email_thr00001'));
 assert.match(plainOf(mb.thread.messages.at(-1)),/48 órás foglalási opciót hoztunk létre.*184 800 Ft[\s\S]*személyesen fel fogja venni/);
 for(let i=0;i<2;i++)assert.equal((await run()).sent,0);
 mb.add(AUTO_GUEST,'Még egy kérdés: lehet kutyát hozni?');const after=await run();
 assert.equal(after.sent,0);assert.equal(after.skipped.HANDED_OVER,1,'after acceptance the staff answer');
 assert.equal(writes.length,1);assert.equal(notes.length,1);assert.equal(mb.sent.length,3);assert.match(mb.sent[2].raw,/X-Sarberki-Stage: held/);
 for(const s of mb.sent)assert.match(s.raw,/\r\nTo: valkana6666@gmail\.com\r\n/);
});
test('runner E2E: price changed after the offer → a new offer, no option; then acceptance of the new price → option',async()=>{
 const mb=mailbox(),writes=[];let price=184800;
 const env={...ENV,ISOLATED_APPROVAL_ATTESTATION_KEY:'b'.repeat(64)};
 const quoteFn=async q=>({status:'public_reference',cabin:q.cabin,accommodation:price-3300,tourismTax:3300,total:price});
 const writer={async createOption(o){writes.push(o);return {created:true,resId:900002};}};
 const prefill=args=>prefillChatBooking({...args,writer,unitCheckFn:async()=>({status:'free'}),collideFn:async()=>'clear',collisionPauseMs:0});
 const run=()=>runEmailAuto({env,fetchImpl:mb.fetchImpl,clock:CLOCK,capacityFn:capacity(),quoteFn,prefill,intakeToken:async()=>({token:'jwt'})});
 mb.add(AUTO_GUEST,'Családi faház 2027. május 20-tól 23-ig, 2 felnőtt.');await run();
 price=190000;mb.add(AUTO_GUEST,'Elfogadom');await run();
 assert.equal(writes.length,0);assert.match(plainOf(mb.thread.messages.at(-1)),/megváltozott[\s\S]*190 000 Ft/);
 mb.add(AUTO_GUEST,'Elfogadom');await run();
 assert.equal(writes.length,1);assert.equal(writes[0].totalHuf>0,true);
});
test('pre-fill switches: each channel opens only with its own switch',async()=>{
 const writer={async createOption(){return {created:true,resId:1};}};
 const base={tenantId:'sarberki-test',caseId:'tm-abcdefabcdefabcdefabcdef',facts:{arrival:'2027-05-20',departure:'2027-05-23',adults:2,cabin:'family'},name:'Teszt',email:AUTO_GUEST,
  writer,unitCheckFn:async()=>({status:'free'}),collideFn:async()=>'clear',collisionPauseMs:0,quoteFn:async q=>({status:'public_reference',cabin:q.cabin,accommodation:100000,tourismTax:3300,total:103300})};
 for(const [channel,key] of [['email','EMAIL_AUTO'],['phone','VOICE_INTAKE'],['chat','CHAT_PREVIO_PREFILL']]){
  for(const other of ['EMAIL_AUTO','VOICE_INTAKE','CHAT_PREVIO_PREFILL'].filter(k=>k!==key))
   assert.equal((await prefillChatBooking({...base,channel,env:{[other]:'test-only'}})).status,'off',channel+' opened by '+other);
  assert.equal((await prefillChatBooking({...base,channel,env:{[key]:'test-only'}})).status,'created',channel);
 }
});

// Owner 2026-12-08 („kértem dézsát, de nem válaszolt. A Previóba bevitte?”): the owner's letter, synthetic name.
test('runner E2E: a hot tub wish in the letter is confirmed in the offer, in the option note and in the final letter',async()=>{
 const mb=mailbox(),writes=[];
 const env={...ENV,ISOLATED_APPROVAL_ATTESTATION_KEY:'a'.repeat(64)};
 const quoteFn=async q=>({status:'public_reference',cabin:q.cabin,accommodation:252000,tourismTax:8800,total:260800});
 const writer={async createOption(o){writes.push(o);return {created:true,resId:900002};}};
 const prefill=args=>prefillChatBooking({...args,writer,unitCheckFn:async()=>({status:'free'}),collideFn:async()=>'clear',collisionPauseMs:0});
 const run=()=>runEmailAuto({env,fetchImpl:mb.fetchImpl,clock:CLOCK,capacityFn:capacity(),quoteFn,prefill,intakeToken:async()=>({token:'jwt'}),notify:async()=>true});
 mb.add(AUTO_GUEST,'Jónapot Kívánok.Delux faházat szeretnek 2027. május 22.-26.ig.4 felnőtt\nrészére.Van szabad helyük?Dézsát is szeretnék minden napra.\nÜdv:\nTeszt Elek');
 assert.equal((await run()).sent,1);const offer=plainOf(mb.thread.messages.at(-1));
 assert.match(offer,/A dézsát is felírtuk: május 22\., 23\., 24\. és 25\., 4 főre, 24 óránként 30 000 Ft, összesen 120 000 Ft; a díjat a helyszínen kell rendezni/);
 assert.doesNotMatch(offer,/dézsát és más szolgáltatást külön egyeztetjük/);
 mb.add(AUTO_GUEST,'Elfogadom.');
 assert.equal((await run()).sent,1);
 assert.equal(writes.length,1);
 assert.match(writes[0].mainNote,/^DÉZSAFÜRDŐ 2027\.05\.22\. 1x24 óra, 4 fő – 30 000 Ft – helyszínen fizetendő \(e-mailes igény\)/);
 assert.equal(writes[0].mainNote.split(' | ').length,4);
 assert.match(plainOf(mb.thread.messages.at(-1)),/48 órás foglalási opciót hoztunk létre[\s\S]*A dézsát is felírtuk: május 22\./);
});
