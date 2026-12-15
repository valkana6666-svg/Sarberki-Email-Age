// Server-only. Owner 2026-12-15 („csináld meg mind a hármat”): when a check letter (phone or chat, after our 48-hour
// option) cannot be delivered – usually a misheard address – the owner gets ONE Pushover so a colleague can call the
// guest back. Reads the test mailbox (gmail.readonly) for delivery-failure notices of the last run window and finds our
// own marker (X-Sarberki-Reply: voice-check:<case> / chat-check:<case>) in the returned original. Switches: the check
// letter's own VOICE_CHECK_MAIL=test-only and the existing INTAKE_NOTIFY=pushover. No address, name or text is logged
// or sent: only the channel and the case link.
import {gmailAutoToken} from './server-email-auto.mjs';
import {notifyPushover} from './operator-notify.mjs';
import {CHECK_MAIL_SWITCH} from './server-voice-check-mail.mjs';

const GMAIL='https://gmail.googleapis.com/gmail/v1/users/me';
export const BOUNCE_WINDOW_MS=10*60*1000;
const MARKER=/X-Sarberki-Reply:\s*(voice|chat)-check:(tm-[a-f0-9]{12,32})/i;
export const bounceText=channel=>`FIGYELEM: a ${channel==='chat'?'chates':'telefonos'} foglalás ellenőrző levele nem kézbesíthető (valószínűleg rossz e-mail-cím). A 48 órás opció a Previo-tesztben van – hívd vissza a vendéget, és javítsd a címet.`;
// Pure: the marker in a raw (RFC 822) delivery-failure message → {channel, caseId} | null.
export function bouncedCheckMail(raw){const m=MARKER.exec(String(raw||''));return m?{channel:m[1].toLowerCase(),caseId:m[2]}:null;}

export async function runCheckMailBounce({env=process.env,fetchImpl=globalThis.fetch,now=()=>Date.now(),tokenFn=gmailAutoToken,notify=notifyPushover}={}){
 if(env.VOICE_CHECK_MAIL!==CHECK_MAIL_SWITCH||env.INTAKE_NOTIFY!=='pushover')return {status:'off'};
 const login=await tokenFn(env,fetchImpl);if(!login?.token)return {status:'auth_failed'};
 const H={Authorization:'Bearer '+login.token};
 // The run window: the last full 10 minutes (the function runs every 10 minutes) – each notice is looked at once.
 const end=Math.floor(now()/BOUNCE_WINDOW_MS)*BOUNCE_WINDOW_MS,start=end-BOUNCE_WINDOW_MS;
 let list;
 try{const r=await fetchImpl(GMAIL+'/messages?maxResults=20&q='+encodeURIComponent('from:mailer-daemon newer_than:1d'),{headers:H,redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok)return {status:'read_failed'};list=(await r.json())?.messages||[];}catch{return {status:'read_failed'};}
 let checked=0,found=0,sent=0;
 for(const m of list.slice(0,20)){
  if(!/^[A-Za-z0-9]{6,40}$/.test(String(m?.id||'')))continue;
  let msg;try{const r=await fetchImpl(GMAIL+'/messages/'+m.id+'?format=raw',{headers:H,redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)continue;msg=await r.json();}catch{continue;}
  const at=Number(msg?.internalDate);if(!(at>=start&&at<end))continue;checked++;
  let raw='';try{raw=Buffer.from(String(msg.raw||''),'base64url').toString('utf8');}catch{continue;}
  // Gmail files the failure notice in the thread of our own sent letter: its marker header is read from there when the
  // returned copy in the notice does not carry it.
  let b=bouncedCheckMail(raw);
  if(!b&&/^[A-Za-z0-9]{6,40}$/.test(String(msg.threadId||''))){
   try{const r=await fetchImpl(GMAIL+'/threads/'+msg.threadId+'?format=metadata&metadataHeaders=X-Sarberki-Reply',{headers:H,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(r.ok){const t=await r.json();for(const x of t?.messages||[])for(const h of x?.payload?.headers||[])if(/^x-sarberki-reply$/i.test(h?.name||'')&&!b)b=bouncedCheckMail('X-Sarberki-Reply: '+h.value);}}catch{}
  }
  if(!b)continue;found++;
  if(await notify(env,fetchImpl,bounceText(b.channel),{caseId:b.caseId}))sent++;
 }
 return {status:'ran',checked,found,sent};
}
