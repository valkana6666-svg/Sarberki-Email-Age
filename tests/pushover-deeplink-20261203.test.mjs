// Owner 2026-12-03: tapping a Pushover note opens THAT booking (daily view or finance view), no searching.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {notifyOperator} from '../netlify/functions/intake.mjs';
import {notifyPushover} from '../shared-core/operator-notify.mjs';
const env={INTAKE_NOTIFY:'pushover',PUSHOVER_API_TOKEN:'t'.repeat(30),PUSHOVER_USER_KEY:'u'.repeat(30)};
const capture=()=>{const sent=[];return {sent,f:async(u,o)=>{sent.push(JSON.parse(o.body));return new Response('{}');}};};
const ID='tm-'+'a'.repeat(24);
test('chat/phone request note links to its case; a bad or missing id keeps the plain daily view',async()=>{
 const {sent,f}=capture();
 await notifyOperator(env,f,'chat','',ID);await notifyOperator(env,f,'phone','x','tm-../evil');await notifyOperator(env,f,'chat');
 assert.equal(sent[0].url,'https://leafy-chimera-2403e5.netlify.app/napi-kezelo/?case='+ID);
 assert.equal(sent[1].url,'https://leafy-chimera-2403e5.netlify.app/napi-kezelo/');assert.equal(sent[2].url,sent[1].url);
});
test('Previo booking note and deposit alerts carry the case; the callers pass it',async()=>{
 const {sent,f}=capture();await notifyPushover(env,f,'x',{caseId:ID});await notifyPushover(env,f,'x',{caseId:ID,view:'finance'});
 assert.match(sent[0].url,/\/napi-kezelo\/\?case=tm-a{24}$/);assert.match(sent[1].url,/\/napi-kezelo\/penzugy\.html\?case=tm-a{24}$/);
 const bc=readFileSync('netlify/functions/booking-cases.mjs','utf8');
 assert.equal((bc.match(/previoBookingNote\(saved\),\{caseId:saved\.case_id\}/g)||[]).length,2);
 assert.match(readFileSync('netlify/functions/chat-intake.mjs','utf8'),/jóváhagyás a napi kezelőben\.',created\?\.caseId,site\)/);
 assert.match(readFileSync('netlify/functions/intake.mjs','utf8'),/notifyOperator\(env,fetchImpl,input\.channel,'',caseId\)/);
 assert.equal((readFileSync('netlify/functions/voice-request.mjs','utf8').match(/\(extra,caseId\)=>notifyOperator\(env,fetchImpl,'phone',extra,caseId\)/g)||[]).length,2);
 assert.match(readFileSync('napi-kezelo/napi.mjs','utf8'),/openWithRequest\(target\)\.then\(\(\)=>\{const d=el\('case-detail'\);if\(!d\.hidden\)d\.scrollIntoView/);
});
