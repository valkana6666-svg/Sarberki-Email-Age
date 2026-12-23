// Owner 2026-12-23: the daily read-only activity on the live Supabase project (keeps it from being paused).
import test from 'node:test';
import assert from 'node:assert/strict';
import {liveDbActivity} from '../scripts/live-db-activity.mjs';
const URL='https://abcdefghijklmnopqrst.supabase.co',KEY='sb_publishable_example';
const fake=(auth,db)=>{const calls=[];return {calls,fetchImpl:async(u,o)=>{calls.push({u,o});const [s,b]=u.includes('/auth/')?auth:db;return new Response(JSON.stringify(b),{status:s});}};};

test('not configured: a heads-up, no request',async()=>{assert.ok((await liveDbActivity({})).warn);});
test('only GET requests, never the TEST project',async()=>{
 const f=fake([200,{}],[200,[]]);assert.match(await liveDbActivity({url:URL,key:KEY,fetchImpl:f.fetchImpl}),/elérhető/);
 assert.ok(f.calls.every(c=>c.o.method==='GET'&&!c.o.body));assert.equal(f.calls.length,2);
 await assert.rejects(liveDbActivity({url:'https://mojnqizbcaczstguikpv.supabase.co',key:KEY,fetchImpl:f.fetchImpl}),/TEST/);
 await assert.rejects(liveDbActivity({url:'https://example.com',key:KEY,fetchImpl:f.fetchImpl}),/formátum/);
});
test('row-level refusal still counts as a database answer; paused or broken is a failure',async()=>{
 assert.match(await liveDbActivity({url:URL,key:KEY,fetchImpl:fake([200,{}],[401,{code:'42501'}]).fetchImpl}),/adatbázis válaszolt/);
 await assert.rejects(liveDbActivity({url:URL,key:KEY,fetchImpl:fake([503,{}],[200,[]]).fetchImpl}),/szünetel/);
 await assert.rejects(liveDbActivity({url:URL,key:KEY,fetchImpl:fake([200,{}],[540,{message:'paused'}]).fetchImpl}),/nem futott le/);
});
