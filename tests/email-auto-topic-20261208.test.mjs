// Owner 2026-12-08: questions about the houses, fishing, cabins and the like are answered automatically (approved facts
// only); a letter on anything else gets NO reply. Booking letters keep the existing path.
import test from 'node:test';
import assert from 'node:assert/strict';
import {threadMessages,planReply,AUTO_GUEST,INFO_WINDOW_MS} from '../shared-core/server-email-auto-plan.mjs';
import {askChatAssist} from '../shared-core/chat-assist.mjs';

const ACC='sarberkiprojecttest@gmail.com',T0=Date.parse('2026-12-08T08:00:00Z');
const CLOCK=()=>new Date(T0+60000);
const one=(text,at=T0)=>threadMessages({messages:[{id:'m1',threadId:'t1',internalDate:String(at),payload:{headers:[
 {name:'From',value:AUTO_GUEST},{name:'To',value:ACC},{name:'Subject',value:'Kérdés'}],text}}]},{bodyOf:p=>p.text});
const never=async()=>{throw Error('offer must not be asked');};
const draftFn=async()=>'LEVÉL';

test('a question with no booking detail is answered from the approved facts',async()=>{
 let asked;
 const p=await planReply({msgs:one('Jó napot! Lehet éjszaka horgászni?'),account:ACC,offerFn:never,draftFn,clock:CLOCK,
  infoFn:async r=>{asked=r;return 'Igen, éjszaka is lehet horgászni.';}});
 assert.equal(p.kind,'info');
 assert.match(p.text,/éjszaka is lehet horgászni/);
 assert.match(p.text,/Ha szeretne foglalni, írja meg az érkezés és a távozás napját/,'invites a booking at the end');
 assert.equal(asked.text,'Jó napot! Lehet éjszaka horgászni?');
});

test('off-topic or unanswerable (assistant returns null) → no automatic reply',async()=>{
 for(const infoFn of [async()=>null,async()=>'',async()=>{throw Error('down');},null]){
  const p=await planReply({msgs:one('Ki nyerte tegnap a meccset?'),account:ACC,offerFn:never,draftFn,clock:CLOCK,infoFn});
  assert.equal(p.kind,'skip');assert.equal(p.text,null);
 }
});

test('an old unanswered letter is not sent to the model again',async()=>{
 let calls=0;
 const p=await planReply({msgs:one('Van parkoló?',T0-INFO_WINDOW_MS-60000),account:ACC,offerFn:never,draftFn,clock:CLOCK,infoFn:async()=>{calls++;return 'Van.';}});
 assert.equal(p.kind,'skip');assert.equal(calls,0);
});

test('a letter with booking detail keeps the booking path (the assistant is not asked)',async()=>{
 const p=await planReply({msgs:one('Jó napot! A Családi faházat szeretnénk 2027. május 20-tól 23-ig.'),account:ACC,
  offerFn:async()=>({status:'MISSING',reason:'ADULTS',text:'hány fő?'}),draftFn,clock:CLOCK,infoFn:async()=>{throw Error('not here');}});
 assert.equal(p.kind,'ask');assert.equal(p.text,'LEVÉL');
});

test('e-mail mode tells the model to give no answer to off-topic or greeting-only letters',async()=>{
 const env={CHAT_ASSIST_ENABLED:'test-only',OPENAI_TRANSLATION_API_KEY:'sk-synthetic-not-real',CHAT_ASSIST_MODEL:'synthetic-model'};
 const sent=[];
 const fetchImpl=async(url,init)=>{sent.push(JSON.parse(init.body));return new Response(JSON.stringify({output_text:'UNKNOWN'}),{status:200});};
 assert.equal(await askChatAssist({message:'Ki nyerte a meccset?',language:'hu'},{env,fetchImpl,audience:'email'}),null);
 assert.match(sent[0].instructions,/off-topic messages \(anything else, e\.g\. bank, invoice, newsletter[^]*reply exactly UNKNOWN/);
 await askChatAssist({message:'Szia',language:'hu'},{env,fetchImpl});
 assert.match(sent[1].instructions,/Greetings, thanks and small talk: answer briefly/,'the chatbot keeps its own behaviour');
});
