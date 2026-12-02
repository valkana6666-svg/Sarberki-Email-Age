// Owner 2026-12-02: (1) every discount with percent and amount in the Previo note, with a deduction check;
// (2) the whole chat (guest + chatbot) is kept in the case for the staff. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {priceBreakdownNote} from '../shared-core/returning-guest.mjs';
import {createChatIntakeHandler,chatSummary,validConversation,chatTranscript} from '../netlify/functions/chat-intake.mjs';
import {prefillNote} from '../shared-core/server-chat-prefill.mjs';

test('price note: no discount → list = paid, "Kedvezmény nincs", check passes',()=>{
 const n=priceBreakdownNote({accommodation:126000,tourismTax:2200,total:128200});
 assert.equal(n,' Árbontás. Listaár szállás 126000 Ft. Kedvezmény nincs. Szállásdíj 126000 Ft. IFA 2200 Ft. Összesen 128200 Ft. Levonás ellenőrizve.');
});
test('price note: 20% + 7th night free, each with amount, and the deduction is checked',()=>{
 const n=priceBreakdownNote({listAccommodation:140000,accommodation:96000,tourismTax:3850,total:99850,returningDiscount:{pct:20,amount:28000},weeklyFree:{freeNights:1,amount:16000}});
 assert.match(n,/Törzsvendég kedvezmény 20 százalék levonva 28000 Ft\./);assert.match(n,/Hetedik éjszaka ingyen 1 éjszaka levonva 16000 Ft\./);
 assert.match(n,/Szállásdíj 96000 Ft\. IFA 3850 Ft\. Összesen 99850 Ft\. Levonás ellenőrizve\.$/);
 assert.doesNotMatch(n,/[%:,=]|(?<=\s)-/,'Previo drops % : , = - – plain words only');
});
test('price note: a deduction that does not add up is flagged',()=>{
 assert.match(priceBreakdownNote({listAccommodation:140000,accommodation:100000,tourismTax:0,returningDiscount:{pct:20,amount:28000}}),/Levonás nem egyezik\. Ellenőrizd az árat\.$/);
});
test('price note: 7=6 only, without returning guest',()=>{
 const n=priceBreakdownNote({listAccommodation:294000,accommodation:252000,tourismTax:7700,total:259700,weeklyFree:{freeNights:1,amount:42000}});
 assert.match(n,/Hetedik éjszaka ingyen 1 éjszaka levonva 42000 Ft\./);assert.doesNotMatch(n,/Törzsvendég/);assert.match(n,/Levonás ellenőrizve\.$/);
});
test('the whole chat note stays within Previo\'s 600 characters with both discounts',()=>{
 const q={listAccommodation:588000,accommodation:376320,tourismTax:15400,total:391720,returningDiscount:{pct:20,amount:117600,lastStay:'2026-10-18'},weeklyFree:{freeNights:2,amount:94080}};
 assert.ok((prefillNote({status:'eligible',pct:20,lastStay:'2026-10-18'},q)+priceBreakdownNote(q)).length<=600);
});

test('chat log: both sides, in order, labelled',()=>{
 const s=chatSummary({head:'',transcript:['x'],conversation:[{role:'bot',text:'Üdvözöljük!'},{role:'guest',text:'Szabad 2027. 09. 13–16.?'},{role:'bot',text:'Igen, szabad. Ár 168 300 Ft.'}]});
 assert.equal(s,'Teljes chat-beszélgetés (kezelői napló):\n🤖 Chatbot: Üdvözöljük!\n💬 Vendég: Szabad 2027. 09. 13–16.?\n🤖 Chatbot: Igen, szabad. Ár 168 300 Ft.');
});
test('chat log: long chats are shortened to fit, guest lines kept, newest kept',()=>{
 const conv=[];for(let i=0;i<40;i++)conv.push({role:'guest',text:'Kérdés '+i},{role:'bot',text:'Válasz '.repeat(300)+i});
 const s=chatSummary({head:'H\n',transcript:[],conversation:conv});
 assert.ok(s.length<=7600);assert.match(s,/💬 Vendég: Kérdés 39/);assert.match(s,/🤖 Chatbot: Válasz/);
});
test('chat log validation and the old guest-only form without a log',()=>{
 assert.equal(validConversation([{role:'guest',text:'a'}]),true);
 for(const bad of [[],[{role:'admin',text:'a'}],[{role:'bot',text:''}],'x',Array(81).fill({role:'bot',text:'a'})])assert.equal(validConversation(bad),false);
 assert.equal(chatSummary({head:'',transcript:['Deluxe kérnénk']}),'A vendég üzenetei a chatben (kezelői összefoglaló):\n– Deluxe kérnénk');
});
test('chat-intake stores the whole chat in the case; a bad log is refused',async()=>{
 const env={INTAKE_ENABLED:'test-only',INTAKE_CHAT_ENABLED:'test-only',SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',INTAKE_HMAC_KEY:'ab'.repeat(32),
  SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',INTAKE_ACCOUNT_EMAIL:'intake@example.test',INTAKE_ACCOUNT_PASSWORD:'not-a-real-secret',ISOLATED_APPROVAL_ATTESTATION_KEY:'e5'.repeat(32)};
 const body={consent:true,facts:{arrival:'2027-07-12',departure:'2027-07-15',adults:2,children:0,cabin:'deluxe'},language:'hu',phone:'+36 30 000 0000',transcript:['Deluxe faházat kérnénk.'],
  conversation:[{role:'bot',text:'Üdvözöljük!'},{role:'guest',text:'Deluxe faházat kérnénk.'},{role:'bot',text:'Szabad, az ár 192 300 Ft.'}]};
 const req=b=>new Request('https://leafy-chimera-2403e5.netlify.app/.netlify/functions/chat-intake',{method:'POST',body:JSON.stringify(b),
  headers:{origin:'https://leafy-chimera-2403e5.netlify.app','sec-fetch-site':'same-origin','content-type':'application/json'}});
 const calls=[];const fetchImpl=async(url,o={})=>{calls.push({url:String(url),body:o.body?JSON.parse(o.body):null});
  if(String(url).includes('/auth/v1/token'))return new Response(JSON.stringify({access_token:'jwt'}));return new Response(JSON.stringify({caseId:'tm-x',revision:1}));};
 const r=await createChatIntakeHandler({env,fetchImpl})(req(body));assert.equal(r.status,200);
 const data=calls.find(c=>c.url.endsWith('/rest/v1/rpc/sc_intake_create')).body.p_data;
 assert.deepEqual(data.callTranscript.lines,[{role:'agent',text:'Üdvözöljük!'},{role:'caller',text:'Deluxe faházat kérnénk.'},{role:'agent',text:'Szabad, az ár 192 300 Ft.'}]);
 assert.doesNotMatch(data.messages[0].text,/Szabad, az ár/,'the engine still reads the guest lines only');
 assert.equal((await createChatIntakeHandler({env,fetchImpl})(req({...body,conversation:[{role:'x',text:'a'}]}))).status,400);
});
test('chat transcript shape: roles mapped, long lines cut, invalid log → none',()=>{
 assert.deepEqual(chatTranscript([{role:'bot',text:'a  b'},{role:'guest',text:'c'}]),[{role:'agent',text:'a b'},{role:'caller',text:'c'}]);
 assert.equal(chatTranscript([{role:'bot',text:'x'.repeat(3000)}])[0].text.length,1500);
 assert.equal(chatTranscript([{role:'nobody',text:'x'}]),null);assert.equal(chatTranscript(undefined),null);
});

// Owner 2026-12-02: a repeated press (same requestId → the database answers 409 „already recorded”) is no failure.
test('repeated chat request: "sent" (duplicate), no second case, no Previo; a real storage failure still says "try later"',async()=>{
 const env={INTAKE_ENABLED:'test-only',INTAKE_CHAT_ENABLED:'test-only',SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',INTAKE_HMAC_KEY:'ab'.repeat(32),
  SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',INTAKE_ACCOUNT_EMAIL:'intake@example.test',INTAKE_ACCOUNT_PASSWORD:'not-a-real-secret',ISOLATED_APPROVAL_ATTESTATION_KEY:'e5'.repeat(32),CHAT_PREVIO_PREFILL:'test-only'};
 const body={consent:true,facts:{arrival:'2027-07-12',departure:'2027-07-15',adults:2,children:0,cabin:'deluxe'},language:'hu',phone:'+36 30 000 0000',transcript:['Deluxe kérnénk.'],requestId:'0b9a4c2e-1111-4222-8333-944455556666'};
 const req=()=>new Request('https://leafy-chimera-2403e5.netlify.app/.netlify/functions/chat-intake',{method:'POST',body:JSON.stringify(body),
  headers:{origin:'https://leafy-chimera-2403e5.netlify.app','sec-fetch-site':'same-origin','content-type':'application/json'}});
 for(const [status,expect] of [[409,{http:200,body:{status:'sent',duplicate:true}}],[500,{http:503}]]){
  const urls=[];const fetchImpl=async url=>{urls.push(String(url));
   if(String(url).includes('/auth/v1/token'))return new Response(JSON.stringify({access_token:'jwt'}));
   if(String(url).includes('sc_intake_create'))return new Response('{"code":"23505"}',{status});
   return new Response('{}');};
  const r=await createChatIntakeHandler({env,fetchImpl})(req());
  assert.equal(r.status,expect.http);if(expect.body)assert.deepEqual(await r.json(),expect.body);
  assert.ok(!urls.some(u=>u.includes('previo')),'no Previo call');
 }
});
