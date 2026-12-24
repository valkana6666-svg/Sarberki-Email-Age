// Owner 2026-12-15 (PERM-20261215-VOICE-CHECK-MAIL): after a phone booking's option is written, the caller gets a short
// check letter at once (no human click; one recipient, no Cc/Bcc, test mailbox, once per case, switch default off) and
// the assistant says so. Synthetic only: fictional address, injected token and fetch, nothing leaves the process.
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkMailLetter,sendVoiceCheckMail} from '../shared-core/server-voice-check-mail.mjs';
import {voiceRequest} from '../shared-core/voice-request.mjs';

const facts={arrival:'2027-10-20',departure:'2027-10-23',adults:3,childAges:[6],cabin:'family'};
const tokenFn=async()=>({token:'synthetic-token'});
const capture=()=>{const sent=[];return {sent,fetchImpl:async(url,o)=>{sent.push({url,body:JSON.parse(o.body)});return new Response('{"id":"x"}');}};};
const mime=s=>Buffer.from(s.body.raw,'base64url').toString('utf8');

test('letter: stay, party, total, check request, staff phone; four languages; no internal unit number',()=>{
 const hu=checkMailLetter({language:'hu',name:'Teszt Elek',facts,total:169950});
 assert.equal(hu.subject,'Előzetes foglalása – kérjük, ellenőrizze');
 assert.match(hu.text,/Kedves Teszt Elek!/);assert.match(hu.text,/Családi faház, 2027\. 10\. 20\. – 2027\. 10\. 23\. \(3 éj\), 3 felnőtt, 1 gyermek \(6 éves\), összesen 169 950 Ft \(ebből idegenforgalmi adó 4 950 Ft\)\./);
 assert.match(hu.text,/Ha minden rendben van, nem kell válaszolnia/);assert.match(hu.text,/\+36 30 640 7621/);
 for(const l of ['de','en','si'])assert.match(checkMailLetter({language:l,name:'',facts,total:169950}).text,/169 950 Ft/);
 assert.doesNotMatch(hu.text,/egység|unit/i);
});
test('send: off without its own switch; one recipient, no Cc/Bcc, marker; invalid address refused; failures never throw',async()=>{
 const env={VOICE_CHECK_MAIL:'test-only'},a={to:'kitalalt.anna@example.test',caseId:'tm-aaaaaaaaaaaaaaaaaaaaaaaa',language:'hu',name:'Teszt Elek',facts,total:169950,tokenFn};
 const c0=capture();assert.equal(await sendVoiceCheckMail({...a,env:{},fetchImpl:c0.fetchImpl}),'off');assert.equal(c0.sent.length,0);
 const c=capture();assert.equal(await sendVoiceCheckMail({...a,env,fetchImpl:c.fetchImpl}),'sent');
 assert.equal(c.sent.length,1);assert.match(c.sent[0].url,/gmail\/v1\/users\/me\/messages\/send$/);
 const m=mime(c.sent[0]);assert.match(m,/^To: kitalalt\.anna@example\.test\r$/m);assert.doesNotMatch(m,/^(?:Cc|Bcc):/mi);assert.match(m,/X-Sarberki-Reply: voice-check:tm-a/);
 assert.equal(await sendVoiceCheckMail({...a,env,to:'a@example.test, b@example.test',fetchImpl:capture().fetchImpl}),'refused');
 assert.equal(await sendVoiceCheckMail({...a,env,tokenFn:async()=>({stage:'setup'}),fetchImpl:capture().fetchImpl}),'failed');
 assert.equal(await sendVoiceCheckMail({...a,env,fetchImpl:async()=>{throw Error('net');}}),'failed');
});
const CALL=['Családi faházat szeretnénk 2027. október 20-tól 23-ig, három felnőtt és egy hatéves gyerek.','Igen, lefoglalom.'];
const OFFER={status:'AVAILABLE',total:169950,deposit:82500,depositPct:50,arrival:'2027-10-20',text:'Szabad.'};
const base={utterances:CALL,email:'kitalalt pont anna kukac example pont test',consent:true,conversationId:'conv_check_mail_0001',clock:()=>new Date('2026-12-15T09:00:00Z'),
 offerFn:async()=>OFFER,createFn:async()=>({caseId:'tm-bbbbbbbbbbbbbbbbbbbbbbbb'}),notifyFn:async()=>{}};
test('voice: option written + letter sent → the new sentence; the letter gets the accepted stay and total',async()=>{
 const calls=[];
 const r=await voiceRequest({...base,prefillFn:async()=>({status:'created',unit:'4'}),checkMailFn:async a=>{calls.push(a);return 'sent';}});
 assert.equal(r.checkMail,'sent');assert.match(r.reply,/Létrehoztuk Önnek a negyvennyolc órás előzetes foglalást, és most küldtünk egy visszaigazoló e-mailt/);assert.match(r.reply,/ezt Önnek kell ellenőriznie/);assert.doesNotMatch(r.reply,/megerősít/);
 assert.match(r.reply,/nem kell válaszolnia\. Ha valami nem egyezik, például a dátum, kérjük, keresse meg munkatársunkat/);
 assert.equal(calls.length,1);assert.equal(calls[0].to,'kitalalt.anna@example.test');assert.equal(calls[0].total,169950);
 assert.deepEqual([calls[0].facts.arrival,calls[0].facts.departure,calls[0].facts.adults],['2027-10-20','2027-10-23',3]);
});
test('voice: no letter (and the old sentence) when the option failed, dates differ, the switch is off, or the case is a repeat',async()=>{
 for(const opt of [{status:'failed',reason:'PREVIO_DATES_MISMATCH'},{status:'skipped',reason:'NO_FREE_UNIT'}]){
  let n=0;const r=await voiceRequest({...base,prefillFn:async()=>opt,checkMailFn:async()=>{n++;return 'sent';}});
  assert.equal(n,0);assert.doesNotMatch(r.reply,/visszaigazoló e-mailt/);
 }
 const off=await voiceRequest({...base,prefillFn:async()=>({status:'created',unit:'4'}),checkMailFn:async()=>'off'});
 assert.match(off.reply,/negyvennyolc órára előzetesen lefoglaltuk/);assert.doesNotMatch(off.reply,/most küldtünk/);
 let n=0;const rep=await voiceRequest({...base,createFn:async()=>{const e=Error('dup');e.code='ALREADY_RECORDED';throw e;},prefillFn:async()=>({status:'created',created:false,unit:'4'}),checkMailFn:async()=>{n++;return 'sent';}});
 assert.equal(n,0,'a repeated request never sends a second letter');assert.equal(rep.ok,true);
});
test('owner 2026-12-24: the letter shows the tourist tax inside the total and a hot tub ordered with the stay',async()=>{
 const {checkMailLetter}=await import('../shared-core/server-voice-check-mail.mjs');
 const l=checkMailLetter({language:'hu',name:'Teszt Elek',facts:{arrival:'2027-05-12',departure:'2027-05-16',cabin:'VIP',adults:4,childAges:[]},total:260800,hotTub:true});
 if(!/összesen 260 800 Ft \(ebből idegenforgalmi adó 8 800 Ft\)\./.test(l.text))throw new Error(l.text);
 if(!/Dézsát is kért; a dézsa díját a helyszínen kell fizetni/.test(l.text))throw new Error(l.text);
 const n=checkMailLetter({language:'de',name:'X',facts:{arrival:'2027-05-12',departure:'2027-05-16',cabin:'VIP',adults:4,childAges:[]},total:260800});
 if(!/davon Kurtaxe 8 800 Ft/.test(n.text)||/Badezuber/.test(n.text))throw new Error(n.text);
});
