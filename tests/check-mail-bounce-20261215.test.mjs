// Owner 2026-12-15: a check letter that cannot be delivered (misheard address) → one Pushover per notice, in its run
// window; nothing without the switches; no address or text in the Pushover. Synthetic only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {runCheckMailBounce,bouncedCheckMail,bounceText,BOUNCE_WINDOW_MS} from '../shared-core/server-check-mail-bounce.mjs';

const NOW=Date.parse('2026-12-15T19:25:00Z'),END=Math.floor(NOW/BOUNCE_WINDOW_MS)*BOUNCE_WINDOW_MS;
const dsn=(marker)=>Buffer.from('From: Mail Delivery Subsystem <mailer-daemon@googlemail.com>\r\nSubject: Delivery Status Notification (Failure)\r\n\r\nAddress not found\r\n\r\n----- Original message -----\r\nTo: kitalalt.cim@example.test\r\n'+marker+'\r\n\r\nKedves Teszt!','utf8').toString('base64url');
const mailbox=msgs=>{const calls=[];return {calls,fetchImpl:async url=>{const u=String(url);calls.push(u);
 if(u.includes('/messages?'))return new Response(JSON.stringify({messages:msgs.map(m=>({id:m.id}))}));
 if(u.includes('/threads/'))return new Response(JSON.stringify({messages:[{payload:{headers:[{name:'X-Sarberki-Reply',value:'chat-check:tm-0123456789abcdef0123456a'}]}}]}));
 const m=msgs.find(x=>u.includes('/messages/'+x.id+'?'));return new Response(JSON.stringify({id:m.id,threadId:m.thread||'',internalDate:String(m.at),raw:m.raw}));}};};
const ENV={VOICE_CHECK_MAIL:'test-only',INTAKE_NOTIFY:'pushover'};
const tokenFn=async()=>({token:'synthetic'});
test('marker → channel and case; other notices ignored',()=>{
 assert.deepEqual(bouncedCheckMail(Buffer.from(dsn('X-Sarberki-Reply: voice-check:tm-0123456789abcdef01234567'),'base64url').toString()),{channel:'voice',caseId:'tm-0123456789abcdef01234567'});
 assert.equal(bouncedCheckMail('Delivery failed, no marker'),null);
 assert.doesNotMatch(bounceText('voice'),/@/);assert.match(bounceText('chat'),/chates/);
});
test('one Pushover per bounced check letter in the window; older ones and foreign bounces are skipped',async()=>{
 const box=mailbox([
  {id:'aaaaaaaa1',at:END-60000,raw:dsn('X-Sarberki-Reply: voice-check:tm-0123456789abcdef01234567')},
  {id:'aaaaaaaa2',at:END-BOUNCE_WINDOW_MS-60000,raw:dsn('X-Sarberki-Reply: chat-check:tm-0123456789abcdef01234568')},
  {id:'aaaaaaaa3',at:END-120000,raw:dsn('X-Sarberki-Reply: offer:tm-0123456789abcdef01234569')}]);
 const sent=[];const r=await runCheckMailBounce({env:ENV,fetchImpl:box.fetchImpl,now:()=>NOW,tokenFn,notify:async(env,f,text,o)=>{sent.push({text,o});return true;}});
 assert.deepEqual(r,{status:'ran',checked:2,found:1,sent:1});
 assert.equal(sent[0].o.caseId,'tm-0123456789abcdef01234567');assert.match(sent[0].text,/telefonos foglalás ellenőrző levele nem kézbesíthető/);
 assert.doesNotMatch(sent[0].text,/example|kitalalt|Kedves/,'no address or letter text');
});
test('the marker is read from the thread of our sent letter when the notice does not carry it (Gmail threads them)',async()=>{
 const box=mailbox([{id:'bbbbbbbb1',thread:'tttttttt1',at:END-30000,raw:dsn('(no original headers)')}]);
 const sent=[];const r=await runCheckMailBounce({env:ENV,fetchImpl:box.fetchImpl,now:()=>NOW,tokenFn,notify:async(env,f,text,o)=>{sent.push({text,o});return true;}});
 assert.equal(r.sent,1);assert.equal(sent[0].o.caseId,'tm-0123456789abcdef0123456a');assert.match(sent[0].text,/chates/);
});
test('off without the switches; never throws on a bad mailbox',async()=>{
 let n=0;const f=async()=>{n++;return new Response('{}');};
 assert.equal((await runCheckMailBounce({env:{VOICE_CHECK_MAIL:'test-only'},fetchImpl:f,tokenFn})).status,'off');
 assert.equal((await runCheckMailBounce({env:{INTAKE_NOTIFY:'pushover'},fetchImpl:f,tokenFn})).status,'off');assert.equal(n,0);
 assert.equal((await runCheckMailBounce({env:ENV,fetchImpl:async()=>{throw Error('net');},tokenFn})).status,'read_failed');
 assert.equal((await runCheckMailBounce({env:ENV,fetchImpl:f,tokenFn:async()=>({stage:'setup'})})).status,'auth_failed');
});
