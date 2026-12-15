// Server-only (excluded from dist by the server- prefix). Owner 2026-12-07 (PERM-20261207-EMAIL-AUTO, „Igen,
// engedélyezem a fenti szűk körben.”; ChatGPT #9 7492867385): the automatic e-mail TEST chain runner. ONLY the owner's
// address writing to the test mailbox, answered in the same Gmail thread, fictional data, Previo 73521 TEST.
// OFF unless EMAIL_AUTO=test-only (one step to stop: unset it). Uses the test mailbox's own durable OAuth grant
// (GMAIL_AUTO_CLIENT_ID / _SECRET / _REFRESH_TOKEN, server env only, never logged). Per run: the owner's threads of the
// last 7 days → guardThread → planReply → at most one reply per guest message (X-Sarberki-Auto header in the thread),
// one recipient, no Cc/Bcc. Acceptance → fresh recheck → the request in the daily view + exactly one 48-hour Previo
// TEST option (the chat's pre-fill with its collision safety) + Pushover as before. The final confirmation stays human.
// Any uncertain answer (Gmail, Previo, store) → nothing is sent; the next run checks the thread again.
import {createHash} from 'node:crypto';
import {threadMessages,guardThread,planReply,missingLetter,ownWords,heldText,AUTO_GUEST,AUTO_HEADER,OFFER_HEADER,STAGE_HEADER,EMAIL_AUTO_SWITCH} from './server-email-auto-plan.mjs';
import {buildChatOffer} from './server-chat-offer.mjs';
import {createIntakeRequest,intakeCaseId} from './server-intake.mjs';
import {prefillChatBooking,DATES_MISMATCH_TEXT} from './server-chat-prefill.mjs';
import {tubNoteLines} from './voice-tub.mjs';
import {createSupabaseTransport} from './supabase-case-repository.mjs';
import {mailBody} from './server-test-mailbox-send.mjs';
import {TEST_GMAIL_ACCOUNT,gmailReadableBody} from '../gmail-policy.mjs';
import {BUSINESS} from '../business-config.mjs';
import {askChatAssist,chatAssistConfigured} from './chat-assist.mjs';

const GMAIL='https://gmail.googleapis.com/gmail/v1/users/me',TOKEN_URL='https://oauth2.googleapis.com/token';
const TEST_PROJECT='https://mojnqizbcaczstguikpv.supabase.co',TENANT='sarberki-test';
export const MAX_SENDS_PER_RUN=5;
// The test mailbox's own OAuth client (owner 2026-12-08, project „API”): the client ID is public (not a secret), so the
// owner only enters the secret and the refresh token in Netlify.
export const GMAIL_AUTO_CLIENT_ID='1010465901774-grv6u2ftop07b7dkdeoncn51c7nv093n.apps.googleusercontent.com';
const b64=t=>Buffer.from(t,'utf8').toString('base64'),b64url=t=>Buffer.from(t,'utf8').toString('base64url');
const headerSafe=v=>typeof v==='string'&&v.length<=2000&&!/[\r\n]/.test(v);

// The test mailbox's own access token from its durable grant (no browser, nothing stored).
export async function gmailAutoToken(env,fetchImpl){
 const id=env.GMAIL_AUTO_CLIENT_ID||GMAIL_AUTO_CLIENT_ID,secret=env.GMAIL_AUTO_CLIENT_SECRET,refresh=env.GMAIL_AUTO_REFRESH_TOKEN;
 if(![id,secret,refresh].every(v=>typeof v==='string'&&/^[\x21-\x7e]{8,1024}$/.test(v)))return {stage:'setup'};
 try{
  const r=await fetchImpl(TOKEN_URL,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({client_id:id,client_secret:secret,refresh_token:refresh,grant_type:'refresh_token'}).toString()});
  if(!r.ok){let code='';try{code=String((await r.json())?.error||'').replace(/[^a-z_]/g,'').slice(0,40);}catch{}return {stage:'token-'+r.status+(code?'-'+code:'')};}
  const token=(await r.json())?.access_token;
  return typeof token==='string'&&token?{token}:{stage:'token-empty'};
 }catch{return {stage:'token-network'};}
}

// The reply in the guest's thread: one recipient (the fixed owner address), no Cc/Bcc, our markers.
export function autoReplyMime({last,text,offerTotal=null,held=false}){
 const base=String(last.subject||'').trim(),subject=/^re:/i.test(base)?base:('Re: '+base).trim();
 const refs=[...String(last.references||'').split(/\s+/).filter(Boolean),last.rfcId].filter(Boolean).join(' ');
 if(![last.id,last.rfcId,refs,subject].every(headerSafe)||!/^[A-Za-z0-9]{6,64}$/.test(String(last.id)))throw Object.assign(Error('BAD_HEADER'),{code:'BAD_HEADER'});
 return ['From: '+TEST_GMAIL_ACCOUNT,'To: '+AUTO_GUEST,'Subject: =?UTF-8?B?'+b64(subject)+'?=',
  ...(last.rfcId?['In-Reply-To: '+last.rfcId,'References: '+refs]:[]),
  AUTO_HEADER+': '+last.id,...(Number.isSafeInteger(offerTotal)?[OFFER_HEADER+': '+offerTotal]:[]),...(held?[STAGE_HEADER+': held']:[]),'Auto-Submitted: auto-replied','MIME-Version: 1.0',...mailBody(text)].join('\r\n');
}

const clean=t=>String(t||'').trim().replace(/\s+/g,' ').slice(0,1500);
function intakeSummary(msgs,account){
 const lines=msgs.map(m=>(m.from===account?'🤖 Automatikus válasz: ':'✉️ Vendég: ')+clean(ownWords(m.text)));
 let text='✅ A vendég a Gmail-szálban ELFOGADTA az ajánlatot (automatikus TEST-lánc).\n\nA szál levelei:\n'+lines.join('\n');
 if(text.length>7600)text=text.slice(0,7599)+'…';
 return text;
}

export async function runEmailAuto({env=process.env,fetchImpl=globalThis.fetch,clock=()=>new Date(),log=()=>{},
 capacityFn=null,intakeToken=null,notify=null,prefill=prefillChatBooking,quoteFn=undefined,timeoutMs=10000}={}){
 if(env.EMAIL_AUTO!==EMAIL_AUTO_SWITCH)return {status:'off'};
 if(typeof capacityFn!=='function')return {status:'setup',stage:'previo-read'};
 const login=await gmailAutoToken(env,fetchImpl);if(login.stage)return {status:'setup',stage:login.stage};
 const gmail=async(path,options={})=>{
  const r=await fetchImpl(GMAIL+path,{...options,headers:{Authorization:'Bearer '+login.token,...(options.body?{'Content-Type':'application/json'}:{})},
   cache:'no-store',redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
  if(!r.ok)throw Object.assign(Error('GMAIL_'+r.status),{code:'GMAIL_'+r.status,status:r.status});
  return r.json();
 };
 let account;try{account=String((await gmail('/profile'))?.emailAddress||'').toLowerCase();}catch(e){return {status:'failed',stage:'profile-'+(e.status||'net')};}
 if(account!==TEST_GMAIL_ACCOUNT)return {status:'failed',stage:'wrong-mailbox'};
 let list;try{list=await gmail('/threads?maxResults=20&q='+encodeURIComponent(`from:${AUTO_GUEST} to:${account} newer_than:7d`));}catch(e){return {status:'failed',stage:'list-'+(e.status||'net')};}
 const offerFn=async({facts,language})=>{
  const o=await buildChatOffer({facts,language,capacityFn,...(quoteFn?{quoteFn}:{}),contactProvided:true,cancellationDays:BUSINESS.bookingRules.cancellationDaysUnder15Guests,now:()=>clock().toISOString()});
  // The chat's last line points at the chat form; the e-mail letter adds its own acceptance instruction instead.
  return o?.status==='AVAILABLE'?{...o,text:o.text.split('\n').slice(0,-1).join('\n')}:o;
 };
 // Letters with no booking detail: the chatbot's approved-facts assistant in e-mail mode (off-topic → no reply).
 const infoFn=chatAssistConfigured(env)?async({text,language})=>askChatAssist({message:text.slice(0,1000),language},{env,fetchImpl,audience:'email'}):null;
 const result={status:'ok',threads:0,sent:0,skipped:{}};
 for(const {id} of (list?.threads||[]).slice(0,20)){
  if(result.sent>=MAX_SENDS_PER_RUN)break;
  if(!/^[A-Za-z0-9]{6,64}$/.test(String(id)))continue;
  result.threads++;
  let msgs;try{msgs=threadMessages(await gmail('/threads/'+id+'?format=full'),{bodyOf:gmailReadableBody});}catch{result.skipped.READ=(result.skipped.READ||0)+1;continue;}
  const guard=guardThread(msgs,{account});
  if(!guard.ok){result.skipped[guard.reason]=(result.skipped[guard.reason]||0)+1;continue;}
  let plan;try{plan=await planReply({msgs,account,offerFn,draftFn:async({facts,language})=>missingLetter(facts,language),infoFn,clock});}
  catch{result.skipped.PLAN=(result.skipped.PLAN||0)+1;continue;}
  if(plan.kind==='wait'){result.skipped.WAIT=(result.skipped.WAIT||0)+1;continue;}
  if(plan.kind==='skip'){result.skipped.NOT_ANSWERED=(result.skipped.NOT_ANSWERED||0)+1;continue;}
  let text=plan.text;
  if(plan.kind==='accept'){
   const r=await acceptRequest({env,fetchImpl,threadId:id,msgs,account,plan,intakeToken,notify,prefill,quoteFn,clock});
   log(`email-auto accept thread=${id} case=${r.caseId||'-'} intake=${r.intake} option=${r.option}`);
   if(r.intake==='failed'){result.skipped.INTAKE=(result.skipped.INTAKE||0)+1;continue;} // nothing recorded: the next run tries again
   text=heldText(plan.lang,{created:r.option==='created',total:plan.offer.total,tub:plan.tub||null});
  }
  if(typeof text!=='string'||!text.trim()){result.skipped.NO_TEXT=(result.skipped.NO_TEXT||0)+1;continue;}
  try{
   await gmail('/messages/send',{method:'POST',body:JSON.stringify({raw:b64url(autoReplyMime({last:guard.last,text,offerTotal:['offer','reoffer'].includes(plan.kind)?plan.offerTotal:null,held:plan.kind==='accept'})),threadId:id})});
   result.sent++;log(`email-auto sent thread=${id} kind=${plan.kind}`);
  }catch(e){
   // Refused or unknown outcome: stop this run; the next run reads the thread (our header decides).
   log(`email-auto send-failed thread=${id} kind=${plan.kind} code=${e.code||'net'}`);return {...result,status:'failed',stage:'send'};
  }
 }
 return result;
}

// Acceptance: the request in the daily view (idempotent per thread) + exactly one 48-hour option + Pushover.
async function acceptRequest({env,fetchImpl,threadId,msgs,account,plan,intakeToken,notify,prefill,quoteFn,clock}){
 // Reuse the deployed chat-intake ID contract without changing DB permissions or the existing case id.
 const caseKey='email_'+threadId;
 const hash16=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
 const externalId='chat_'+hash16('email:'+AUTO_GUEST)+'_'+hash16('email-thread:'+threadId),caseId=intakeCaseId('chat',caseKey);
 if(env.SUPABASE_URL!==TEST_PROJECT||!env.SUPABASE_PUBLISHABLE_KEY||typeof intakeToken!=='function')return {intake:'failed',option:'off'};
 const login=await intakeToken(env,fetchImpl);if(!login?.token)return {intake:'failed',option:'off'};
 const facts={...plan.facts,email:AUTO_GUEST,language:plan.lang};
 const transcript=msgs.map(m=>({role:m.from===account?'agent':'caller',text:clean(ownWords(m.text))||'(üres)'})).slice(-40);
 try{
  await createIntakeRequest({channel:'chat',source:'email-auto',externalId,caseKey,facts,summary:intakeSummary(msgs,account),
   transport:createSupabaseTransport({url:TEST_PROJECT+'/',publishableKey:env.SUPABASE_PUBLISHABLE_KEY,token:login.token,fetchImpl}),
   attestationKey:env.ISOLATED_APPROVAL_ATTESTATION_KEY,tenantId:TENANT,transcript,clock:()=>clock().toISOString()});
 }catch(error){
  // Already recorded (an earlier run wrote it but the letter did not go out): no second option, no second Pushover.
  if(error?.code==='ALREADY_RECORDED')return {caseId,intake:'already',option:'unknown'};
  return {caseId,intake:'failed',option:'off'};
 }
 let option={status:'failed'};
 try{option=await prefill({env,fetchImpl,tenantId:TENANT,caseId,facts:plan.facts,name:plan.facts?.name||'E-mailes tesztvendég',email:AUTO_GUEST,
  phone:plan.facts?.phone||'',channel:'email',now:()=>clock().getTime(),...(quoteFn?{quoteFn}:{}),
  ...(plan.tub?{mainNote:tubNoteLines(plan.tub,'e-mailes igény').join(' | ')}:{})});}catch{option={status:'failed'};}
 if(typeof notify==='function'){
  try{await notify(env,fetchImpl,'email',option.reason==='PREVIO_DATES_MISMATCH'?DATES_MISMATCH_TEXT:option.status==='created'?'A vendég elfogadta; a Previo-tesztben 48 órás opcióként rögzítve ('+option.unit+'. egység) – ellenőrizd és erősítsd meg.':'A vendég elfogadta – a Previo-opció nem jött létre, ellenőrizd a napi kezelőben.',caseId);}catch{}
 }
 return {caseId,intake:'created',option:option.status};
}
