// V3-3 (owner-approved V3 plan 2026-11-12): the chatbot sends a booking REQUEST to the operator. Public, same-origin
// page, so: OFF by default (INTAKE_ENABLED=test-only AND INTAKE_CHAT_ENABLED=test-only), consent + a phone number
// required, at most 3 requests per visitor and 30 in total per hour (enforced by sc_intake_create), the IP never
// stored (only a keyed one-way fingerprint in the id), only a read-only TEST history check for personalized pricing. Owner 2026-11-19: the price shown
// in the chat (server-chat-offer.mjs) may come with the request as acceptedTotal; it is re-computed here, not trusted.
// The case is created by the dedicated intake account, exactly as the phone path (shared-core/server-intake.mjs).
import {randomBytes,createHmac} from 'node:crypto';
import {createIntakeRequest} from '../../shared-core/server-intake.mjs';
import {createSupabaseTransport} from '../../shared-core/supabase-case-repository.mjs';
import {notifyOperator} from '../../shared-core/server-intake-notify.mjs';
import {requestedShift,shiftText} from '../../shared-core/cancellation-request.mjs';
import {offerInput} from '../../shared-core/server-chat-offer.mjs';
import {prefillChatBooking,DATES_MISMATCH_TEXT} from '../../shared-core/server-chat-prefill.mjs';
import {sendVoiceCheckMail} from '../../shared-core/server-voice-check-mail.mjs';
import {completeReturningContact,returningOfferPricing} from '../../shared-core/server-returning-offer.mjs';
import {isTestGuestSender} from '../../gmail-policy.mjs';
import {chatSite,chatRequestAllowed} from '../../shared-core/server-chat-site.mjs';
import {liveGuestHistoryChecker} from '../../shared-core/server-previo-guest-history.mjs';

const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
// Chat log sent by the page: [{role:'guest'|'bot',text}] (≤80 lines). Kept in the case summary (≤8000 chars together).
export function validConversation(c){
 return Array.isArray(c)&&c.length>0&&c.length<=80&&c.every(x=>x&&typeof x==='object'&&['guest','bot'].includes(x.role)&&typeof x.text==='string'&&x.text.trim()&&x.text.length<=6000);
}
// The page's log → the stored transcript shape (agent = chatbot, caller = guest), within the transcript limits.
export function chatTranscript(c){
 if(!validConversation(c))return null;
 const lines=[];let total=0;
 for(const x of c.slice().reverse()){const t=x.text.trim().replace(/\s+/g,' ').slice(0,1500);if(total+t.length>60000)break;lines.unshift({role:x.role==='bot'?'agent':'caller',text:t});total+=t.length;}
 return lines.length?lines:null;
}
export function chatSummary({head='',transcript=[],conversation,limit=7600}={}){
 const one=t=>String(t).trim().replace(/\s+/g,' ');
 if(!Array.isArray(conversation)||!conversation.length)
  return head+'A vendég üzenetei a chatben (kezelői összefoglaló):\n'+transcript.map(t=>'– '+one(t)).join('\n');
 const title='Teljes chat-beszélgetés (kezelői napló):\n';
 for(const botMax of [1200,600,300,150]){
  const lines=conversation.map(x=>x.role==='guest'?'💬 Vendég: '+one(x.text):'🤖 Chatbot: '+(one(x.text).length>botMax?one(x.text).slice(0,botMax-1)+'…':one(x.text)));
  const text=head+title+lines.join('\n');
  if(text.length<=limit)return text;
  if(botMax===150){ // still too long: keep the newest lines
   const keep=[];let size=head.length+title.length+40;
   for(const l of lines.slice().reverse()){if(size+l.length+1>limit)break;keep.unshift(l);size+=l.length+1;}
   return head+title+'(a beszélgetés eleje rövidítve)\n'+keep.join('\n');
  }
 }
}
const KEYS='consent,facts,language,phone,transcript',KEYS_EMAIL='consent,email,facts,language,phone,transcript';
// Owner 2026-11-19 (two-step chat): acceptedTotal = the price the guest accepted with „Foglalás véglegesítése”.
const KEY_SETS=[KEYS,KEYS_EMAIL,'acceptedTotal,'+KEYS,'acceptedTotal,consent,email,facts,language,phone,transcript'];
const hufText=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const EMAIL_RE=/^[^\s@<>"(),;:]{1,64}@[^\s@<>"(),;:]{1,190}\.[A-Za-z]{2,}$/;

// The dedicated intake account's session (the same login for the chat and the phone request); stage = which step
// failed (TEST diagnostics, owner switch-on 2026-11-14) – no detail, no secret.
export async function intakeAccountToken(env,fetchImpl,project=chatSite({}).supabaseUrl){
 try{
  const r=await fetchImpl(project+'/auth/v1/token?grant_type=password',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
   headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:env.INTAKE_ACCOUNT_EMAIL,password:env.INTAKE_ACCOUNT_PASSWORD})});
  if(!r.ok){let code='';try{code=String((await r.json())?.error_code||'').replace(/[^a-z_]/g,'').slice(0,40);}catch{}
   return {stage:'auth-'+r.status+(code?'-'+code:'')};}
  const token=(await r.json())?.access_token;
  return typeof token==='string'&&token?{token}:{stage:'auth-token'};
 }catch{return {stage:'auth-network'};}
}

export function createChatIntakeHandler({env=process.env,fetchImpl=fetch,random=()=>randomBytes(8).toString('hex')}={}){
 return async request=>{
  // Owner 2026-12-09: TEST as before; the live site only with LIVE_CHAT=on and its own Supabase project (chatSite).
  const site=chatSite(env),live=site?.environment==='live';
  if(!site||!live&&(env.INTAKE_ENABLED!=='test-only'||env.INTAKE_CHAT_ENABLED!=='test-only')||env.SUPABASE_URL!==site.supabaseUrl)return json(503,{error:'INTAKE_DISABLED'});
  if(request.method!=='POST')return json(405,{error:'METHOD_NOT_ALLOWED'});
  if(!chatRequestAllowed(request,site))return json(403,{error:'FORBIDDEN'});
  const raw=await request.text();if(raw.length>64000)return json(413,{error:'TOO_LARGE'});
  let input;try{input=JSON.parse(raw);}catch{return json(400,{error:'INVALID_INPUT'});}
  if(!input||typeof input!=='object'||Array.isArray(input)||!KEY_SETS.includes(Object.keys(input).filter(k=>k!=='requestId'&&k!=='conversation'&&k!=='kind').sort().join(',')))return json(400,{error:'INVALID_INPUT'});
  if(input.consent!==true)return json(400,{error:'CONSENT_REQUIRED'});
  // Owner 2026-12-21: a cancellation request (contact only; no stay facts, no price, no Previo, no Pushover).
  const cancel=input.kind!==undefined;
  if(cancel&&(!['cancellation','modification'].includes(input.kind)||input.acceptedTotal!==undefined))return json(400,{error:'INVALID_INPUT'});
  // Owner 2026-11-14: phone and/or e-mail - at least one valid contact (the e-mail receives the confirmation + voucher).
  const phoneOk=typeof input.phone==='string'&&/^\+?[0-9][0-9 ()\/-]{5,22}$/.test(input.phone.trim()),email=typeof input.email==='string'?input.email.trim().replace(/[.,;]+$/u,''):''; // iOS trailing '.' (owner test 2026-11-15)
  if(email&&!EMAIL_RE.test(email))return json(400,{error:'EMAIL_INVALID'});
  if(!phoneOk&&!email)return json(400,{error:'PHONE_REQUIRED'});
  if(typeof input.phone!=='string'||input.phone.trim()&&!phoneOk)return json(400,{error:'PHONE_REQUIRED'});
  // Owner 2026-12-23: a cancellation/change request carries the booking's name and e-mail (the staff find the booking).
  if(cancel&&(!email||typeof input.facts?.name!=='string'||!input.facts.name.trim()))return json(400,{error:'BOOKING_CONTACT_REQUIRED'});
  if(!Array.isArray(input.transcript)||!input.transcript.length||input.transcript.length>12||input.transcript.some(t=>typeof t!=='string'||!t.trim()||t.length>1000))return json(400,{error:'INVALID_INPUT'});
  if(typeof input.facts!=='object'||input.facts===null||Array.isArray(input.facts))return json(400,{error:'INVALID_INPUT'});
  if(!/^[a-f0-9]{64}$/.test(env.INTAKE_HMAC_KEY||'')||!/^[^@\s]+@[^@\s]+$/.test(env.INTAKE_ACCOUNT_EMAIL||'')||!env.INTAKE_ACCOUNT_PASSWORD||!env.SUPABASE_PUBLISHABLE_KEY)return json(503,{error:'SETUP_REQUIRED'});
  // Visitor fingerprint: keyed hash of the client IP (Netlify header); the IP itself is not kept anywhere.
  const ip=request.headers.get('x-nf-client-connection-ip')||'unknown';
  const visitor=createHmac('sha256',Buffer.from(env.INTAKE_HMAC_KEY,'hex')).update('chat-visitor:'+ip).digest('hex').slice(0,16);
  if(input.requestId!==undefined&&(typeof input.requestId!=='string'||!/^[-a-f0-9]{36}$/.test(input.requestId)))return json(400,{error:'INVALID_INPUT'});
  const nonce=input.requestId===undefined?random():createHmac('sha256',Buffer.from(env.INTAKE_HMAC_KEY,'hex')).update('chat-request:'+input.requestId).digest('hex').slice(0,16);
  const externalId=`chat_${visitor}_${nonce}`;
  if(input.acceptedTotal!==undefined&&!(Number.isSafeInteger(input.acceptedTotal)&&input.acceptedTotal>0&&input.acceptedTotal<100000000))return json(400,{error:'INVALID_INPUT'});
  // The accepted price is re-computed here (never trusted from the page); the operator's one click reads Previo again.
  let accepted='',pricing=null;
  if(input.acceptedTotal!==undefined){
   const guest={name:input.facts.name,email,phone:phoneOk?input.phone.trim():''};
   // Live (PERM-20261209-LIVE-GUEST-HISTORY-READ): the LIVE past stays, read only, with their own switch.
   const liveHistory=live?liveGuestHistoryChecker(env,fetchImpl):null;
   const checkGuest=live?Boolean(liveHistory)&&completeReturningContact(guest):env.RETURNING_GUEST_CHECK==='test-only'&&completeReturningContact(guest)&&isTestGuestSender(email);
   let now=null;
   try{
    const q=offerInput(input.facts);
    if(q){pricing=await returningOfferPricing({env,fetchImpl,guest:checkGuest?guest:null,...(live?{history:liveHistory}:{})})(q);now=pricing.quote?.total;}
   }catch{}
   if(checkGuest&&now!==input.acceptedTotal)return json(409,{error:'PRICE_CHANGED'});
   accepted='✅ A vendég a chatben VÉGLEGESÍTETTE a foglalási igényét a felajánlott áron: '+hufText(input.acceptedTotal)+' Ft'+
    (now===input.acceptedTotal?' (árlista szerint egyezik).':Number.isSafeInteger(now)?' – FIGYELEM: az árlista most '+hufText(now)+' Ft, ellenőrizd.':' – az ár újraszámítása nem sikerült, ellenőrizd.')+'\n\n';
  }
  const review=pricing?.decision?.status==='possible'||pricing?.decision?.status==='unknown'?'A törzsvendég-kedvezményhez kezelői ellenőrzés szükséges.\n\n':'';
  if(input.conversation!==undefined&&!validConversation(input.conversation))return json(400,{error:'INVALID_INPUT'});
  // Owner 2026-12-02 (quality and safety): the staff see the WHOLE chat – the guest's and the chatbot's lines – per case.
  // The engine reads the guest's own lines (as before); the full log is kept beside it (callTranscript, shown as chat).
  // Owner 2026-12-23: the requested change in plain words for the staff (from the guest's own lines; to be checked).
  const shift=input.kind==='modification'?requestedShift(input.transcript.join(' \n')):null;
  const shiftHead=shift?'🗓️ Kért változás: '+shiftText(shift)+' (a vendég szavai alapján – ellenőrizd).\n\n':'';
  const summary=chatSummary({head:shiftHead+accepted+review,transcript:input.transcript});
  const chatLog=chatTranscript(input.conversation);
  const login=await intakeAccountToken(env,fetchImpl,site.supabaseUrl);if(login.stage)return json(503,{error:'TRY_LATER',stage:login.stage});
  const token=login.token;
  try{
   const transport=createSupabaseTransport({url:site.supabaseUrl+'/',publishableKey:env.SUPABASE_PUBLISHABLE_KEY,token,fetchImpl});
   const created=await createIntakeRequest({channel:'chat',externalId,...(cancel?{kind:input.kind,...(shift?{shift}:{})}:{}),facts:{...(cancel?(typeof input.facts.name==='string'?{name:input.facts.name}:{}):input.facts),...(phoneOk?{phone:input.phone.trim()}:{}),...(email?{email}:{}),language:input.language},summary,
    transport,attestationKey:env.ISOLATED_APPROVAL_ATTESTATION_KEY,availabilitySource:null,tenantId:site.tenantId,...(chatLog?{transcript:chatLog}:{})});
   // Owner 2026-11-19 (PERM-20261119-CHAT-PREFILL): a confirmed chat booking is pre-filled in Previo TEST as an option.
   let prefill={status:'off'};
   // Live site (PERM-20261209-LIVE-CHAT-TEST-OPTION): availability is READ from the live Previo, the 48-hour option is
   // written to the TEST property 73521 only, with its own switch LIVE_CHAT_TEST_OPTION=73521 (the writer itself only
   // ever writes 73521). The live property is never written from here.
   if((!live||env.LIVE_CHAT_TEST_OPTION==='73521')&&input.acceptedTotal!==undefined&&created?.caseId){
    try{prefill=await prefillChatBooking({env,fetchImpl,tenantId:site.tenantId,mirrorContact:live,caseId:created.caseId,facts:input.facts,name:input.facts?.name,email,phone:phoneOk?input.phone.trim():'',pricing});}catch{prefill={status:'failed'};}
   }
   // Owner 2026-12-15: when OUR AI wrote the 48-hour option (dates read back), the guest gets the check letter at once
   // (TEST site only, the given e-mail, one recipient, once per case: a repeated press never reaches this line).
   let checkMail='off';
   if(!live&&prefill.status==='created'&&email){
    try{const o=offerInput(input.facts),q=o?.arrival?o:null;
     checkMail=q?await sendVoiceCheckMail({env,fetchImpl,channel:'chat',to:email,caseId:created.caseId,language:input.language,name:input.facts?.name,
      facts:{arrival:q.arrival,departure:q.departure,cabin:q.cabin,adults:q.adults,childAges:q.children},total:input.acceptedTotal,hotTub:input.facts?.hotTub===true}):'refused';}catch{checkMail='failed';}
    console.log(`chat-check-mail case=${created.caseId} result=${checkMail}`);
   }
   // Pushover for a booking request (owner 2026-11-15) and a change request (owner 2026-12-23); a cancellation does not alert.
   if(input.kind==='modification')await notifyOperator(env,fetchImpl,'chat-modification',shift?'Kért változás: '+shiftText(shift)+'.':'',created?.caseId,site);
   if(!cancel)await notifyOperator(env,fetchImpl,'chat',input.acceptedTotal===undefined?'':prefill.reason==='PREVIO_DATES_MISMATCH'?DATES_MISMATCH_TEXT:prefill.status==='created'?(live?'A vendég véglegesítette; 48 órás opció a TEST Previóban – másold át kézzel az éles Previóba.':'A vendég véglegesítette; a Previo-tesztben opcióként előre kitöltve ('+prefill.unit+'. egység) – ellenőrizd és hagyd jóvá.'):'A vendég véglegesítette – jóváhagyás a napi kezelőben.',created?.caseId,site);
   return json(200,{status:'sent',...(checkMail==='sent'?{checkMail:'sent'}:{})});
  }catch(error){
   // Owner 2026-12-02: a repeated press of the button (same requestId) – the request is already in; say so, nothing new.
   if(error?.code==='ALREADY_RECORDED')return json(200,{status:'sent',duplicate:true});
   // A limit hit and a storage failure look the same to the visitor: "try later" (no detail leaks).
   return json(error?.code==='INVALID_INPUT'?400:503,{error:error?.code==='INVALID_INPUT'?'INVALID_INPUT':'TRY_LATER',stage:'store-'+(['FORBIDDEN','STORAGE_FAILURE','SETUP_REQUIRED','INVALID_EVIDENCE'].includes(error?.code)?error.code:'other')});
  }
 };
}
export default createChatIntakeHandler();
