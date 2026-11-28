// Owner 2026-11-28: the ElevenLabs post-call webhook saves the whole transcript of the call's case. Synthetic only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,createHash} from 'node:crypto';
import {createVoicePostcallHandler,postcallSignatureValid,postcallHistory,TEST_AGENT_ID} from '../netlify/functions/voice-postcall.mjs';

const SECRET='whsec_'+'s'.repeat(30),NOW=Date.parse('2026-11-28T12:00:00Z');
const sign=(raw,t=Math.floor(NOW/1000))=>`t=${t},v0=${createHmac('sha256',SECRET).update(`${t}.${raw}`).digest('hex')}`;
const body=(over={})=>JSON.stringify({type:'post_call_transcription',data:{agent_id:TEST_AGENT_ID,conversation_id:'conv_postcall01',
 transcript:[{role:'agent',message:'Üdvözlöm!'},{role:'user',message:'Deluxe május 15-étől 20-áig.'},{role:'agent',message:null,tool_calls:[{}]},{role:'user',message:'Szeretnék dézsafürdőt bérelni két napra.'}]},...over});
const KEY='e5'.repeat(32);
const env={VOICE_POSTCALL:'test-only',ELEVENLABS_WEBHOOK_SECRET:SECRET,VOICE_INTAKE:'test-only',SUPABASE_URL:'https://mojnqizbcaczstguikpv.supabase.co',
 SUPABASE_PUBLISHABLE_KEY:'sb_publishable_x',INTAKE_ACCOUNT_EMAIL:'i@x.invalid',INTAKE_ACCOUNT_PASSWORD:'p',ISOLATED_APPROVAL_ATTESTATION_KEY:KEY};

test('signature: HMAC of „t.body”, within 30 minutes, constant-time; anything else refused',()=>{
 const raw=body();
 assert.equal(postcallSignatureValid({header:sign(raw),raw,secret:SECRET,now:NOW}),true);
 assert.equal(postcallSignatureValid({header:sign(raw),raw:raw+' ',secret:SECRET,now:NOW}),false);
 assert.equal(postcallSignatureValid({header:sign(raw,Math.floor(NOW/1000)-3600),raw,secret:SECRET,now:NOW}),false);
 assert.equal(postcallSignatureValid({header:'t=1,v0=zz',raw,secret:SECRET,now:NOW}),false);
 assert.equal(postcallSignatureValid({header:sign(raw),raw,secret:'',now:NOW}),false);
});

test('the spoken sentences only (tool turns dropped), both sides',()=>{
 const h=postcallHistory(JSON.parse(body()).data);
 assert.deepEqual(h.entries.map(e=>e.role),['agent','user','user']);
});

test('handler: off by default; signed, our agent → the case of this call gets the whole transcript',async()=>{
 const calls=[];const fetchImpl=async(url,o)=>{calls.push({url:String(url),body:o?.body});return String(url).includes('/auth/')?new Response(JSON.stringify({access_token:'t'})):new Response('{"changed":true}');};
 const req=raw=>new Request('https://x/.netlify/functions/voice-postcall',{method:'POST',headers:{'elevenlabs-signature':sign(raw),'content-type':'application/json'},body:raw});
 assert.equal((await createVoicePostcallHandler({env:{...env,VOICE_POSTCALL:''},fetchImpl,now:()=>NOW})(req(body()))).status,503);
 assert.equal((await createVoicePostcallHandler({env,fetchImpl,now:()=>NOW})(new Request('https://x',{method:'POST',headers:{'elevenlabs-signature':'t=1,v0=00'},body:body()}))).status,401);
 const other=await createVoicePostcallHandler({env,fetchImpl,now:()=>NOW})(req(body({data:{agent_id:'agent_other',conversation_id:'conv_x',transcript:[]}})));
 assert.equal((await other.json()).ignored,'AGENT');assert.equal(calls.length,0);
 const r=await createVoicePostcallHandler({env,fetchImpl,now:()=>NOW})(req(body()));
 assert.deepEqual(await r.json(),{ok:true,saved:true});
 const rpc=JSON.parse(calls.find(c=>c.url.endsWith('/rpc/sc_intake_phone_transcript')).body);
 assert.equal(rpc.p_case,'tm-'+createHash('sha256').update('phone:voice_conv_postcall01').digest('hex').slice(0,24),'same case id as at the booking');
 assert.match(JSON.parse(rpc.p_text).lines.at(-1).text,/dézsafürdőt bérelni két napra/);
});
