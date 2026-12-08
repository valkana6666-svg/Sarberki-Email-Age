import test from 'node:test';
import assert from 'node:assert/strict';
import {asModernFunction} from '../shared-core/server-lambda-adapter.mjs';

const six=['booking-cases','chatbot-test-config','decision-parity-fixture','operator-session','translate-incoming','writer-reader-fixture'];

test('the six functions export only a modern default (no 4 KB environment cap)',async()=>{
 for(const name of six){
  const mod=await import(`../netlify/functions/${name}.mjs`);
  assert.equal(mod.handler,undefined,name+': a named handler export forces Lambda compatibility mode');
  assert.equal(typeof mod.default,'function',name);
 }
});

test('request fields reach the handler as in the event form',async()=>{
 let seen;
 const fn=asModernFunction(async event=>{seen=event;return {statusCode:201,headers:{'Content-Type':'application/json','Set-Cookie':'a=1; HttpOnly'},body:'{"ok":true}'};});
 const res=await fn(new Request('https://x.test/.netlify/functions/booking-cases?action=list&n=2',{method:'POST',
  headers:{'Content-Type':'application/json',Cookie:'s=abc',Authorization:'Bearer t'},body:'{"a":1}'}));
 assert.equal(seen.httpMethod,'POST');
 assert.equal(seen.body,'{"a":1}');
 assert.equal(seen.isBase64Encoded,false);
 assert.deepEqual(seen.queryStringParameters,{action:'list',n:'2'});
 assert.equal(seen.headers['content-type'],'application/json');
 assert.equal(seen.headers.cookie,'s=abc');
 assert.equal(seen.headers.authorization,'Bearer t');
 assert.equal(seen.multiValueHeaders,undefined);
 assert.equal(res.status,201);
 assert.equal(res.headers.get('set-cookie'),'a=1; HttpOnly');
 assert.deepEqual(await res.json(),{ok:true});
});

test('GET has a null body and empty query; 204 and base64 results convert',async()=>{
 let seen;
 const empty=asModernFunction(async event=>{seen=event;return {statusCode:204,headers:{}};});
 const r1=await empty(new Request('https://x.test/f'));
 assert.equal(seen.body,null);
 assert.deepEqual(seen.queryStringParameters,{});
 assert.equal(r1.status,204);
 const bin=asModernFunction(async()=>({statusCode:200,headers:{'Content-Type':'application/octet-stream'},body:Buffer.from('hi').toString('base64'),isBase64Encoded:true}));
 assert.equal(await (await bin(new Request('https://x.test/f'))).text(),'hi');
});

test('the operator-session function refuses an empty request through the modern entry too',async()=>{
 const mod=await import('../netlify/functions/operator-session.mjs');
 const res=await mod.default(new Request('https://x.test/.netlify/functions/operator-session',{method:'POST',headers:{'Content-Type':'text/plain'},body:'x'}));
 assert.ok(res.status>=400&&res.status<500);
});
