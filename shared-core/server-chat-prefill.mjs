// Server-only. Owner 2026-11-19 (PERM-20261119-CHAT-PREFILL, TEST 73521 only): when the guest presses „Foglalás
// véglegesítése” in the chat, the system fills in the Previo TEST booking as an OPTION right away (dates, a free unit,
// guests by category, contact, accommodation price, source „weboldal”, the case's booking number) so the staff only
// check it. Own switch CHAT_PREVIO_PREFILL=test-only (default off) on top of the existing V2 writer locks; the option
// expires in 48 hours unless the staff approve it in the daily view (that step sets the deposit deadline). Idempotent:
// one case = one booking number. Any failure leaves the case as it is (the one-click step still works).
import {previoBookingWriter} from './server-previo-booking-sync.mjs';
import {previoTotalHuf} from './server-test-mailbox-confirm.mjs';
import {previoUnitChecker,previoCollisionChecker} from './server-previo-unit-check.mjs';
import {offerCheck} from './server-chat-offer.mjs';
import {unitsForCabin} from './server-test-mailbox-confirm.mjs';
import {fetchPublicPriceReference} from '../price-source/public-price-fallback.mjs';
import {isTestGuestSender} from '../gmail-policy.mjs';
import {previoGuestHistoryChecker} from './server-previo-guest-history.mjs';
import {applyReturningDiscount,returningSentence,priceBreakdownNote} from './returning-guest.mjs';

export const PREFILL_SWITCH='test-only';
export const PREFILL_OPTION_HOURS=48;

// Owner 2026-11-26 (PERM-20261126-VOICE-OPTION): the phone assistant uses the same pre-fill with channel 'phone' – own
// switch VOICE_INTAKE=test-only, Previo source „telefon” and its own staff note.
export async function prefillChatBooking({env,fetchImpl=globalThis.fetch,tenantId,caseId,facts,name,email,phone,channel='chat',mainNote=null,
 mirrorContact=false,quoteFn=fetchPublicPriceReference,writer=undefined,unitCheckFn=undefined,historyFn=undefined,collideFn=undefined,collisionPauseMs=1500,pricing=null,now=()=>Date.now()}={}){
 if(!['chat','phone','email'].includes(channel))return {status:'off'};
 // Owner 2026-12-07 (PERM-20261207-EMAIL-AUTO): the automatic e-mail TEST chain – own switch EMAIL_AUTO=test-only.
 const switchFor={chat:'CHAT_PREVIO_PREFILL',phone:'VOICE_INTAKE',email:'EMAIL_AUTO'}[channel]; // each channel only its own switch
 if(env?.[switchFor]!==PREFILL_SWITCH)return {status:'off'};
 const w=writer===undefined?previoBookingWriter(env,fetchImpl):writer,check=unitCheckFn===undefined?previoUnitChecker(env,fetchImpl):unitCheckFn;
 if(!w||typeof check!=='function')return {status:'off'};
 const contactName=String(name||'').trim();if(!contactName)return {status:'skipped',reason:'NAME_REQUIRED'};
 const input=offerCheck(facts)?.input;if(!input)return {status:'skipped',reason:'FACTS'};
 // #9 7005064928: the staff approve in Previo, so Previo gets the right price: a certain returning guest (name + e-mail
 // + phone, RETURNING_GUEST_CHECK on) pays 20% less; a partial match is left to the staff (note).
 const history=channel!=='chat'?null:historyFn===undefined?previoGuestHistoryChecker(env,fetchImpl):historyFn;
 let returning=pricing?.decision??null;
 if(!pricing&&typeof history==='function'){try{returning=await history({guest:{name:contactName,email,phone},referenceDay:input.arrival});}catch{returning={status:'unknown'};}} // owner 2026-11-21: from the arrival
 let quote;try{quote=pricing?pricing.quote:applyReturningDiscount(await quoteFn(input),returning);}catch{return {status:'failed',reason:'PRICE'};}
 if(quote?.status!=='public_reference'||!Number.isSafeInteger(quote.accommodation)||quote.accommodation<=0||quote.cabin!==input.cabin)return {status:'failed',reason:'PRICE'};
 const mail=String(email||'').trim().toLowerCase(),tel=String(phone||'').trim();
 // Contact data to Previo: TEST test-pair senders only (AGENTS: no real guest data on TEST).
 // Owner 2026-12-09 (PERM-20261209-LIVE-CHAT-TEST-OPTION): a booking from the LIVE website chat is mirrored into TEST
 // with the guest's full contact (mirrorContact, set only by the live chat-intake path with its own switch).
 const okPhone=/^\+?[0-9][0-9 ()\/-]{5,22}$/.test(tel)?tel:null,okMail=/^[^\s@<>"(),;:]{1,64}@[^\s@<>"(),;:]{1,190}\.[A-Za-z]{2,}$/.test(mail)?mail:null;
 const contact=isTestGuestSender(mail)?{email:mail,phone:okPhone}:mirrorContact===true&&(okMail||okPhone)?{email:okMail,phone:okPhone}:null;
 const values={arrival:input.arrival,departure:input.departure,adults:String(input.adults),children:String(input.children.length),child_ages:input.children.join(',')};
 const baseNote=channel==='email'?EMAIL_NOTE+weeklyNote(quote)+priceBreakdownNote(quote):(channel==='phone'?PHONE_NOTE.replace('Telefonról érkezett.','Telefonról érkezett.'+returningSentence(returning,quote))+weeklyNote(quote):prefillNote(returning,quote))+priceBreakdownNote(quote);
 // Owner 2026-12-09: a live-chat mirror booking is copied BY HAND into the live Previo until the live write permission;
 // the note says so first (Previo cuts long notes and drops commas and dashes).
 const note=mirrorContact===true?mirrorNote(baseNote):baseNote;
 // P0 collision safety (owner 2026-12-01): each unit is checked fresh just before the write. If Previo still refuses the
 // unit (another request or an outside booking took it in between: 1001 → UNIT_TAKEN), the next free unit of the SAME
 // type is tried; nothing else is retried, and success is reported only after Previo's own answer.
 // Owner 2026-12-06 (PERM-20261206-COLLISION-SELF-CANCEL): Previo accepted two concurrent options on one unit, so every
 // new option is checked after the write; the later one (higher resId) moves to the next free unit of the same type,
 // or is cancelled (read back) when none is free. Real checker only with the real writer (tests inject their own).
 const collide=collideFn===undefined?(writer===undefined?previoCollisionChecker(env,fetchImpl):null):collideFn;
 const cabinUnits=unitsForCabin(input.cabin);
 let found=false,lastError=null;
 for(const unit of cabinUnits){
  let r=null;try{r=await check({unit,arrival:input.arrival,departure:input.departure});}catch{}
  if(r?.status!=='free')continue;
  found=true;
  try{
   const o=await w.createOption({tenantId,caseId,values,cabin:input.cabin,unit,contactName,contact,totalHuf:previoTotalHuf(quote), // owner 2026-11-27: Previo's price is gross (stay + tourist tax),
    optionExpiresUtc:new Date(now()+PREFILL_OPTION_HOURS*3600000).toISOString(),channel,note,...(mainNote?{mainNote}:{})});
   if(o.created!==true||typeof collide!=='function')return {status:'created',unit,resId:o.resId,created:o.created,returning:returning?.status??null};
   return await settleCollision({w,collide,check,tenantId,caseId,values,cabin:input.cabin,unit,rest:cabinUnits.slice(cabinUnits.indexOf(unit)+1),
    resId:o.resId,totalHuf:previoTotalHuf(quote),optionExpiresUtc:new Date(now()+PREFILL_OPTION_HOURS*3600000).toISOString(),pauseMs:collisionPauseMs,returning:returning?.status??null});
  }catch(error){
   lastError=typeof error?.code==='string'?error.code:'WRITE';
   if(lastError!=='UNIT_TAKEN')return {status:'failed',reason:lastError};
  }
 }
 if(!found)return {status:'skipped',reason:'NO_FREE_UNIT'};
 return {status:'failed',reason:lastError||'UNIT_TAKEN'};
}

const pause=ms=>ms>0?new Promise(r=>setTimeout(r,ms)):Promise.resolve();
// After our write: clear → keep; unknown (asked twice) → keep and say so (the staff check it); lost → move to the next
// free unit of the same type (modify + read back, checked again), none left → cancel our own option (read back).
export async function settleCollision({w,collide,check,tenantId,caseId,values,cabin,unit,rest,resId,totalHuf,optionExpiresUtc,pauseMs=1500,returning=null}){
 let at=unit;const left=[...rest];
 for(let round=0;round<=rest.length;round++){
  let v='unknown';
  for(let i=0;i<2&&v==='unknown';i++){await pause(pauseMs);try{v=await collide({unit:at,arrival:values.arrival,departure:values.departure,resId});}catch{v='unknown';}}
  if(v!=='lost')return {status:'created',unit:at,resId,created:true,returning,...(v==='clear'?{}:{collision:'unknown'})};
  let moved=false;
  while(left.length&&!moved){
   const u=left.shift();let r=null;try{r=await check({unit:u,arrival:values.arrival,departure:values.departure});}catch{}
   if(r?.status!=='free')continue;
   try{await w.modifyBooking({tenantId,caseId,resId,oldValues:values,values,cabin,unit:u,totalHuf,optionExpiresUtc});at=u;moved=true;}catch{}
  }
  if(!moved){
   try{await w.cancelOwnOption({tenantId,caseId,resId,arrival:values.arrival,departure:values.departure});}
   catch{return {status:'failed',reason:'COLLISION_CANCEL_FAILED',resId};}
   return {status:'failed',reason:'UNIT_TAKEN',collisionCancelled:true,resId};
  }
 }
 return {status:'created',unit:at,resId,created:true,returning,collision:'unknown'};
}

// Phone note: no comma/colon/dash (Previo drops them). „Telefonról érkezett” also marks it for the 48-hour expiry cancel (owner 2026-12-02).
// Owner 2026-12-15: the option exists but Previo shows other stay dates than the accepted ones – the staff must fix it.
export const DATES_MISMATCH_TEXT='FIGYELEM: a Previo-opció létrejött, de a visszaolvasott dátuma eltér az elfogadottól – ellenőrizd és javítsd kézzel a Previóban.';
export const EMAIL_NOTE='E-mailből érkezett. Automatikus TEST lánc. A vendég a levélben elfogadta az ajánlatot. Ellenőrizd és ha rendben van állítsd megerősítettre.';
export const PHONE_NOTE='Telefonról érkezett. A hívó elfogadta az ajánlatot. Nevet és email címet adott. A többi adatot kérd el emailben és töltsd ki. Ellenőrizd és ha rendben van állítsd megerősítettre.';
// Staff note in Previo (no guest contact data): where the booking came from and what was checked.
// 7=6 (owner 2026-11-27): the free nights are written for the staff too (short sentence, Previo drops punctuation).
// Previo drops „=” too (7=6 became „76”, TEST 11-28): plain words.
const weeklyNote=quote=>quote?.weeklyFree?.amount>0?` Hetedik éjszaka ingyen kedvezmény ${quote.weeklyFree.freeNights} éjszaka (${quote.weeklyFree.amount} Ft) beszámítva.`:'';
// Owner 2026-11-28 (wording): short and plain – the guest is due 20% as a returning guest, and it is already taken off the
// price. Previo drops „%” „:” „,” – words and brackets only.
export {returningSentence} from './returning-guest.mjs';

export const MIRROR_FIRST='Éles honlapi chatből érkezett. Másold át kézzel az éles Previóba ugyanezzel a foglalási számmal.';
export function mirrorNote(note){
 return String(note).replace('Chatből érkezett.',MIRROR_FIRST).replace(' Ellenőrizd és ha rendben van állítsd megerősítettre.',' A házat az éles naptár szerint válaszd.');
}
export function prefillNote(returning,quote){return prefillNoteBase(returning,quote)+weeklyNote(quote);}
function prefillNoteBase(returning,quote){
 // Previo keeps letters, digits, dots and brackets but drops commas, colons and dashes (live TEST 2026-11-21): short
 // sentences only.
 const base='Chatből érkezett. A vendég véglegesítette. A rendszer töltötte ki. Ellenőrizd és ha rendben van állítsd megerősítettre.';
 // Owner 2026-11-28: the note ALWAYS says plainly that the guest is due 20% because they are a returning guest – right
 // after the first sentence, so Previo's length cut never removes it.
 if(returning?.status==='eligible')return base.replace('Chatből érkezett.','Chatből érkezett.'+returningSentence(returning,quote));
 if(returning?.status==='possible')return base+` Lehetséges törzsvendég (részleges egyezés. Utolsó tartózkodás ${returning.lastStay}). A kedvezményről te döntesz.`;
 return base;
}
