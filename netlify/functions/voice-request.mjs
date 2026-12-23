// Owner 2026-11-26 (PERM-20261126-VOICE-OPTION): the phone assistant's booking request (ElevenLabs tool
// sarberki_request). OFF unless VOICE_INTAKE=test-only (plus the existing intake switch and the TEST project); the same
// provider key as voice-turn. The request is saved by the dedicated intake account exactly as the chat request
// (shared-core/server-intake.mjs, channel „phone”, one case per call); the 48-hour Previo TEST option uses the chat's
// pre-fill writer and locks (shared-core/server-chat-prefill.mjs, channel „phone”). Nothing is sent to the caller.
import {sendVoiceCheckMail} from '../../shared-core/server-voice-check-mail.mjs';
import {voiceAuthorized,callerUtterances,callerQuestions} from '../../shared-core/voice-turn.mjs';
import {classifyIntents,intentConfigured} from '../../shared-core/intent-classify.mjs';
import {voiceRequest,voiceAddTub,voiceBookingPreview,VOICE_INTAKE_SWITCH,PHONE_CONTACT_NAME,callerAllowed,TEST_LINE,callerFingerprint,limitedExternalId,contactPhone} from '../../shared-core/voice-request.mjs';
import {createIntakeRequest} from '../../shared-core/server-intake.mjs';
import {createSupabaseTransport} from '../../shared-core/supabase-case-repository.mjs';
import {prefillChatBooking} from '../../shared-core/server-chat-prefill.mjs';
import {previoBookingWriter} from '../../shared-core/server-previo-booking-sync.mjs';
import {buildChatOffer} from '../../shared-core/server-chat-offer.mjs';
import {chatOfferCapacity} from './chat-offer.mjs';
import {notifyOperator} from './intake.mjs';
import {intakeAccountToken} from './chat-intake.mjs';
import {returningOfferPricing} from '../../shared-core/server-returning-offer.mjs';
import {isTestGuestSender} from '../../gmail-policy.mjs';
import {BUSINESS} from '../../business-config.mjs';
import {callTranscript,saveTranscript} from '../../shared-core/voice-transcript.mjs';
import {createHash} from 'node:crypto';
import {voiceCallback} from '../../shared-core/staff-transfer.mjs';
import {voiceCancellation,cancelText,shiftText} from '../../shared-core/cancellation-request.mjs';

const TEST_PROJECT='https://mojnqizbcaczstguikpv.supabase.co',TENANT='sarberki-test';
// Owner 2026-11-27: after the booking the whole conversation (system__conversation_history) replaces the case's
// transcript – the case of this call (caseId from the conversation id, as at the booking). Never blocks the answer.
export async function saveCallTranscript({env,fetchImpl,args,reply=null}){
 try{
  const id=String(args?.conversation_id??'').trim(),lines=callTranscript(args?.conversation_history);
  if(!/^[A-Za-z0-9_-]{6,100}$/.test(id)||!lines.length||env.VOICE_INTAKE!==VOICE_INTAKE_SWITCH||env.SUPABASE_URL!==TEST_PROJECT)return false;
  if(!env.SUPABASE_PUBLISHABLE_KEY||!env.INTAKE_ACCOUNT_EMAIL||!env.INTAKE_ACCOUNT_PASSWORD)return false;
  const caseId='tm-'+createHash('sha256').update('phone:voice_'+id,'utf8').digest('hex').slice(0,24);
  // The sign-in runs while the answer is being made; the answer itself (owner's call 11-27 15:37: the last question had
  // no answer in the transcript) is added as the assistant's line.
  const loginP=intakeAccountToken(env,fetchImpl);
  const said=String((await reply)??'').replace(/\s+/g,' ').trim().slice(0,1500);
  if(said&&lines.length<300&&!(lines.at(-1).role==='agent'&&lines.at(-1).text===said))lines.push({role:'agent',text:said});
  const login=await loginP;if(!login.token)return false;
  const transport=createSupabaseTransport({url:TEST_PROJECT+'/',publishableKey:env.SUPABASE_PUBLISHABLE_KEY,token:login.token,fetchImpl});
  await saveTranscript({transport,tenantId:TENANT,caseId,lines,attestationKey:env.ISOLATED_APPROVAL_ATTESTATION_KEY});
  return true;
 }catch{return false;}
}
// Owner 2026-12-21: the caller's cancellation request → one phone case in the daily view (the line number, the call's
// transcript), with the same switches and intake account as the booking request. Returns the sentence to say.
export async function saveCancellation({env,fetchImpl,args,language='hu',kind='cancellation',contact=null,shift=null}){
 kind=kind==='modification'?'modification':'cancellation';
 const lang=['hu','de','en','si'].includes(language)?language:'hu';
 if(env.VOICE_INTAKE!==VOICE_INTAKE_SWITCH||env.INTAKE_ENABLED!=='test-only'||env.SUPABASE_URL!==TEST_PROJECT)return {ok:false,status:'OFF',reply:cancelText('phoneNoSave',lang,kind)};
 if(!/^[a-f0-9]{64}$/.test(env.INTAKE_HMAC_KEY||'')||!env.INTAKE_ACCOUNT_EMAIL||!env.INTAKE_ACCOUNT_PASSWORD||!env.SUPABASE_PUBLISHABLE_KEY)return {ok:false,status:'SETUP_REQUIRED',reply:cancelText('phoneNoSave',lang,kind)};
 try{
  const saved=await voiceCancellation({phone:contactPhone({callerId:args?.caller_id}).phone,conversationId:args?.conversation_id,language:lang,kind,contact,shift,
   createFn:async({externalId,facts,summary,shift:sh})=>{
    const login=await intakeAccountToken(env,fetchImpl);if(!login.token)return null;
    const transport=createSupabaseTransport({url:TEST_PROJECT+'/',publishableKey:env.SUPABASE_PUBLISHABLE_KEY,token:login.token,fetchImpl});
    return createIntakeRequest({channel:'phone',kind,...(sh?{shift:sh}:{}),externalId:limitedExternalId(externalId,callerFingerprint(args?.caller_id,env.INTAKE_HMAC_KEY)),caseKey:externalId,facts,summary,transport,
     attestationKey:env.ISOLATED_APPROVAL_ATTESTATION_KEY,availabilitySource:null,tenantId:TENANT,transcript:callTranscript(args?.conversation_history)});
   }});
  // Owner 2026-12-23: a change request alerts on Pushover (no guest data; the link opens the booking in the daily view).
  if(kind==='modification'&&saved?.status==='SAVED')await notifyOperator(env,fetchImpl,'phone-modification',shift?'Kért változás: '+shiftText(shift)+'.':'',saved.caseId);
  return saved;
 }catch{return {ok:false,status:'FAILED',reply:cancelText('phoneFailed',lang,kind)};}
}
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});

export function createVoiceRequestHandler({env=process.env,fetchImpl=fetch,now=()=>Date.now(),perHour=20}={}){
 let windowStart=0,count=0,previewCount=0;
 return async request=>{
  if(env.VOICE_INTAKE!==VOICE_INTAKE_SWITCH||env.VOICE_TURN!=='test-only'||env.INTAKE_ENABLED!=='test-only'||env.SUPABASE_URL!==TEST_PROJECT)return json(503,{error:'VOICE_INTAKE_DISABLED'});
  if(request.method!=='POST')return json(405,{error:'METHOD_NOT_ALLOWED'});
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return json(415,{error:'JSON_REQUIRED'});
  const raw=await request.text();if(raw.length>400000)return json(413,{error:'TOO_LARGE'});
  if(!voiceAuthorized({headers:request.headers,raw,env,now:now()}))return json(401,{error:'UNAUTHORIZED'});
  let body;try{body=JSON.parse(raw);}catch{return json(400,{error:'INVALID_INPUT'});}
  const args=body?.args&&typeof body.args==='object'?body.args:body||{};
  const utterances=callerUtterances(body);if(!utterances.length)return json(400,{error:'NO_UTTERANCE'});
  // Owner 2026-11-26: unknown caller numbers on the TEST line – nothing is saved, only the test-line sentence.
  if(!callerAllowed(env,args.caller_id)){const l=['hu','de','en','si'].includes(args.language)?args.language:'hu';return json(200,{ok:false,status:'TEST_LINE',reply:TEST_LINE[l]});}
  // Owner 2026-12-02: the same language-model reading of the sentences as in the call's turns (a question never sets the stay).
  const questions=await callerQuestions(utterances,intentConfigured(env)?({messages})=>classifyIntents({messages},{env,fetchImpl}):null);
  // Owner 2026-11-27 (PERM-20261127-VOICE-TUB-NOTE): a hot tub request after the booking → the case's Previo option note.
  if(args.action==='add_hot_tub'){
   const writer=previoBookingWriter(env,fetchImpl);
   const lang=['hu','de','en','si'].includes(args.language)?args.language:'auto';
   // Owner's call 2026-12-08: the agent sent the FIRST booking consent (tub talked about before the booking) as add_hot_tub,
   // so nothing was booked. A consented add_hot_tub whose note finds no booking falls through to the booking itself
   // (the booking path writes the tub into the new option's note); the failure Pushover is sent only when it does not.
   let pending=null;
   const r=await voiceAddTub({utterances,questions,email:args.email,conversationId:args.conversation_id,language:lang,
    noteFn:writer?({caseId,arrival,departure,lines})=>writer.appendNote({tenantId:TENANT,caseId,arrival,departure,lines}):async()=>null,
    notifyFn:async(extra,caseId)=>{pending={extra,caseId};}});
   const toBooking=r?.status==='TUB_NOT_SAVED'&&args.consent===true&&typeof args.name==='string'&&args.name.trim();
   if(!toBooking){
    const notifyPhone=(extra,caseId)=>notifyOperator(env,fetchImpl,'phone',extra,caseId);
    if(pending){try{await notifyPhone(pending.extra,pending.caseId);}catch{}}
    await saveCallTranscript({env,fetchImpl,args,reply:r?.reply});
    return json(200,r);
   }
  }

  const t=now();if(t-windowStart>3600000){windowStart=t;count=0;previewCount=0;}
  // Owner 2026-12-07: a call-back request outside the staff hours (tool sarberki_callback) – only with STAFF_TRANSFER on.
  if(args.action==='callback'){
   const lang=['hu','de','en','si'].includes(args.language)?args.language:'hu';
   if(env.STAFF_TRANSFER!=='test-only')return json(503,{error:'STAFF_TRANSFER_DISABLED'});
   if(++count>perHour)return json(200,{ok:false,status:'TRY_LATER'});
   if(!/^[a-f0-9]{64}$/.test(env.INTAKE_HMAC_KEY||'')||!env.INTAKE_ACCOUNT_EMAIL||!env.INTAKE_ACCOUNT_PASSWORD||!env.SUPABASE_PUBLISHABLE_KEY)return json(503,{error:'SETUP_REQUIRED'});
   const r=await voiceCallback({phone:contactPhone({phone:args.phone,callerId:args.caller_id}).phone,conversationId:args.conversation_id,language:lang,
    createFn:async({externalId,facts,summary})=>{
     const login=await intakeAccountToken(env,fetchImpl);if(!login.token)return null;
     const transport=createSupabaseTransport({url:TEST_PROJECT+'/',publishableKey:env.SUPABASE_PUBLISHABLE_KEY,token:login.token,fetchImpl});
     return createIntakeRequest({channel:'phone',externalId:limitedExternalId(externalId,callerFingerprint(args.caller_id,env.INTAKE_HMAC_KEY)),caseKey:externalId,facts,summary,transport,attestationKey:env.ISOLATED_APPROVAL_ATTESTATION_KEY,availabilitySource:null,tenantId:TENANT,transcript:callTranscript(args.conversation_history)});
    }});
   return json(200,r);
  }
  if(args.preview===true?++previewCount>perHour*3:++count>perHour)return json(200,{ok:false,status:'TRY_LATER',reply:'Elnézést, a foglalási igényt most nem sikerült rögzítenem. Kérem, írja meg az igényét e-mailben, vagy hívjon minket később.'});
  const lang=['hu','de','en','si'].includes(args.language)?args.language:'auto';
  const capacityFn=chatOfferCapacity(env,fetchImpl);
  const offerFn=async({facts,language,guest})=>{
   if(!capacityFn)return null;
   let pricing;
   const price=returningOfferPricing({env,fetchImpl,guest:guest?.email&&isTestGuestSender(guest.email)?guest:null});
   const offer=await buildChatOffer({facts,language,capacityFn,cancellationDays:BUSINESS.bookingRules.cancellationDaysUnder15Guests,
    personalizedQuoteFn:async q=>{pricing=await price(q);return pricing.quote;}});
   return {...offer,pricing};
  };
  const contact={email:args.email,name:args.name,phone:args.phone,callerId:args.caller_id,language:lang==='auto'?'hu':lang};
  if(args.preview===true)return json(200,await voiceBookingPreview({utterances,questions,...contact,
   offerFn:env.RETURNING_GUEST_CHECK==='test-only'?offerFn:null}));
  if(!/^[a-f0-9]{64}$/.test(env.INTAKE_HMAC_KEY||'')||!env.INTAKE_ACCOUNT_EMAIL||!env.INTAKE_ACCOUNT_PASSWORD||!env.SUPABASE_PUBLISHABLE_KEY)return json(503,{error:'SETUP_REQUIRED'});
  const createFn=async({externalId,facts,summary})=>{
   const login=await intakeAccountToken(env,fetchImpl);if(!login.token)return null;
   const transport=createSupabaseTransport({url:TEST_PROJECT+'/',publishableKey:env.SUPABASE_PUBLISHABLE_KEY,token:login.token,fetchImpl});
   return createIntakeRequest({channel:'phone',externalId:limitedExternalId(externalId,callerFingerprint(args.caller_id,env.INTAKE_HMAC_KEY)),caseKey:externalId,facts,summary,transport,attestationKey:env.ISOLATED_APPROVAL_ATTESTATION_KEY,availabilitySource:null,tenantId:TENANT,transcript:callTranscript(args.conversation_history)});
  };
  const prefillFn=({caseId,facts,email,phone,name,mainNote,pricing})=>prefillChatBooking({env,fetchImpl,tenantId:TENANT,caseId,facts,name:name||PHONE_CONTACT_NAME,email,phone,channel:'phone',mainNote,pricing});
  const notifyFn=(extra,caseId)=>notifyOperator(env,fetchImpl,'phone',extra,caseId);
  // PERM-20261215-VOICE-CHECK-MAIL: the caller's check letter (own switch VOICE_CHECK_MAIL=test-only; log: case + result only).
  const checkMailFn=async a=>{const r=await sendVoiceCheckMail({env,fetchImpl,...a});console.log(`voice-check-mail case=${a.caseId} result=${r}`);return r;};
  try{
   const r=await voiceRequest({utterances,questions,email:args.email,name:args.name,phone:args.phone,consent:args.consent===true,conversationId:args.conversation_id,callerId:args.caller_id,language:lang,acceptedTotal:args.accepted_total,offerFn,createFn,checkMailFn,prefillFn,notifyFn});
   return json(200,r);
  }catch{return json(200,{ok:false,status:'FAILED',reply:'Elnézést, a foglalási igényt most nem sikerült rögzítenem. Kérem, írja meg az igényét e-mailben, vagy hívjon minket később.'});}
 };
}
export default createVoiceRequestHandler();
