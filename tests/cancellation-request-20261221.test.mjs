// Owner 2026-12-21 („Mi történik, ha valaki le akarja mondani?” → „Igen”): on the chat and the phone a guest's
// cancellation REQUEST reaches the staff's daily view; a question about the terms still gets the terms. Nothing is
// cancelled automatically, no Previo, no Pushover (booking requests only).
import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
import {voiceCancellation,isCancellationRequest,CANCEL_TEXT} from '../shared-core/cancellation-request.mjs';
import {createIntakeRequest} from '../shared-core/server-intake.mjs';
import {createChatIntakeHandler} from '../netlify/functions/chat-intake.mjs';
import {saveCancellation} from '../netlify/functions/voice-request.mjs';

const clock=()=>new Date('2026-12-21T10:00:00Z');
const REQUESTS=['Lemondanám a foglalásomat.','Szeretném lemondani a foglalásomat.','Le szeretném mondani a július 3-i foglalást.','I want to cancel my booking.','Ich möchte meine Buchung stornieren.'];
const QUESTIONS=['Mik a lemondási feltételek?','Ha lemondom, visszakapom a foglalót?','Mennyi a lemondási díj?'];

test('request vs question',()=>{
 for(const t of REQUESTS)assert.ok(isCancellationRequest(t),t);
 for(const t of QUESTIONS)assert.ok(!isCancellationRequest(t),t);
 for(const k of Object.keys(CANCEL_TEXT))for(const l of ['hu','de','en','si'])assert.ok(CANCEL_TEXT[k][l],k+' '+l);
});

test('chat: a cancellation request is flagged for the form; a terms question keeps the terms',()=>{
 for(const t of REQUESTS){const r=createChatInquirySession({clock}).reply(t);assert.equal(r.cancellationRequest,true,t);assert.equal(r.decision,null);}
 const en=createChatInquirySession({clock}).reply('I want to cancel my booking.');assert.equal(en.text,CANCEL_TEXT.noForm.en);
 for(const t of QUESTIONS){const r=createChatInquirySession({clock}).reply(t);assert.ok(!r.cancellationRequest,t);assert.match(r.text,/14/u,t);}
});

test('phone: a cancellation request is its own turn; a terms question keeps the terms',async()=>{
 const v=await voiceTurn({utterances:['Jó napot','Szeretném lemondani a foglalásomat.'],clock});
 // Owner 2026-12-23: first the booking's name and e-mail (read back), saved after the caller's „igen”.
 assert.equal(v.source,'cancellation_contact');assert.match(v.reply,/milyen névre szól a foglalás/);
 const done=await voiceTurn({utterances:['Jó napot','Szeretném lemondani a foglalásomat.','Teszt Elek névre, az e-mail-cím teszt kukac example pont test','Igen'],clock});
 assert.equal(done.source,'cancellation_request');assert.equal(done.reply,CANCEL_TEXT.phoneNoSave.hu);assert.deepEqual(done.contact,{name:'Teszt Elek',email:'teszt@example.test'});
 const q=await voiceTurn({utterances:['Mik a lemondási feltételek?'],clock});assert.notEqual(q.source,'cancellation_request');
});

test('phone: one case per call with the line number; failures tell the caller to write',async()=>{
 const calls=[];const createFn=async a=>{calls.push(a);return {caseId:'tm-x'};};
 const ok=await voiceCancellation({phone:'+36300000000',conversationId:'conv_123456',createFn,clock});
 assert.equal(ok.status,'SAVED');assert.equal(ok.reply,CANCEL_TEXT.phoneSaved.hu);
 assert.equal(calls[0].externalId,'cancel_conv_123456');assert.equal(calls[0].facts.phone,'+36300000000');assert.match(calls[0].summary,/LEMONDÁSI KÉRÉS/);
 assert.equal((await voiceCancellation({phone:null,conversationId:'conv_123456',createFn})).reply,CANCEL_TEXT.phoneFailed.hu);
 const again=await voiceCancellation({phone:'+36300000000',conversationId:'conv_123456',createFn:async()=>{throw Object.assign(Error('x'),{code:'ALREADY_RECORDED'});}});
 assert.equal(again.status,'ALREADY_SAVED');
 assert.equal((await saveCancellation({env:{},fetchImpl:null,args:{},language:'en'})).reply,CANCEL_TEXT.phoneNoSave.en,'switch off: nothing saved');
});

test('the case is labelled as a cancellation and its draft is the cancellation reply',async()=>{
 let sent;const transport=async(p,o)=>{sent=o.body;return {revision:1};};
 await createIntakeRequest({channel:'chat',kind:'cancellation',externalId:'chat_abcdef_123456',facts:{phone:'+36 30 000 0000'},summary:'– Lemondanám a foglalásomat.',
  transport,attestationKey:'a'.repeat(64),tenantId:'sarberki-test',clock:()=>'2026-12-21T10:00:00.000Z'});
 assert.match(sent.p_data.messages[0].text,/^Chates LEMONDÁSI kérés/);
 assert.match(sent.p_data.drafts[0].text,/lemondási kérelm/);assert.equal(sent.p_data.state.approval,'pending');
 await assert.rejects(createIntakeRequest({channel:'chat',kind:'other',externalId:'chat_abcdef_123456',facts:{},summary:'x',transport,attestationKey:'a'.repeat(64)}),/INVALID_INPUT/);
});

test('chat endpoint: the cancellation request is stored, without stay facts, price, Previo or Pushover',async()=>{
 const env={INTAKE_ENABLED:'test-only',INTAKE_CHAT_ENABLED:'test-only',SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',INTAKE_HMAC_KEY:'ab'.repeat(32),
  SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',INTAKE_ACCOUNT_EMAIL:'intake@example.test',INTAKE_ACCOUNT_PASSWORD:'not-a-real-secret',ISOLATED_APPROVAL_ATTESTATION_KEY:'e5'.repeat(32),
  INTAKE_NOTIFY:'pushover',PUSHOVER_API_TOKEN:'t'.repeat(30),PUSHOVER_USER_KEY:'u'.repeat(30),CHAT_PREVIO_PREFILL:'test-only'};
 const body={consent:true,kind:'cancellation',facts:{name:'Teszt Elek',arrival:'2027-07-12'},language:'hu',phone:'',email:'guest@example.test',transcript:['Lemondanám a foglalásomat.']};
 const req=b=>new Request('https://leafy-chimera-2403e5.netlify.app/.netlify/functions/chat-intake',{method:'POST',body:JSON.stringify(b),
  headers:{origin:'https://leafy-chimera-2403e5.netlify.app','sec-fetch-site':'same-origin','content-type':'application/json','x-nf-client-connection-ip':'198.51.100.7'}});
 const calls=[];const fetchImpl=async(url,o={})=>{calls.push({url:String(url),body:o.body?JSON.parse(o.body):null});
  if(String(url).includes('/auth/v1/token'))return new Response(JSON.stringify({access_token:'jwt'}));return new Response(JSON.stringify({revision:1}));};
 const r=await createChatIntakeHandler({env,fetchImpl})(req(body));
 assert.equal(r.status,200);
 const rpc=calls.find(c=>c.url.endsWith('/rest/v1/rpc/sc_intake_create'));
 assert.match(rpc.body.p_data.messages[0].text,/LEMONDÁSI kérés/);
 assert.equal(rpc.body.p_data.state.values.arrival,undefined,'no stay facts from a cancellation form');
 assert.equal(rpc.body.p_data.state.values.email,'guest@example.test');
 assert.ok(!calls.some(c=>/pushover|previo/i.test(c.url)),'no Pushover, no Previo');
 assert.equal((await createChatIntakeHandler({env,fetchImpl})(req({...body,kind:'booking'}))).status,400);
 assert.equal((await createChatIntakeHandler({env,fetchImpl})(req({...body,acceptedTotal:1000}))).status,400);
});
