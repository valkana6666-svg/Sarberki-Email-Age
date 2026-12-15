// Owner 2026-12-15: when OUR AI writes a 48-hour option, the guest gets a check letter (date, party, cabin type, price –
// no payment data) and is asked to check it; the chat says so. Per-business, per-channel switch (business-config
// automation.checkMail) AND the server lock VOICE_CHECK_MAIL=test-only. Synthetic only: mock Previo, mock Gmail.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatIntakeHandler} from '../netlify/functions/chat-intake.mjs';
import {checkMailLetter,sendVoiceCheckMail,checkMailEnabled} from '../shared-core/server-voice-check-mail.mjs';
import {BUSINESS} from '../business-config.mjs';
import {mockPrevio} from '../scripts/booking-200.mjs';
import {createChatRequestSender} from '../sarberki-chatbot-project/chat-request-client.mjs';

const facts={arrival:'2027-10-20',departure:'2027-10-23',adults:3,childAges:[6],cabin:'family'};
const tokenFn=async()=>({token:'synthetic-token'});
const mime=b=>Buffer.from(JSON.parse(b).raw,'base64url').toString('utf8');

test('letter: no payment data, asks to check date, party, cabin type and price; chat wording differs from phone',()=>{
 for(const l of ['hu','de','en','si'])for(const channel of ['phone','chat']){
  const t=checkMailLetter({language:l,name:'',facts,total:169950,channel}).text;
  assert.doesNotMatch(t,/foglaló|befizet|Anzahlung|deposit|predplačil|bank|IBAN|utal/i,`${l}/${channel}: no payment data`);
 }
 const hu=checkMailLetter({language:'hu',name:'',facts,total:169950,channel:'chat'}).text;
 assert.match(hu,/Online \(chates\) foglalása alapján/);assert.match(hu,/ellenőrizze a dátumot, a létszámot, a faház típusát és az árat/);
 assert.match(checkMailLetter({language:'hu',name:'',facts,total:169950}).text,/Telefonos foglalása alapján/);
});
test('per-business switch: Sárberki on for phone and chat; a business without it (or with false) sends nothing',async()=>{
 assert.equal(checkMailEnabled(BUSINESS,'phone'),true);assert.equal(checkMailEnabled(BUSINESS,'chat'),true);
 assert.equal(checkMailEnabled({},'chat'),false);assert.equal(checkMailEnabled({automation:{checkMail:{phone:true,chat:false}}},'chat'),false);
 let sent=0;const fetchImpl=async()=>{sent++;return new Response('{}');};
 const a={env:{VOICE_CHECK_MAIL:'test-only'},fetchImpl,to:'kitalalt.anna@example.test',caseId:'tm-a',language:'hu',name:'',facts,total:169950,tokenFn};
 assert.equal(await sendVoiceCheckMail({...a,channel:'chat',business:{automation:{checkMail:{phone:true,chat:false}}}}),'off');
 assert.equal(await sendVoiceCheckMail({...a,channel:'phone',business:{}}),'off');
 assert.equal(sent,0);
 assert.equal(await sendVoiceCheckMail({...a,channel:'chat'}),'sent');assert.equal(sent,1);
});

const ENV={INTAKE_ENABLED:'test-only',INTAKE_CHAT_ENABLED:'test-only',SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',INTAKE_HMAC_KEY:'ab'.repeat(32),
 SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',INTAKE_ACCOUNT_EMAIL:'intake@example.test',INTAKE_ACCOUNT_PASSWORD:'not-a-real-secret',ISOLATED_APPROVAL_ATTESTATION_KEY:'e5'.repeat(32),
 CHAT_PREVIO_PREFILL:'test-only',PREVIO_WRITE_ENABLED:'sandbox-73521-only',PREVIO_READ_API_ENABLED:'sandbox-73521-only',PREVIO_HOTEL_ID:'73521',
 PREVIO_WRITE_PERMISSION_ID:'PERM-20261215-CHECK-MAIL-MOCK',PREVIO_API_KEY:'mock-key-not-real-0000',
 GMAIL_AUTO_CLIENT_ID:'synthetic',GMAIL_AUTO_CLIENT_SECRET:'synthetic',GMAIL_AUTO_REFRESH_TOKEN:'synthetic'};
const body={consent:true,facts:{arrival:'2027-10-20',departure:'2027-10-23',adults:2,children:0,cabin:'deluxe',name:'Teszt Elek'},language:'hu',phone:'',email:'kitalalt.anna@example.test',
 transcript:['Deluxe faházat kérnénk.'],acceptedTotal:192300,requestId:'0b9a4c2e-1111-4222-8333-944455556677'};
const req=()=>new Request('https://leafy-chimera-2403e5.netlify.app/.netlify/functions/chat-intake',{method:'POST',body:JSON.stringify(body),
 headers:{origin:'https://leafy-chimera-2403e5.netlify.app','sec-fetch-site':'same-origin','content-type':'application/json'}});
const run=async env=>{
 const prev=mockPrevio(),mails=[];
 const fetchImpl=async(url,o={})=>{const u=String(url);
  if(u.includes('previo'))return prev.fetch(url,o);
  if(u.startsWith('https://oauth2.googleapis.com/token'))return new Response(JSON.stringify({access_token:'synthetic-access'}));
  if(u.includes('gmail.googleapis.com')){mails.push(mime(o.body));return new Response('{"id":"m1"}');}
  if(u.includes('/auth/v1/token'))return new Response(JSON.stringify({access_token:'jwt'}));
  if(u.endsWith('/rpc/sc_intake_create'))return new Response(JSON.stringify({caseId:'tm-cccccccccccccccccccccccc',revision:1}));
  return new Response('{}');};
 const r=await createChatIntakeHandler({env,fetchImpl})(req());
 return {status:r.status,json:await r.json(),mails,written:prev.rows.filter(x=>x.voucher).length};
};
test('chat: option written → one check letter to the given address, and the page is told (checkMail: sent)',async()=>{
 const r=await run({...ENV,VOICE_CHECK_MAIL:'test-only'});
 assert.equal(r.status,200);assert.equal(r.written,1,'the option is in the mock Previo');
 assert.deepEqual(r.json,{status:'sent',checkMail:'sent'});
 assert.equal(r.mails.length,1);const m=r.mails[0];
 assert.match(m,/^To: kitalalt\.anna@example\.test\r$/m);assert.doesNotMatch(m,/^(?:Cc|Bcc):/mi);assert.match(m,/chat-check:tm-[a-f0-9]{24}/);
});
test('chat: lock off → option still written, no letter, plain "sent"; no option → no letter',async()=>{
 const off=await run(ENV);assert.equal(off.written,1);assert.equal(off.mails.length,0);assert.deepEqual(off.json,{status:'sent'});
 const noOpt=await run({...ENV,CHAT_PREVIO_PREFILL:'',VOICE_CHECK_MAIL:'test-only'});assert.equal(noOpt.written,0);assert.equal(noOpt.mails.length,0);assert.deepEqual(noOpt.json,{status:'sent'});
});
test('chat page sender: "MAILED" only when the server says the letter went out',async()=>{
 const send=res=>createChatRequestSender({request:async()=>res})({facts:{},phone:'',language:'hu',transcript:['x']});
 assert.equal(await send(new Response(JSON.stringify({status:'sent',checkMail:'sent'}))),'MAILED');
 assert.equal(await send(new Response(JSON.stringify({status:'sent'}))),true);
 assert.equal(await send(new Response('{}',{status:503})),false);
});
