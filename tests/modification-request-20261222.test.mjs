// Owner 2026-12-22 („Igen, csináld meg”): a request to change an existing booking goes to the staff like a cancellation
// (chat form / phone call-back → daily view; e-mail: the approved „change request received” draft). While a new stay is
// being shaped in the chat or call, „módosítanám a foglalást…” stays the normal correction.
import test from 'node:test';
import assert from 'node:assert/strict';
import {staffRequestKind,MODIFY_TEXT,voiceCancellation} from '../shared-core/cancellation-request.mjs';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {voiceTurn} from '../shared-core/voice-turn.mjs';
import {buildChatInquiryReply} from '../shared-core/inquiry-channel-adapters.mjs';
import {createIntakeRequest} from '../shared-core/server-intake.mjs';
const clock=()=>new Date('2026-12-22T10:00:00Z');
const REQ=['Szeretnék módosítani a foglalásomon.','Módosítanám a foglalást, 3 helyett 4 fő jönne.','A foglalásunkat át szeretnénk tenni augusztusra.','I would like to change my booking.','Ich möchte meine Buchung ändern.','Rad bi spremenil rezervacijo.'];
const NOT=['Nem akarom módosítani a foglalást.','Módosítanám a dátumot július 12-re.','Foglalnék egy faházat.','Szállást keresünk július 10-12.'];

test('detection: change requests vs other sentences; cancellation wins',()=>{
 for(const t of REQ)assert.equal(staffRequestKind(t),'modification',t);
 for(const t of NOT)assert.equal(staffRequestKind(t),null,t);
 assert.equal(staffRequestKind('Lemondanám a foglalásomat.'),'cancellation');
 for(const k of Object.keys(MODIFY_TEXT))for(const l of ['hu','de','en','si'])assert.ok(MODIFY_TEXT[k][l],k+' '+l);
});

test('chat: a change request gets the staff form; during a new stay it stays a correction',()=>{
 const r=createChatInquirySession({clock}).reply('Szeretnék módosítani a foglalásomon.');
 assert.equal(r.staffRequest,'modification');assert.equal(r.text,MODIFY_TEXT.noForm.hu);assert.ok(!r.cancellationRequest);
 const s=createChatInquirySession({clock});s.reply('Július 10-12, 2 fő.');const c=s.reply('Módosítanám a foglalást, 3 fő lesz.');
 assert.equal(c.staffRequest,undefined);assert.equal(s.snapshot().guests,3);
});

test('phone: change request turn and its own case id',async()=>{
 const v=await voiceTurn({utterances:['Szeretnék módosítani a foglalásomon.'],clock});
 assert.equal(v.source,'modification_contact');
 const done=await voiceTurn({utterances:['Szeretnék módosítani a foglalásomon.','Teszt Elek névre, az e-mail-cím teszt kukac example pont test','Igen'],clock});
 assert.equal(done.source,'modification_request');assert.equal(done.reply,MODIFY_TEXT.phoneNoSave.hu);
 const calls=[];const ok=await voiceCancellation({kind:'modification',phone:'+36300000000',conversationId:'conv_123456',createFn:async a=>{calls.push(a);return {caseId:'tm-x'};},clock});
 assert.equal(ok.reply,MODIFY_TEXT.phoneSaved.hu);assert.equal(calls[0].externalId,'change_conv_123456');assert.match(calls[0].summary,/MÓDOSÍTÁSI KÉRÉS/);
});

test('e-mail draft: change acknowledgement without new dates; with dates the normal path stays',()=>{
 assert.match(buildChatInquiryReply({message:'Módosítanám a foglalást, 3 helyett 4 fő jönne.',language:'hu',now:clock()}).text,/foglalásmódosítási kérelm/);
 assert.doesNotMatch(buildChatInquiryReply({message:'Módosítanám a foglalást július 10-12-re, 2 fő.',language:'hu',now:clock()}).text,/foglalásmódosítási kérelm/);
});

test('the case is labelled as a change request',async()=>{
 let sent;await createIntakeRequest({channel:'phone',kind:'modification',externalId:'change_conv_123456',facts:{phone:'+36300000000'},summary:'MÓDOSÍTÁSI KÉRÉS telefonon.',
  transport:async(p,o)=>{sent=o.body;return {revision:1};},attestationKey:'a'.repeat(64),tenantId:'sarberki-test',clock:()=>'2026-12-22T10:00:00.000Z'});
 assert.match(sent.p_data.messages[0].text,/^Telefonos MÓDOSÍTÁSI kérés/);
});

test('an own booking moved earlier or later is a modification; a new stay is not (bug hunt 2026-12-23)',async()=>{
 const {isModificationRequest}=await import('../shared-core/cancellation-request.mjs');
 for(const t of ['A foglalásunkat egy nappal később szeretnénk kezdeni','Could we start our booking one day later?','Können wir unsere Buchung früher beginnen?'])assert.equal(isModificationRequest(t),true,t);
 for(const t of ['Szeretnék foglalni július 10-re, később érkeznénk','Később szeretnénk foglalni','A foglalásunkat nem szeretnénk később kezdeni'])assert.equal(isModificationRequest(t),false,t);
});
