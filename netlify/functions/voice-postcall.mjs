// Owner 2026-11-28 („a teljes átirat akkor is mentődjön, ha az asszisztens nem válaszolt … készítsd elő”): the
// ElevenLabs post-call webhook sends the WHOLE conversation when a call ends; the transcript of that call's case
// (the same case id as at the booking) is replaced with it – so the last sentences reach the daily view even when the
// assistant never answered them. OFF unless VOICE_POSTCALL=test-only. Only an HMAC-signed request (ElevenLabs-Signature
// „t=<unix>,v0=<hex HMAC-SHA256(secret, t.body)>”, ELEVENLABS_WEBHOOK_SECRET, within 30 minutes) for OUR agent is used.
// Nothing else is changed: no booking, no Previo write, no message. Calls without a saved booking: nothing to update.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {saveCallTranscript} from './voice-request.mjs';

export const POSTCALL_SWITCH='test-only';
export const TEST_AGENT_ID='agent_4101m8aea94kfw6srp83xe9mn2d6';
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});

export function postcallSignatureValid({header,raw,secret,now=Date.now(),toleranceS=1800}){
 if(typeof secret!=='string'||secret.length<16||typeof header!=='string')return false;
 const parts=Object.fromEntries(header.split(',').map(p=>p.trim().split('=')).filter(x=>x.length===2));
 const t=Number(parts.t);if(!Number.isFinite(t)||Math.abs(now/1000-t)>toleranceS||!/^[a-f0-9]{64}$/.test(parts.v0||''))return false;
 const want=createHmac('sha256',secret).update(`${parts.t}.${raw}`).digest('hex');
 return timingSafeEqual(Buffer.from(want,'hex'),Buffer.from(parts.v0,'hex'));
}
// The webhook's transcript → the history shape the agent tools send (role + message).
export function postcallHistory(data){
 const entries=(Array.isArray(data?.transcript)?data.transcript:[]).filter(e=>e&&typeof e.message==='string'&&['agent','user'].includes(e.role)).map(e=>({role:e.role,message:e.message}));
 return {'x-elevenlabs-history':true,entries};
}

export function createVoicePostcallHandler({env=process.env,fetchImpl=fetch,now=()=>Date.now()}={}){
 return async request=>{
  if(env.VOICE_POSTCALL!==POSTCALL_SWITCH)return json(503,{error:'POSTCALL_DISABLED'});
  if(request.method!=='POST')return json(405,{error:'METHOD_NOT_ALLOWED'});
  const raw=await request.text();if(raw.length>2000000)return json(413,{error:'TOO_LARGE'});
  if(!postcallSignatureValid({header:request.headers.get('elevenlabs-signature'),raw,secret:env.ELEVENLABS_WEBHOOK_SECRET,now:now()}))return json(401,{error:'UNAUTHORIZED'});
  let body;try{body=JSON.parse(raw);}catch{return json(400,{error:'INVALID_INPUT'});}
  if(body?.type!=='post_call_transcription')return json(200,{ok:true,ignored:'TYPE'});
  const data=body.data||{};
  if(data.agent_id!==TEST_AGENT_ID)return json(200,{ok:true,ignored:'AGENT'});
  const saved=await saveCallTranscript({env,fetchImpl,args:{conversation_id:data.conversation_id,conversation_history:postcallHistory(data)}});
  return json(200,{ok:true,saved});
 };
}
export default createVoicePostcallHandler();
