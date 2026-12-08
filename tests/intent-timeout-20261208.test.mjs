// Owner's call 2026-12-08: every phone answer waited ~5–6 s for the intent classifier. It now gives up after 2.5 s.
import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyIntents,INTENT_TIMEOUT_MS} from '../shared-core/intent-classify.mjs';

test('a slow classifier is abandoned after 2.5 s and the turn goes on without labels',async()=>{
 assert.equal(INTENT_TIMEOUT_MS,2500);
 const env={CHAT_ASSIST_ENABLED:'test-only',OPENAI_TRANSLATION_API_KEY:'sk-synthetic-not-real',CHAT_ASSIST_MODEL:'synthetic-model'};
 let signal;
 const fetchImpl=(url,init)=>{signal=init.signal;return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason)));};
 const keep=setTimeout(()=>{},2000); // AbortSignal.timeout does not keep the test process alive
 const t0=Date.now();
 const r=await classifyIntents({messages:['Szeretnék foglalni.']},{env,fetchImpl,timeoutMs:50});
 assert.equal(r,null);assert.ok(signal.aborted);assert.ok(Date.now()-t0<1000);clearTimeout(keep);
});
