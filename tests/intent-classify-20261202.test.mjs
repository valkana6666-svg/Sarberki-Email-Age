// Owner 2026-12-02: the language model reads the message first; its label only routes, never sets a fact.
import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyIntents,parseIntentLabels,intentConfigured} from '../shared-core/intent-classify.mjs';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {voiceTurn,voiceFacts} from '../shared-core/voice-turn.mjs';
import {createChatIntentHandler} from '../netlify/functions/chat-intent.mjs';
const ENV={CHAT_ASSIST_ENABLED:'test-only',OPENAI_TRANSLATION_API_KEY:'sk-test-0123456789',CHAT_ASSIST_MODEL:'test-model'};
const CLOCK=()=>new Date('2026-12-02T12:00:00Z');
const reply=labels=>async()=>({ok:true,json:async()=>({output_text:JSON.stringify({labels})})});

test('configuration: same switch and key as the assistant; CHAT_INTENT=off turns it off',()=>{
 assert.deepEqual(intentConfigured(ENV),{key:ENV.OPENAI_TRANSLATION_API_KEY,model:'test-model'});
 assert.equal(intentConfigured({...ENV,CHAT_INTENT:'off'}),null);
 assert.equal(intentConfigured({...ENV,CHAT_ASSIST_ENABLED:''}),null);
 assert.equal(intentConfigured({...ENV,CHAT_INTENT_MODEL:'small-model'}).model,'small-model');
});
test('request: strict JSON schema, store:false, messages as numbered data',async()=>{
 let sent;const f=async(url,o)=>{sent={url,body:JSON.parse(o.body)};return reply(['stay','question'])();};
 assert.deepEqual(await classifyIntents({messages:['Szeretnék foglalni.','Mennyibe kerül a VIP?']},{env:ENV,fetchImpl:f}),['stay','question']);
 assert.equal(sent.body.store,false);assert.equal(sent.body.text.format.type,'json_schema');assert.equal(sent.body.text.format.strict,true);
 assert.match(sent.body.input[0].content[0].text,/^1\. Szeretnék foglalni\.\n2\. Mennyibe kerül a VIP\?$/);
});
test('any odd output or failure gives null (rules only)',async()=>{
 assert.equal(parseIntentLabels('{"labels":["question"]}',2),null);
 assert.equal(parseIntentLabels('{"labels":["book","question"]}',2),null);
 assert.equal(parseIntentLabels('not json',1),null);
 assert.deepEqual(parseIntentLabels('{"labels":["other"]}',1,2),[null,null,'other']);
 assert.equal(await classifyIntents({messages:['x']},{env:ENV,fetchImpl:async()=>{throw Error('net');}}),null);
 assert.equal(await classifyIntents({messages:['x']},{env:ENV,fetchImpl:async()=>({ok:false})}),null);
 assert.equal(await classifyIntents({messages:['x']},{env:{},fetchImpl:reply(['other'])}),null);
});
test('a question label never changes the stay; dates in the message still go the booking way',()=>{
 const s=createChatInquirySession({language:'hu',clock:CLOCK});
 s.reply('VIP faház, 2027. július 10–12., 4 felnőtt, gyermek nincs');const before=JSON.stringify(s.snapshot());
 const r=s.reply('És a családi házban van kandalló?',{question:true});
 assert.equal(r.decision,null);assert.equal(r.noAssist,false);assert.equal(JSON.stringify(s.snapshot()),before);
 const u=s.reply('Mi lenne, ha 2027. július 11–13. lenne?',{question:true});assert.ok(u.decision);
 assert.equal(u.decision.facts.dates.arrival,'2027-07-11');
});
test('without the label the old routing is unchanged; an availability question still asks for the dates',()=>{
 const s=createChatInquirySession({language:'hu',clock:CLOCK});s.reply('Szeretnék foglalni.');
 const r=s.reply('Van szabad hely?',{question:true});assert.match(r.text,/dátum/);
});
test('phone: the model\'s question label keeps a cabin named in a question out of the stay',async()=>{
 const utterances=['Szeretnék foglalni.','A családi háznak van terasza?','2027. július 10-től 12-ig, két felnőtt, VIP faház.'];
 const classifyFn=async({messages})=>messages.map(m=>/terasz/.test(m)?'question':'stay');
 const r=await voiceTurn({utterances:utterances.slice(0,2),clock:CLOCK,classifyFn});
 assert.equal(r.facts?.cabin??null,null);
 const f=voiceFacts(utterances,{clock:CLOCK,questions:new Set([utterances[1]])});assert.match(String(f.facts.cabin),/^vip$/i);
 const broken=await voiceTurn({utterances:utterances.slice(0,2),clock:CLOCK,classifyFn:async()=>{throw Error('x');}});
 assert.ok(typeof broken.reply==='string'&&broken.reply.length>0);
});
test('chat-intent endpoint: same-origin JSON only, at most 8 messages',async()=>{
 const h=createChatIntentHandler({env:ENV,fetchImpl:reply(['question'])});
 const req=(body,headers={})=>new Request('https://x/.netlify/functions/chat-intent',{method:'POST',body:JSON.stringify(body),
  headers:{'content-type':'application/json',origin:'https://leafy-chimera-2403e5.netlify.app','sec-fetch-site':'same-origin',...headers}});
 assert.deepEqual(await (await h(req({messages:['Mennyibe kerül?']}))).json(),{labels:['question']});
 assert.equal((await h(req({messages:['x']},{origin:'https://evil.example'}))).status,403);
 assert.equal((await h(req({messages:Array(9).fill('x')}))).status,400);
 assert.equal((await h(req({messages:['x'],extra:1}))).status,400);
 assert.equal((await createChatIntentHandler({env:{}})(req({messages:['x']}))).status,503);
});
