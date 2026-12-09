// Server-only. Owner 2026-12-09 („C plusz B”): the website chat on sarberkito.hu answers, makes an offer (free cabin
// + price) and sends the booking request to the daily view. ONE place decides which site the chat functions serve:
// - TEST (SARBERKI_DEPLOYMENT unset/'test'): exactly the existing TEST values; nothing changes.
// - LIVE ('live'): only with the owner's own switch LIVE_CHAT=on (default off) and a live origin + Supabase project that
//   are not the TEST ones; tenant sarberki-live. The live Previo (753011) is only READ (calendar availability GET, own
//   read-only key PREVIO_LIVE_API_KEY); nothing is ever written to Previo from the live chat (no option pre-fill).
// Switching on needs the owner's separate go-live permission (AGENTS.md); this file only prepares it.
import {TEST_DEPLOYMENT} from './server-deployment.mjs';
import {readPrevioFreeCapacity} from './server-previo-rest-read.mjs';
import {PREVIO_LIVE_753011} from './previo-booking-intent.mjs';

export const LIVE_CHAT_SWITCH='on';
const TEST_SITE=Object.freeze({environment:'test',origin:TEST_DEPLOYMENT.origin,supabaseUrl:TEST_DEPLOYMENT.supabaseUrl,tenantId:'sarberki-test',
 notifyTitle:'Sárberki TEST'});

// null = the chat is off on this site (every chat function answers 503 before reading the request).
export function chatSite(env=process.env){
 const mode=env.SARBERKI_DEPLOYMENT;
 if(mode===undefined||mode===''||mode==='test')return TEST_SITE;
 if(mode!=='live'||env.LIVE_CHAT!==LIVE_CHAT_SWITCH)return null;
 const origin=env.SARBERKI_LIVE_ORIGIN,supabaseUrl=env.SARBERKI_LIVE_SUPABASE_URL;
 const ref=/^https:\/\/([a-z]{20})\.supabase\.co$/.exec(String(supabaseUrl||''))?.[1];
 if(!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(String(origin||''))||origin===TEST_SITE.origin||!ref||ref===TEST_DEPLOYMENT.projectRef)return null;
 return Object.freeze({environment:'live',origin,supabaseUrl,tenantId:'sarberki-live',notifyTitle:'Sárberki'});
}

// The page's request must come from this site's own chat window (same origin, JSON).
export function chatRequestAllowed(request,site){
 return Boolean(site)&&request.headers.get('origin')===site.origin&&request.headers.get('sec-fetch-site')==='same-origin'&&
  request.headers.get('content-type')?.split(';')[0]==='application/json';
}

// Live offer capacity: availability GET on 753011 with the read-only live key (never the TEST key); else null.
export function liveChatCapacity(env,fetchImpl=globalThis.fetch){
 const key=env.PREVIO_LIVE_API_KEY;
 if(typeof key!=='string'||key.length<16||key===env.PREVIO_API_KEY)return null;
 const mapping=Object.fromEntries(Object.entries(PREVIO_LIVE_753011.roomKinds).map(([k,v])=>[k,String(v)]));
 return ({cabin,arrival,departure})=>readPrevioFreeCapacity({apiKey:key,hotelId:PREVIO_LIVE_753011.hotelId,ratePlanId:String(PREVIO_LIVE_753011.ratePlanId),
  mapping,cabins:[cabin],arrival,departure,allowLive:true,fetchImpl});
}

// The language-model switch: TEST keeps its own CHAT_ASSIST_ENABLED=test-only; on the live site LIVE_CHAT=on is the
// one switch (the model key and model names stay the environment's own).
export function chatModelEnv(env,site){
 return site?.environment==='live'?{...env,CHAT_ASSIST_ENABLED:'test-only'}:env;
}
