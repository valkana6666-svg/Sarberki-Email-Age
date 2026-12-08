// Owner 2026-12-08: the automatic e-mail TEST chain's case is shown as e-mail in the daily view, not as a chatbot chat.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('the intake marks the e-mail chain origin; the case view passes it (also for cases recorded before the marker)',()=>{
 assert.match(read('shared-core/server-intake.mjs'),/source==='email-auto'\?\{origin:'email-auto'\}/);
 const view=read('netlify/functions/booking-cases.mjs');
 assert.match(view,/origin:data\.sourceReceipt\?\.provider==='chat'&&\(data\.sourceReceipt\?\.origin==='email-auto'\|\|/);
 assert.match(view,/startsWith\('E-mailes foglalási igény \(automatikus TEST-lánc'\)/);
});

test('the daily view labels the e-mail chain as e-mail, the chat and the phone keep their labels',()=>{
 const napi=read('napi-kezelo/napi.mjs');
 assert.match(napi,/mail\?'Teljes e-mail-levélváltás'/);
 assert.match(napi,/mail\?'🤖 Automatikus válasz: ':chat\?'🤖 Chatbot: ':'🤖 Asszisztens: '/);
 assert.match(napi,/mail\?'✉️ Vendég: ':chat\?'💬 Vendég: ':'📞 Hívó: '/);
 assert.match(napi,/record\.origin==='email-auto'\?'e-mail \(automatikus TEST-lánc, Gmail-szál\)'/);
});
