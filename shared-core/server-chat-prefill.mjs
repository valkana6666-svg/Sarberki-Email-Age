// Server-only. Owner 2026-11-19 (PERM-20261119-CHAT-PREFILL, TEST 73521 only): when the guest presses „Foglalás
// véglegesítése” in the chat, the system fills in the Previo TEST booking as an OPTION right away (dates, a free unit,
// guests by category, contact, accommodation price, source „weboldal”, the case's booking number) so the staff only
// check it. Own switch CHAT_PREVIO_PREFILL=test-only (default off) on top of the existing V2 writer locks; the option
// expires in 48 hours unless the staff approve it in the daily view (that step sets the deposit deadline). Idempotent:
// one case = one booking number. Any failure leaves the case as it is (the one-click step still works).
import {previoBookingWriter} from './server-previo-booking-sync.mjs';
import {previoTotalHuf} from './server-test-mailbox-confirm.mjs';
import {previoUnitChecker} from './server-previo-unit-check.mjs';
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
 quoteFn=fetchPublicPriceReference,writer=undefined,unitCheckFn=undefined,historyFn=undefined,pricing=null,now=()=>Date.now()}={}){
 if(!['chat','phone'].includes(channel))return {status:'off'};
 if((channel==='phone'?env?.VOICE_INTAKE:env?.CHAT_PREVIO_PREFILL)!==PREFILL_SWITCH)return {status:'off'};
 const w=writer===undefined?previoBookingWriter(env,fetchImpl):writer,check=unitCheckFn===undefined?previoUnitChecker(env,fetchImpl):unitCheckFn;
 if(!w||typeof check!=='function')return {status:'off'};
 const contactName=String(name||'').trim();if(!contactName)return {status:'skipped',reason:'NAME_REQUIRED'};
 const input=offerCheck(facts)?.input;if(!input)return {status:'skipped',reason:'FACTS'};
 // #9 7005064928: the staff approve in Previo, so Previo gets the right price: a certain returning guest (name + e-mail
 // + phone, RETURNING_GUEST_CHECK on) pays 20% less; a partial match is left to the staff (note).
 const history=channel==='phone'?null:historyFn===undefined?previoGuestHistoryChecker(env,fetchImpl):historyFn;
 let returning=pricing?.decision??null;
 if(!pricing&&typeof history==='function'){try{returning=await history({guest:{name:contactName,email,phone},referenceDay:input.arrival});}catch{returning={status:'unknown'};}} // owner 2026-11-21: from the arrival
 let quote;try{quote=pricing?pricing.quote:applyReturningDiscount(await quoteFn(input),returning);}catch{return {status:'failed',reason:'PRICE'};}
 if(quote?.status!=='public_reference'||!Number.isSafeInteger(quote.accommodation)||quote.accommodation<=0||quote.cabin!==input.cabin)return {status:'failed',reason:'PRICE'};
 const mail=String(email||'').trim().toLowerCase(),tel=String(phone||'').trim();
 // Contact data to Previo: TEST test-pair senders only (AGENTS: no real guest data on TEST).
 const contact=isTestGuestSender(mail)?{email:mail,phone:/^\+?[0-9][0-9 ()\/-]{5,22}$/.test(tel)?tel:null}:null;
 const values={arrival:input.arrival,departure:input.departure,adults:String(input.adults),children:String(input.children.length),child_ages:input.children.join(',')};
 const note=(channel==='phone'?PHONE_NOTE.replace('Telefonról érkezett.','Telefonról érkezett.'+returningSentence(returning,quote))+weeklyNote(quote):prefillNote(returning,quote))+priceBreakdownNote(quote);
 // P0 collision safety (owner 2026-12-01): each unit is checked fresh just before the write. If Previo still refuses the
 // unit (another request or an outside booking took it in between: 1001 → UNIT_TAKEN), the next free unit of the SAME
 // type is tried; nothing else is retried, and success is reported only after Previo's own answer.
 let found=false,lastError=null;
 for(const unit of unitsForCabin(input.cabin)){
  let r=null;try{r=await check({unit,arrival:input.arrival,departure:input.departure});}catch{}
  if(r?.status!=='free')continue;
  found=true;
  try{
   const o=await w.createOption({tenantId,caseId,values,cabin:input.cabin,unit,contactName,contact,totalHuf:previoTotalHuf(quote), // owner 2026-11-27: Previo's price is gross (stay + tourist tax),
    optionExpiresUtc:new Date(now()+PREFILL_OPTION_HOURS*3600000).toISOString(),channel,note,...(mainNote?{mainNote}:{})});
   return {status:'created',unit,resId:o.resId,created:o.created,returning:returning?.status??null};
  }catch(error){
   lastError=typeof error?.code==='string'?error.code:'WRITE';
   if(lastError!=='UNIT_TAKEN')return {status:'failed',reason:lastError};
  }
 }
 if(!found)return {status:'skipped',reason:'NO_FREE_UNIT'};
 return {status:'failed',reason:lastError||'UNIT_TAKEN'};
}

// Phone note: no comma/colon/dash (Previo drops them). „Telefonról érkezett” also marks it for the 48-hour expiry cancel (owner 2026-12-02).
export const PHONE_NOTE='Telefonról érkezett. A hívó elfogadta az ajánlatot. Nevet és email címet adott. A többi adatot kérd el emailben és töltsd ki. Ellenőrizd és ha rendben van állítsd megerősítettre.';
// Staff note in Previo (no guest contact data): where the booking came from and what was checked.
// 7=6 (owner 2026-11-27): the free nights are written for the staff too (short sentence, Previo drops punctuation).
// Previo drops „=” too (7=6 became „76”, TEST 11-28): plain words.
const weeklyNote=quote=>quote?.weeklyFree?.amount>0?` Hetedik éjszaka ingyen kedvezmény ${quote.weeklyFree.freeNights} éjszaka (${quote.weeklyFree.amount} Ft) beszámítva.`:'';
// Owner 2026-11-28 (wording): short and plain – the guest is due 20% as a returning guest, and it is already taken off the
// price. Previo drops „%” „:” „,” – words and brackets only.
export {returningSentence} from './returning-guest.mjs';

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
