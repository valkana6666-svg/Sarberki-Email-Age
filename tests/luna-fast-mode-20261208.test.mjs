// Owner 2026-12-08 („6.0 ra”): both Luna models run with reasoning:none in all four model calls (as measured in the A/B test).
import test from 'node:test';
import assert from 'node:assert/strict';
import {fastMode} from '../shared-core/model-options.mjs';
import {askChatAssist} from '../shared-core/chat-assist.mjs';

test('fast mode for the Luna models only',()=>{
 assert.deepEqual(fastMode('gpt-6-luna'),{reasoning:{effort:'none'}});
 assert.deepEqual(fastMode('gpt-5.6-luna'),{reasoning:{effort:'none'}});
 for(const m of ['gpt-4.1-mini','synthetic-model','',undefined,'gpt-6-luna-x'])assert.deepEqual(fastMode(m),{});
});

test('the chat answer call sends reasoning:none with gpt-6-luna',async()=>{
 const sent=[];
 const fetchImpl=async(url,init)=>{sent.push(JSON.parse(init.body));return new Response(JSON.stringify({output_text:'UNKNOWN'}),{status:200});};
 await askChatAssist({message:'Van parkoló?',language:'hu'},{env:{CHAT_ASSIST_ENABLED:'test-only',OPENAI_TRANSLATION_API_KEY:'sk-synthetic-not-real',CHAT_ASSIST_MODEL:'gpt-6-luna'},fetchImpl});
 assert.equal(sent[0].model,'gpt-6-luna');assert.deepEqual(sent[0].reasoning,{effort:'none'});
});
