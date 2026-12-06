// Server-only (excluded from dist by the server- prefix). Sends the INTERNALLY APPROVED reply of one
// test-mailbox case as a Gmail reply in the original thread. Owner permission 2026-11-03 (AGENTS.md
// "TESZT-LEVÉLKÜLDÉSI ENGEDÉLY"): only sarberkiprojecttest@gmail.com -> sarberkito@gmail.com,
// fictional content only. The text comes from the stored case (never from the browser) and must be the
// exact draft the independent approver approved. The operator's transient Gmail token is used once and
// never stored or returned. Duplicate protection: the reply carries X-Sarberki-Reply: <case>:<hash>, and
// the thread is checked for it before sending. With a `ledger` (DB, deployment/test-mailbox/send-ledger.sql)
// the send is also claimed atomically first: one approved draft -> at most one Gmail send; a refused send
// (4xx) is released for a new attempt, an unknown outcome (timeout/5xx) is never retried automatically.
import {createHash} from 'node:crypto';
const CONFIRMED_WORDING=/Foglalását megerősítettük|Buchung mit den folgenden Angaben bestätigt|We have confirmed your booking|rezervacijo smo potrdili/;
import {TEST_GMAIL_ACCOUNT} from '../gmail-policy.mjs';
import {letterHtml} from './letter-html.mjs';

export const ALLOWED_TEST_REPLY_RECIPIENTS=Object.freeze(['sarberkito@gmail.com','valkana6666@gmail.com']); // owner 2026-11-13
// Owner 2026-12-06 (Claude session: „Engedélyezem bármely mailcímre történő értesítés kiküldését”): a chat/phone case's
// letter (offer, confirmation, deposit reminder) may go to ANY valid address the guest gave – still one recipient, no
// Cc/Bcc, from the test mailbox, only after the independent approval and a human click, once per approved draft.
// Revoke: set ANY_GUEST_RECIPIENT to false. Gmail-thread replies keep the fixed list above.
export const ANY_GUEST_RECIPIENT=true;
const SINGLE_ADDRESS=/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,24}$/;
export function guestRecipientAllowed(address){
 const a=String(address||'');
 if(!SINGLE_ADDRESS.test(a)||a.length>254)return false;
 return ANY_GUEST_RECIPIENT||ALLOWED_TEST_REPLY_RECIPIENTS.includes(a);
}
const GMAIL='https://gmail.googleapis.com/gmail/v1/users/me';
const fail=code=>{const error=Error(code);error.code=code;throw error;};
const sha=text=>createHash('sha256').update(String(text),'utf8').digest('hex');
const b64=text=>Buffer.from(text,'utf8').toString('base64');
const b64url=text=>Buffer.from(text,'utf8').toString('base64url');
// Gmail answered 4xx: the request was refused, nothing was sent (a ledger claim may be released).
const refused=code=>{const error=Error(code);error.code=code;error.notSent=true;throw error;};
const headerSafe=value=>typeof value==='string'&&value.length>0&&value.length<=2000&&!/[\r\n]/.test(value);

// Pure checks on the stored case: approved, approved hash == latest draft, fixed test pair, valid thread.
// Chat/phone requests (owner 2026-11-14) have no Gmail thread: the approved text goes out as a NEW e-mail to the
// address the guest gave in the request - in TEST only to the fixed test pair - and only with the DB send ledger.
export function approvedTestMailboxReply(record){
 const data=record?.data,latest=data?.drafts?.at?.(-1),src=data?.sourceReceipt;
 if(data?.state?.approval!=='approved_internal'||data?.internalApproval?.scope!=='test-mailbox-v1')fail('NOT_APPROVED');
 if(typeof latest?.text!=='string'||!latest.text.trim()||data.internalApproval.draftHash!==sha(latest.text))fail('NOT_APPROVED');
 if(['chat','phone'].includes(src?.provider)){
  const recipient=String(data?.state?.values?.email||'').toLowerCase();
  if(!recipient)fail('NO_EMAIL');
  if(!guestRecipientAllowed(recipient))fail('RECIPIENT_NOT_ALLOWED');
  const lang=data?.state?.values?.language;
  // Owner 2026-11-15: a booked case's letter is a confirmation, so its subject says so (an offer keeps "request").
  const booked=['finalized','deposit_received'].includes(data?.booking?.status);
  // Owner 2026-11-23: the deposit reminder says what it is.
  const subject=latest?.depositReminder===true?(latest.reminderKind==='final'
    ?({de:'Sárberki Horgásztó – Anzahlungsfrist heute',en:'Sárberki Horgásztó – deposit due today',si:'Sárberki Horgásztó – rok za predplačilo danes'}[lang]||'Sárberki Horgásztó – ma lejár a foglaló határideje')
    :({de:'Sárberki Horgásztó – Erinnerung: Anzahlung',en:'Sárberki Horgásztó – reminder: deposit',si:'Sárberki Horgásztó – opomnik: predplačilo'}[lang]||'Sárberki Horgásztó – emlékeztető: foglaló'))
   // Owner 2026-11-27: the preliminary letter (Previo still an option: „a foglaló beérkezése után válik véglegessé”) and
   // the final one (confirmed in Previo: „Foglalását megerősítettük”) say which they are.
   :booked&&latest?.confirmation===true&&CONFIRMED_WORDING.test(latest.text)?({de:'Sárberki Horgásztó – Buchung bestätigt',en:'Sárberki Horgásztó – booking confirmed',si:'Sárberki Horgásztó – rezervacija potrjena'}[lang]||'Sárberki Horgásztó – foglalása véglegesítve')
   :booked&&latest?.confirmation===true?({de:'Sárberki Horgásztó – Buchung erfasst (vorläufige Bestätigung)',en:'Sárberki Horgásztó – booking recorded (preliminary confirmation)',si:'Sárberki Horgásztó – rezervacija zabeležena (predhodna potrditev)'}[lang]||'Sárberki Horgásztó – foglalását rögzítettük (előzetes visszaigazolás)')
   :booked?({de:'Sárberki Horgásztó – Buchungsbestätigung',en:'Sárberki Horgásztó – booking confirmation',si:'Sárberki Horgásztó – potrditev rezervacije'}[lang]||'Sárberki Horgásztó – foglalása visszaigazolva')
   :({de:'Sárberki Horgásztó – Ihre Anfrage',en:'Sárberki Horgásztó – your request',si:'Sárberki Horgásztó – vaše povpraševanje'}[lang]||'Sárberki Horgásztó – foglalási igénye');
  return {mode:'new',recipient,text:latest.text,threadId:null,inReplyTo:null,subject,marker:record.caseId+':'+sha(latest.text),draftHash:sha(latest.text)};
 }
 const recipient=String(src?.from_email||'').toLowerCase();
 if(!ALLOWED_TEST_REPLY_RECIPIENTS.includes(recipient)||src?.to!==TEST_GMAIL_ACCOUNT)fail('RECIPIENT_NOT_ALLOWED');
 if(!/^[A-Za-z0-9_-]{1,256}$/.test(String(src.thread_id||''))||!headerSafe(src.rfc_message_id)||!headerSafe(src.subject||'x'))fail('SOURCE_UNVERIFIED');
 const marker=record.caseId+':'+sha(latest.text);
 // Reply to the guest's latest message (a follow-up sets latestReceipt), same thread.
 const inReplyTo=headerSafe(data.latestReceipt?.rfc_message_id)?data.latestReceipt.rfc_message_id:src.rfc_message_id;
 return {recipient,text:latest.text,threadId:src.thread_id,inReplyTo,subject:String(src.subject||''),marker,draftHash:sha(latest.text)};
}

// Owner 2026-11-23: plain text (the reference, unchanged) + the same text as simple HTML (multipart/alternative), so the
// letter reads well on a phone. The boundary is derived from the text hash (deterministic, never inside base64).
const part=(type,body)=>['Content-Type: '+type+'; charset=UTF-8','Content-Transfer-Encoding: base64','',b64(body).replace(/.{76}/g,'$&\r\n')];
export function letterBody(text){
 const plain=text.replace(/\r?\n/g,'\r\n'),boundary='sarberki-'+sha(text).slice(0,24);
 return ['Content-Type: multipart/alternative; boundary="'+boundary+'"','','--'+boundary,...part('text/plain',plain),'--'+boundary,
  ...part('text/html',letterHtml(text)),'--'+boundary+'--',''];
}
// Owner 2026-12-04: the díjbekérő issued in Previo goes with the letter as Previo's own PDF (multipart/mixed).
export function mailBody(text,attachment=null){
 if(!attachment)return letterBody(text);
 const boundary='sarberki-mix-'+sha(text).slice(0,20),name=attachment.filename;
 if(!/^[A-Za-z0-9._-]{1,80}\.pdf$/.test(name)||!Buffer.isBuffer(attachment.bytes))fail('PROFORMA_PDF_INVALID');
 return ['Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,...letterBody(text),'--'+boundary,
  'Content-Type: application/pdf; name="'+name+'"','Content-Disposition: attachment; filename="'+name+'"','Content-Transfer-Encoding: base64','',
  attachment.bytes.toString('base64').replace(/.{76}/g,'$&\r\n'),'--'+boundary+'--',''];
}
export function newMessageMime({recipient,text,subject,marker,attachment=null}){
 return ['From: '+TEST_GMAIL_ACCOUNT,'To: '+recipient,'Subject: =?UTF-8?B?'+b64(subject)+'?=','X-Sarberki-Reply: '+marker,'MIME-Version: 1.0',
  ...mailBody(text,attachment)].join('\r\n');
}
export function replyMime({recipient,text,subject,inReplyTo,marker,attachment=null}){
 // A mail without subject is stored as '(nincs tárgy)'; the reply then carries a bare 'Re:' (same thread).
 const base=subject.trim()==='(nincs tárgy)'?'':subject.trim();
 const reSubject=/^re:/i.test(base)?base:('Re: '+base).trim();
 return ['From: '+TEST_GMAIL_ACCOUNT,'To: '+recipient,'Subject: =?UTF-8?B?'+b64(reSubject)+'?=','In-Reply-To: '+inReplyTo,'References: '+inReplyTo,
  'X-Sarberki-Reply: '+marker,'MIME-Version: 1.0',...mailBody(text,attachment)].join('\r\n');
}

export async function sendApprovedTestMailboxReply({record,token,fetchImpl=globalThis.fetch,timeoutMs=10000,ledger=null,attachment=null}={}){
 if(typeof token!=='string'||!/^[A-Za-z0-9._~+/-]{20,4096}={0,2}$/.test(token))fail('GMAIL_AUTH_REQUIRED');
 const reply={...approvedTestMailboxReply(record),attachment};
 const call=async(path,options={})=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
   const response=await fetchImpl(GMAIL+path,{...options,headers:{Authorization:'Bearer '+token,...(options.body?{'Content-Type':'application/json'}:{})},cache:'no-store',redirect:'error',signal:controller.signal});
   if(response.status===401||response.status===403)refused('GMAIL_AUTH_REQUIRED');
   if(response.status===429)refused('GMAIL_RATE_LIMITED');
   if(response.status>=400&&response.status<500)refused('SEND_FAILED');
   if(!response.ok)fail('SEND_FAILED');
   return await response.json();
  }catch(error){if(error?.code)throw error;fail('SEND_FAILED');}finally{clearTimeout(timer);}
 };
 const profile=await call('/profile');
 if(String(profile?.emailAddress||'').toLowerCase()!==TEST_GMAIL_ACCOUNT)fail('WRONG_GMAIL_ACCOUNT');
 // A new e-mail has no thread: its duplicate guard is the same X-Sarberki-Reply marker searched among the sent
 // messages to that address (plus the DB ledger when it is on). A failed search sends nothing.
 if(reply.mode==='new'){
  const list=await call('/messages?q='+encodeURIComponent('in:sent to:'+reply.recipient+' newer_than:90d')+'&maxResults=50');
  for(const m of list?.messages||[]){
   if(!/^[A-Za-z0-9_-]{1,256}$/.test(String(m?.id||'')))continue;
   const msg=await call('/messages/'+m.id+'?format=metadata&metadataHeaders=X-Sarberki-Reply');
   if((msg?.payload?.headers||[]).some(h=>String(h?.name).toLowerCase()==='x-sarberki-reply'&&h.value===reply.marker))return {status:'already_sent'};
  }
 }
 if(reply.mode!=='new'){
  const thread=await call('/threads/'+encodeURIComponent(reply.threadId)+'?format=metadata&metadataHeaders=X-Sarberki-Reply');
  const already=(thread?.messages||[]).some(m=>(m?.payload?.headers||[]).some(h=>String(h?.name).toLowerCase()==='x-sarberki-reply'&&h.value===reply.marker));
  if(already)return {status:'already_sent'};
 }
 let claimId=null;
 if(ledger){
  const claim=await ledger.claim({draftHash:reply.draftHash}).catch(error=>fail(error?.code==='FORBIDDEN'?'FORBIDDEN':'STORAGE_FAILURE'));
  if(!claim)fail('CASE_CONFLICT');
  if(claim.status==='sent')return {status:'already_sent'};
  if(claim.status!=='claimed'||typeof claim.claimId!=='string')fail('SEND_OUTCOME_UNKNOWN');
  claimId=claim.claimId;
 }
 let sent;
 try{
  sent=await call('/messages/send',{method:'POST',body:JSON.stringify(reply.mode==='new'?{raw:b64url(newMessageMime(reply))}:{raw:b64url(replyMime(reply)),threadId:reply.threadId})});
  if(typeof sent?.id!=='string')fail('SEND_FAILED');
 }catch(error){
  // Best effort: a failed finish leaves the row in 'sending', which also blocks any automatic resend.
  if(claimId)await ledger.finish({claimId,status:error?.notSent?'failed':'outcome_unknown'}).catch(()=>{});
  throw error;
 }
 if(claimId)await ledger.finish({claimId,status:'sent',gmailMessageId:sent.id}).catch(()=>{});
 return {status:'sent'};
}
