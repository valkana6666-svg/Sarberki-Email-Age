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

test('a booking letter with a question: the question is answered first, then the booking part',async()=>{
 let asked;
 const p=await planReply({msgs:one('Jó napot! A Családi faházat szeretnénk 2027. május 20-tól 23-ig, 2 felnőtt. Lehet kutyát vinni?'),account:ACC,
  offerFn:async()=>({status:'AVAILABLE',total:189000,text:'Családi faház, 2027. május 20–23., 2 felnőtt: 189 000 Ft.'}),draftFn,clock:CLOCK,
  infoFn:async r=>{asked=r;return 'Igen, kutyát is hozhat.';}});
 assert.equal(p.kind,'offer');assert.equal(p.offerTotal,189000);
 assert.equal(asked.text,'Lehet kutyát vinni?','only the question goes to the assistant');
 const lines=p.text.split('\n');
 assert.equal(lines[0],'Tisztelt Vendégünk!');assert.equal(lines[2],'Igen, kutyát is hozhat.');
 assert.ok(p.text.indexOf('kutyát is hozhat')<p.text.indexOf('189 000 Ft'));
});

test('a booking letter without a question, or an unanswerable one, keeps the booking letter unchanged',async()=>{
 const offerFn=async()=>({status:'MISSING',reason:'ADULTS',text:'hány fő?'});
 let calls=0;
 const a=await planReply({msgs:one('A Családi faházat szeretnénk 2027. május 20-tól 23-ig.'),account:ACC,offerFn,draftFn,clock:CLOCK,infoFn:async()=>{calls++;return 'x';}});
 assert.equal(a.text,'LEVÉL');assert.equal(calls,0);
 const b=await planReply({msgs:one('A Családi faházat szeretnénk 2027. május 20-tól 23-ig. Ki nyerte a meccset?'),account:ACC,offerFn,draftFn,clock:CLOCK,infoFn:async()=>null});
 assert.equal(b.text,'LEVÉL');
});

test('automatic letters ask for the Reply button; the final letter after acceptance does not',async()=>{
 const {REPLY_HINT,heldText}=await import('../shared-core/server-email-auto-plan.mjs');
 const info=await planReply({msgs:one('Lehet éjszaka horgászni?'),account:ACC,offerFn:never,draftFn,clock:CLOCK,infoFn:async()=>'Igen.'});
 assert.ok(info.text.includes(REPLY_HINT.hu));
 const offer=await planReply({msgs:one('A Családi faházat szeretnénk 2027. május 20-tól 23-ig, 2 felnőtt.'),account:ACC,
  offerFn:async()=>({status:'AVAILABLE',total:1000,text:'Ajánlat 1 000 Ft.'}),draftFn,clock:CLOCK});
 assert.ok(offer.text.includes(REPLY_HINT.hu));
 assert.ok(offer.text.indexOf(REPLY_HINT.hu)<offer.text.indexOf('Üdvözlettel'));
 assert.ok(!heldText('hu',{created:true,total:1000}).includes(REPLY_HINT.hu));
 for(const l of ['de','en','si'])assert.ok(REPLY_HINT[l].length>40);
});
