// Owner 2026-11-25 (#9 7170471506): phone channel test endpoint – a Retell agent's custom function calls this with the
// call; the reply comes from our shared engine (shared-core/voice-turn.mjs). OFF unless VOICE_TURN=test-only. Server
// authenticated (VOICE_TURN_KEY header; plus the Retell signature when RETELL_API_KEY is set). TEST only: the offer
// reads the Previo TEST property (same switches as chat-offer); nothing is written, requested, sent or booked; the
// caller's words go only to the model provider for a free question (same as the chatbot); nothing is logged or stored.
import {voiceTurn,voiceAuthorized,callerUtterances} from '../../shared-core/voice-turn.mjs';
import {chatOfferCapacity} from './chat-offer.mjs';
import {buildChatOffer} from '../../shared-core/server-chat-offer.mjs';
import {askChatAssist,chatAssistConfigured} from '../../shared-core/chat-assist.mjs';
import {classifyIntents,intentConfigured} from '../../shared-core/intent-classify.mjs';
import {BUSINESS} from '../../business-config.mjs';
import {callerAllowed,TEST_LINE} from '../../shared-core/voice-request.mjs';
import {saveCallTranscript,saveCancellation} from './voice-request.mjs';

const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});

export function createVoiceTurnHandler({env=process.env,fetchImpl=fetch,now=()=>Date.now(),perMinute=60}={}){
 let windowStart=0,count=0;
 return async request=>{
  if(env.VOICE_TURN!=='test-only')return json(503,{error:'VOICE_DISABLED'});
  if(request.method!=='POST')return json(405,{error:'METHOD_NOT_ALLOWED'});
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return json(415,{error:'JSON_REQUIRED'});
  const raw=await request.text();if(raw.length>400000)return json(413,{error:'TOO_LARGE'});
  if(!voiceAuthorized({headers:request.headers,raw,env,now:now()}))return json(401,{error:'UNAUTHORIZED'});
  let body;try{body=JSON.parse(raw);}catch{return json(400,{error:'INVALID_INPUT'});}
  const utterances=callerUtterances(body);if(!utterances.length)return json(400,{error:'NO_UTTERANCE'});
  const t=now();if(t-windowStart>60000){windowStart=t;count=0;}
  if(++count>perMinute)return json(429,{error:'TRY_LATER'});
  const lang=['hu','de','en','si'].includes(body?.args?.language??body?.language)?(body.args?.language??body.language):'auto';
  // Owner 2026-11-26: on the TEST line an unknown caller number only hears the test-line sentence (no engine, no data).
  if(!callerAllowed(env,body?.args?.caller_id??body?.caller_id))return json(200,{reply:TEST_LINE[lang]||TEST_LINE.hu,language:lang==='auto'?'hu':lang,source:'test_line',facts:null,offer:null});
  const capacityFn=chatOfferCapacity(env,fetchImpl);
  const offerFn=capacityFn?({facts,language})=>buildChatOffer({facts,language,capacityFn,cancellationDays:BUSINESS.bookingRules.cancellationDaysUnder15Guests}):null;
  const assistFn=chatAssistConfigured(env)?({message,language})=>askChatAssist({message,language},{env,fetchImpl}):null;
  // Owner 2026-12-02: the language model first reads what each sentence is (it only routes, never sets a fact).
  const classifyFn=intentConfigured(env)?({messages})=>classifyIntents({messages},{env,fetchImpl}):null;
  const booked=body?.args?.booked===true||body?.booked===true;
  // Owner 2026-11-27: after the booking each turn also refreshes the case's full transcript, with this answer in it
  // (the sign-in runs in parallel with the engine).
  let done;const answer=new Promise(res=>{done=res;});
  const saving=booked?saveCallTranscript({env,fetchImpl,args:body?.args||body,reply:answer}):null;
  try{const r=await voiceTurn({utterances,language:lang,offerFn,assistFn,classifyFn,intake:env.VOICE_INTAKE==='test-only',booked,staffTransfer:env.STAFF_TRANSFER==='test-only'});
   // Owner 2026-12-21: a cancellation request is saved for the staff (daily view) and the caller hears it was noted.
   if(r?.source==='cancellation_request'||r?.source==='modification_request'){const kind=r.source.split('_')[0];const c=await saveCancellation({env,fetchImpl,args:body?.args||body,language:r.language,kind,contact:r.contact||null,shift:r.shift||null});r.reply=c.reply;r[kind]=c.status;}
   done(r?.reply);if(saving)await saving;return json(200,r);}
  catch{done(null);if(saving)await saving;return json(200,{reply:null,reason:'ENGINE_FAILED'});}
 };
}
export default createVoiceTurnHandler();
