// Chat two-step booking, step 1 (owner 2026-11-19): the guest's „Foglalási igény elküldése” → free cabin + price.
// Public same-origin page, so: on only while the chat request (INTAKE_CHAT_ENABLED=test-only) AND the existing
// read-only Previo TEST switch (PREVIO_READ_API_ENABLED=sandbox-73521-only) are on; the live property is never read
// here. Same-origin JSON only, exact keys, small body, a per-instance rate limit; nothing is stored, booked or sent.
// Any failure → {offer:null}: the page sends the request to the team as before.
import {buildChatOffer} from '../../shared-core/server-chat-offer.mjs';
import {readPrevioFreeCapacity} from '../../shared-core/server-previo-rest-read.mjs';
import {returningOfferPricing} from '../../shared-core/server-returning-offer.mjs';
import {isTestGuestSender} from '../../gmail-policy.mjs';
import {BUSINESS} from '../../business-config.mjs';
import {chatSite,chatRequestAllowed,liveChatCapacity} from '../../shared-core/server-chat-site.mjs';
import {liveGuestHistoryChecker} from '../../shared-core/server-previo-guest-history.mjs';
import {completeReturningContact} from '../../shared-core/server-returning-offer.mjs';
import {CHECK_MAIL_SWITCH,checkMailEnabled} from '../../shared-core/server-voice-check-mail.mjs';

const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});

// TEST 73521 only (the same env as the daily view's read); no live branch on this public path.
export function chatOfferCapacity(env,fetchImpl){
 if(env.PREVIO_READ_API_ENABLED!=='sandbox-73521-only'||String(env.PREVIO_HOTEL_ID)!=='73521')return null;
 let mapping;try{mapping=JSON.parse(env.PREVIO_ROOM_KIND_MAP||'');}catch{return null;}
 return ({cabin,arrival,departure})=>readPrevioFreeCapacity({apiKey:env.PREVIO_API_KEY,hotelId:env.PREVIO_HOTEL_ID,ratePlanId:env.PREVIO_RATE_PLAN_ID,
  mapping,cabins:[cabin],arrival,departure,fetchImpl});
}

export function createChatOfferHandler({env=process.env,fetchImpl=fetch,now=()=>Date.now(),perMinute=10}={}){
 let windowStart=0,count=0;
 return async request=>{
  // Owner 2026-12-09: on the live site (LIVE_CHAT=on) the free places are READ from the live Previo 753011.
  const site=chatSite(env),live=site?.environment==='live';
  // Owner 2026-12-09 („addig tudunk tesztelni külön?”): the TEST site can rehearse the live flow – free places READ from
  // the live Previo (CHAT_LIVE_AVAILABILITY=read-only, default off); the option still goes to TEST 73521 as before.
  const rehearse=!live&&env.CHAT_LIVE_AVAILABILITY==='read-only';
  const capacityFn=!site?null:live?liveChatCapacity(env,fetchImpl):env.INTAKE_CHAT_ENABLED!=='test-only'?null:rehearse?liveChatCapacity(env,fetchImpl):chatOfferCapacity(env,fetchImpl);
  if(!capacityFn)return json(503,{error:'OFFER_DISABLED'});
  if(request.method!=='POST')return json(405,{error:'METHOD_NOT_ALLOWED'});
  if(!chatRequestAllowed(request,site))return json(403,{error:'FORBIDDEN'});
  const raw=await request.text();if(raw.length>2000)return json(413,{error:'TOO_LARGE'});
  let input;try{input=JSON.parse(raw);}catch{return json(400,{error:'INVALID_INPUT'});}
  if(!input||typeof input!=='object'||Array.isArray(input)||!['facts,language','contact,facts,language'].includes(Object.keys(input).sort().join(','))||!['hu','de','en','si'].includes(input.language))return json(400,{error:'INVALID_INPUT'});
  const t=now();if(t-windowStart>60000){windowStart=t;count=0;}
  if(++count>perMinute)return json(429,{error:'TRY_LATER'});
  // Live (PERM-20261209-LIVE-GUEST-HISTORY-READ): a full contact is checked against the LIVE past stays, read only.
  const liveHistory=live?liveGuestHistoryChecker(env,fetchImpl):null;
  const price=live?returningOfferPricing({env,fetchImpl,history:liveHistory,guest:liveHistory&&completeReturningContact(input.contact)?input.contact:null})
   :returningOfferPricing({env,fetchImpl,guest:typeof input.contact?.email==='string'&&isTestGuestSender(input.contact.email)?input.contact:null});
  const quoteFn=async q=>(await price(q)).quote;
  try{return json(200,{offer:await buildChatOffer({facts:input.facts,language:input.language,capacityFn,personalizedQuoteFn:input.contact?quoteFn:undefined,contactProvided:Boolean(input.contact),checkMail:!live&&env.VOICE_CHECK_MAIL===CHECK_MAIL_SWITCH&&checkMailEnabled(BUSINESS,'chat'),cancellationDays:BUSINESS.bookingRules.cancellationDaysUnder15Guests})});}
  catch{return json(200,{offer:null});}
 };
}
export default createChatOfferHandler();
