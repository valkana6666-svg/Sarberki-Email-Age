// Server-only (excluded from dist by the server- prefix). V1 booking completion (owner/ChatGPT task 2026-11-06):
// the operator records the booking in Previo BY HAND and attests it here (Previo reference). The SERVER recomputes
// the price-list price for the stored case, builds the confirmation draft with deposit and deadline
// (booking-confirmation-draft.mjs) and attests it for sc_tm_confirm_booking. The browser sends no text.
// "Deposit received" is a separate operator step (sc_tm_deposit_received). Nothing is sent, paid or booked here.
import {createHash,createHmac} from 'node:crypto';
import {fetchPublicPriceReference} from '../price-source/public-price-fallback.mjs';
import {quoteInputFromCase} from './server-test-mailbox-price.mjs';
import {CABIN_NAMES} from './price-insert-sentence.mjs';
import {buildBookingConfirmation} from './booking-confirmation-draft.mjs';
import {unitsOfType,conflictsFor} from './unit-inventory.mjs';
import {previoUnitLine} from './server-previo-unit-check.mjs';
import {V2_REFERENCE} from './server-previo-booking-sync.mjs';
import {voucherFor} from './server-previo-reservation-write.mjs';
import {senderAddress,isTestGuestSender} from '../gmail-policy.mjs';
import {returningSentence,priceBreakdownNote} from './returning-guest.mjs';
import {settleCollision} from './server-chat-prefill.mjs';
const pause=ms=>ms>0?new Promise(r=>setTimeout(r,ms)):Promise.resolve();
export const EMAIL_OPTION_HOURS=48;

export const CONFIRM_SCOPE='test-mailbox-confirm-v1';
const fail=code=>{const error=Error(code);error.code=code;throw error;};
const sha=text=>createHash('sha256').update(String(text),'utf8').digest('hex');

// The case's reviewed cabin type (e.g. "Deluxe") -> price-list key; anything else refuses (no guessing).
export function cabinKeyFromUnit(unit){
 const wanted=String(unit||'').trim().toLowerCase();
 const hit=Object.entries(CABIN_NAMES).find(([,names])=>names.hu.toLowerCase()===wanted);
 if(!hit)fail('CONFIRMATION_CABIN_UNKNOWN');
 return hit[0];
}

export function attestConfirmation({key,tenantId,caseId,expectedRevision,draft,booking,checkedAt}){
 if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))fail('SETUP_REQUIRED');
 const fields=[CONFIRM_SCOPE,tenantId,caseId,String(expectedRevision),sha(draft.text),sha(draft.operatorReviewText),booking.previoReference,
  booking.previoRecordedAt,String(booking.depositPct),String(booking.depositAmount),booking.depositDeadlineUtc,
  // Multi-unit (booking-multiunit.sql): the comma-joined list stands in for the single unit.
  Array.isArray(booking.units)?booking.units.join(','):booking.unit,checkedAt];
 if(fields.some(v=>typeof v!=='string'||!v||/[\r\n]/.test(v)))fail('INVALID_EVIDENCE');
 return {scope:CONFIRM_SCOPE,checkedAt,attestation:createHmac('sha256',Buffer.from(key,'hex')).update(fields.join('\n')).digest('hex')};
}

// V2 step 1b (owner 2026-11-07): the operator names the unit; it must belong to the case's cabin type and be
// free in our own finalized bookings (pre-check here for a clear message; the database re-checks under a lock).
async function unitTaken({transport,record,unit,arrival,departure}){
 let rows=[];
 try{rows=await transport('/rest/v1/sc_cases?select=case_id,data&tenant_id=eq.'+encodeURIComponent(record.tenantId)+'&data->booking->>status=in.(finalized,deposit_received)');}catch{return false;}
 const bookings=(Array.isArray(rows)?rows:[]).filter(r=>r.case_id!==record.caseId&&['finalized','deposit_received'].includes(r.data?.booking?.status)
   &&(r.data?.booking?.unit===unit||(Array.isArray(r.data?.booking?.units)&&r.data.booking.units.includes(unit))))
  .map(r=>({key:r.case_id,unit,arrival:r.data?.state?.values?.arrival,departure:r.data?.state?.values?.departure,source:'synthetic',status:'confirmed'}))
  .filter(b=>/^\d{4}-\d{2}-\d{2}$/.test(b.arrival||'')&&/^\d{4}-\d{2}-\d{2}$/.test(b.departure||'')&&b.departure>b.arrival);
 return conflictsFor(bookings,{unit,arrival,departure}).length>0;
}
// Units that may share one booking with the case's type: the type's own units; the 2-person A and B apartments
// are one priced pool (business-config), so an A+B pair (e.g. 7/A + 7/B) is allowed for either of them.
// A generic "Osztott" case (2026-11-12): the chosen units decide the price type - all A/B -> splitA, all C -> splitC;
// a mixed A/B + C choice is priced by hand (refused here). Any other cabin name: null (the named type rules).
export function splitCabinFromUnits(unitName,list){
 if(String(unitName||'').trim().toLowerCase()!=='osztott')return null;
 const ids=(list||[]).filter(Boolean);
 if(!ids.length||ids.some(u=>!/^(?:7|8|9|10)\/[ABC]$/.test(u)))fail('UNIT_NOT_IN_TYPE');
 const c=ids.filter(u=>u.endsWith('/C')).length;
 if(c&&c!==ids.length)fail('UNITS_MIXED_SPLIT');
 return c?'splitC':'splitA';
}
export function unitsForCabin(cabin){
 const keys=cabin==='splitA'||cabin==='splitB'?['splitA','splitB']:[cabin];
 return keys.flatMap(k=>unitsOfType(k).map(u=>u.id));
}

// Checks shared by the finalize action and the one-click preview (no write here): units, price, our and Previo's
// unit conflicts. Returns the facts the confirmation is built from.
async function prepareConfirmation({record,unit,units,transport,quoteFn,unitCheckFn,previoReference,requireFree=false}){
 if(typeof transport!=='function')fail('SETUP_REQUIRED');
 if(['finalized','deposit_received'].includes(record?.data?.booking?.status))fail('ALREADY_FINALIZED');
 const values=record?.data?.state?.values||{};
 // Multi-unit (owner 2026-11-11): exactly the requested number of distinct units, first = unit.
 const requested=Number(values.units_requested||1);
 const list=Array.isArray(units)&&units.length>1?units:[unit];
 const cabin=splitCabinFromUnits(values.unit,list)??cabinKeyFromUnit(values.unit);
 if(list.length>1&&(list[0]!==unit||new Set(list).size!==list.length||list.length>6))fail('UNITS_INVALID');
 if(list.length!==(Number.isInteger(requested)&&requested>0?requested:1))fail('UNITS_COUNT_MISMATCH');
 const allowed=unitsForCabin(cabin);
 if(list.some(u=>!allowed.includes(u)))fail('UNIT_NOT_IN_TYPE');
 let quote;
 try{quote=quoteFn({...quoteInputFromCase(values,cabin),...(list.length>1?{units:list.length}:{})});}catch(error){if(error?.code==='PRICE_FACTS_MISSING')fail('CONFIRMATION_FACTS_MISSING');fail('CONFIRMATION_PRICE_MISSING');}
 for(const u of list)if(await unitTaken({transport,record,unit:u,arrival:values.arrival,departure:values.departure}))fail('UNIT_TAKEN');
 // V2 step 4: the same unit(s) in Previo itself (read-only). Another reservation there -> refuse; unreadable -> note only.
 let previoUnit=null;
 if(typeof unitCheckFn==='function'){
  for(const u of list){let r;try{r=await unitCheckFn({unit:u,arrival:values.arrival,departure:values.departure,previoReference});}catch{r={status:'unknown'};}
   if(r?.status==='taken')fail('UNIT_TAKEN_IN_PREVIO');
   // One-click: only a positive "free" answer lets the automatic chain write.
   if(requireFree&&r?.status!=='free')fail('PREVIO_UNIT_UNVERIFIED');
   if(!previoUnit||r?.status!=='free')previoUnit=r;}
 }
 const language=/^(hu|de|en|si)$/.test(values.language||'')?values.language:'hu';
 return {values,list,cabin,quote,previoUnit,language};
}

// One-click V2 automatic unit choice (owner 2026-11-13: "magától válasszon, de lehessen manuálisan módosítani").
// Read only: the type's units in inventory order; a unit counts only if our own bookings leave it free AND Previo
// answers "free" for the whole stay. Every house type (owner: "minden házra"): a generic "Osztott" request is placed
// by party size per unit (A/B base 2 guests; C base 4, extra bed up to 5); larger parties are never guessed.
export async function pickFreeUnits({record,transport,unitCheckFn}){
 const values=record?.data?.state?.values||{};
 const needed=Number(values.units_requested||1);
 let cabin=null;try{cabin=cabinKeyFromUnit(values.unit);}catch{}
 if(!cabin&&String(values.unit||'').trim().toLowerCase()==='osztott'&&Number.isInteger(needed)&&needed>0){
  const guests=Number(values.adults||0)+Number(values.children||0),perUnit=Math.ceil(guests/needed);
  cabin=guests>0&&perUnit<=2?'splitA':perUnit>=3&&perUnit<=5?'splitC':null;
 }
 if(!cabin||typeof unitCheckFn!=='function'||typeof transport!=='function'||!Number.isInteger(needed)||needed<1||needed>6)fail('AUTO_UNIT_UNAVAILABLE');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(values.arrival||'')||!/^\d{4}-\d{2}-\d{2}$/.test(values.departure||''))fail('CONFIRMATION_FACTS_MISSING');
 const picked=[];
 for(const u of unitsForCabin(cabin)){
  if(picked.length===needed)break;
  if(await unitTaken({transport,record,unit:u,arrival:values.arrival,departure:values.departure}))continue;
  let r=null;try{r=await unitCheckFn({unit:u,arrival:values.arrival,departure:values.departure});}catch{}
  if(r?.status==='free')picked.push(u);
 }
 if(picked.length!==needed)fail('NO_FREE_UNIT');
 return picked;
}

// One-click V2 (owner PERM-20261112-ONECLICK): what the operator saw in the preview. The deadline moves with the
// booking moment and is not part of it; units, price, deposit, language, voucher and the case revision are.
export function oneClickPreviewHash({record,list,cabin,quote,deposit,language}){
 return sha(JSON.stringify(['oneclick-v1',record.tenantId,record.caseId,record.revision,list,cabin,quote.total,deposit.pct,deposit.amount,language,
  voucherFor({tenantId:record.tenantId,caseId:record.caseId})]));
}

// Owner decision 2026-11-18 („azt szeretném, számolja ki a Previo az IFA-t”): Previo gets the accommodation price
// only; the tourism tax is Previo's own line (as on the live voucher). The guest letter still shows the full total.
// Owner's Previo screenshot 2026-11-27 (Kovács László): Previo takes the reservation price as the GROSS total and
// carves the tourist tax OUT of it (312 000 sent → 303 200 stay + 8 800 tax, 75 800/night). So the price sent to Previo
// is the stay PLUS the tourist tax (our quote.total), and Previo's own price is compared with that total.
export function previoTotalHuf(quote){
 const a=quote?.accommodation,t=quote?.total;if(!Number.isSafeInteger(a)||a<=0)fail('PRICE_REQUIRED');
 return Number.isSafeInteger(t)&&t>=a?t:a;
}
export const previoAccommodationHuf=previoTotalHuf; // old name, same meaning now (gross incl. tourist tax)
// Owner 2026-12-06: „… a chatbotos foglalás, telefonos foglalás, vagy az e-mailes foglalás időpontjának a beérkezésétől
// fog számítani a 7 nap. Nem onnantól fogva, hogy átállítjuk 48 órás opcióról végleges opcióra.” The booking's arrival:
// chat / phone = the intake receipt; e-mail = the latest guest message received up to `until` (the booking request the
// staff acted on; later replies do not move it). null when unknown (then the recording time is used, as before).
const validAt=x=>typeof x==='string'&&!Number.isNaN(Date.parse(x));
export function bookingReceivedAt(data,until=null){
 const r=data?.sourceReceipt?.received_at;if(['chat','phone'].includes(data?.sourceReceipt?.provider)&&validAt(r))return r; // an e-mail case's receipt is its first letter
 const limit=validAt(until)?Date.parse(until):Infinity;
 const at=(Array.isArray(data?.messages)?data.messages:[]).map(m=>m?.received_at).filter(x=>validAt(x)&&Date.parse(x)<=limit).sort((a,b)=>Date.parse(a)-Date.parse(b));
 return at.at(-1)??null;
}
export async function confirmTestMailboxBooking({record,previoReference,previoRecorded,previoAuto=false,previoWriter=null,unit,units=null,attestationKey,transport,
 quoteFn=fetchPublicPriceReference,unitCheckFn=null,clock=()=>new Date().toISOString(),expectedPreviewHash=null,requireFree=false,bookingNumber=null,confirmedLetter=false,
 collideFn=null,collisionPauseMs=1500}={}){
 if(previoAuto===true){if(!previoWriter)fail('PREVIO_WRITE_DISABLED');}
 else if(previoRecorded!==true)fail('PREVIO_RECORDING_REQUIRED');
 const {values,list,cabin,quote,previoUnit,language}=await prepareConfirmation({record,unit,units,transport,quoteFn,unitCheckFn,previoReference,requireFree});
 // One-click: the facts must still be exactly what the operator approved in the preview - checked BEFORE any write.
 if(expectedPreviewHash!==null){
  const deposit=buildBookingConfirmation({values,quote,previo:{reference:'V2-0',recordedAt:clock()},language,depositFrom:bookingReceivedAt(record.data,clock())}).deposit;
  if(oneClickPreviewHash({record,list,cabin,quote,deposit,language})!==expectedPreviewHash)fail('PREVIEW_CHANGED');
 }
 // Owner 2026-11-15: a Previo booking needs the guest's real name (no placeholder); checked before any write.
 if(previoAuto===true&&!String(values.name||'').trim())fail('NAME_REQUIRED');
 let previoCreated=null,sentContact=null,collisionNote='';
 if(previoAuto===true){
  // Option expiry = the deposit deadline of this very confirmation (pure; computed before the write).
  const depositDeadline=buildBookingConfirmation({values,quote,previo:{reference:'V2-0',recordedAt:clock()},language,depositFrom:bookingReceivedAt(record.data,clock())}).deposit.receiptDeadlineUtc;
  // Owner 2026-12-02 („Az e-maileknél is 48 óra”, „Minden opcionális foglalás 48 óráig legyen érvényes”): every
  // option lives at most 48 hours (earlier if the deposit is due earlier); an existing chat/phone option is never
  // extended. Not confirmed in Previo by then → the expiry job cancels it.
  const deadline=new Date(Math.min(Date.parse(depositDeadline),Date.parse(clock())+EMAIL_OPTION_HOURS*3600000)).toISOString();
  // Contact data only from the fictional test-pair sender (AGENTS: no real guest data on TEST); phone if extracted.
  // Chat/phone requests (owner 2026-11-14): the e-mail the guest gave in the request; TEST: test pair only.
  const email=['chat','phone'].includes(record.data?.sourceReceipt?.provider)?String(values.email||'').toLowerCase():senderAddress(record.data?.sender);
  const contact=sentContact=isTestGuestSender(email)?{email,phone:/^\+?[0-9][0-9 ()\/-]{5,22}$/.test(String(values.phone||'').trim())?String(values.phone).trim():null}:null;
  previoCreated=await previoWriter.createOption({tenantId:record.tenantId,caseId:record.caseId,values,cabin,unit,
   ...(list.length>1?{units:list,parties:quote.unitBreakdown.map(b=>({adults:b.adults,children:b.children}))}:{}),
   contactName:String(values.name||'').trim(),contact,totalHuf:previoAccommodationHuf(quote),optionExpiresUtc:deadline,
   channel:['chat','phone'].includes(record.data?.sourceReceipt?.provider)?record.data.sourceReceipt.provider:'email',
   note:'A napi kezelőből érkezett.'+(quote.returningDiscount?.amount>0?returningSentence({status:'eligible',pct:quote.returningDiscount.pct},quote):'')+priceBreakdownNote(quote)});
  previoReference='V2-'+previoCreated.resId;
  // Owner 2026-12-07 (PERM-20261207-COLLISION-MANUAL, „Engedélyezem az ütközésvédelmet a kézi úton is.”): the same
  // after-write collision check as the chat/phone pre-fill – our new option on a unit another (earlier) booking holds
  // moves to the next free unit of the type, or is cancelled (read back); unknown → kept, the operator is warned.
  if(previoCreated.created===true&&typeof collideFn==='function'){
   if(list.length===1){
    const settled=await settleCollision({w:previoWriter,collide:collideFn,check:typeof unitCheckFn==='function'?unitCheckFn:async()=>null,tenantId:record.tenantId,caseId:record.caseId,
     values,cabin,unit,rest:unitsForCabin(cabin).filter(u=>u!==unit),resId:previoCreated.resId,totalHuf:previoAccommodationHuf(quote),optionExpiresUtc:deadline,pauseMs:collisionPauseMs});
    if(settled.status!=='created'){
     if(settled.reason==='COLLISION_CANCEL_FAILED'){const e=Error('PREVIO_ORPHAN_OPTION');e.code='PREVIO_ORPHAN_OPTION';e.resId=previoCreated.resId;throw e;}
     fail('UNIT_TAKEN_IN_PREVIO');
    }
    if(settled.unit!==unit){collisionNote='\nÜtközésvédelem: a(z) '+unit+' egységen közben másik foglalás jött létre, az opció a(z) '+settled.unit+' egységre került (Previóban visszaolvasva).';unit=settled.unit;}
    else if(settled.collision==='unknown')collisionNote='\nFIGYELEM: az írás utáni ütközés-ellenőrzés nem adott választ – ellenőrizd a Previóban, hogy az egységen nincs-e másik foglalás.';
   }else{
    let lost=false,unknown=false;
    for(const u of list){let v='unknown';for(let i=0;i<2&&v==='unknown';i++){await pause(collisionPauseMs);try{v=await collideFn({unit:u,arrival:values.arrival,departure:values.departure,resId:previoCreated.resId});}catch{v='unknown';}}
     if(v==='lost')lost=true;else if(v!=='clear')unknown=true;}
    if(lost){
     try{await previoWriter.cancelOwnOption({tenantId:record.tenantId,caseId:record.caseId,resId:previoCreated.resId,arrival:values.arrival,departure:values.departure});}
     catch{const e=Error('PREVIO_ORPHAN_OPTION');e.code='PREVIO_ORPHAN_OPTION';e.resId=previoCreated.resId;throw e;}
     fail('UNIT_TAKEN_IN_PREVIO');
    }
    if(unknown)collisionNote='\nFIGYELEM: az írás utáni ütközés-ellenőrzés nem adott választ – ellenőrizd a Previóban, hogy az egységeken nincs-e másik foglalás.';
   }
  }
 }
 const recordedAt=clock();
 const built=buildBookingConfirmation({values,quote,previo:{reference:previoReference,recordedAt},language,bookingNumber:previoCreated?.voucher??bookingNumber,confirmed:confirmedLetter===true,depositFrom:bookingReceivedAt(record.data,recordedAt)});
 const draft={text:built.text,operatorReviewText:built.operatorReviewText};
 const booking={previoReference:built.previo.reference,previoRecordedAt:recordedAt,depositPct:built.deposit.pct,depositAmount:built.deposit.amount,depositDeadlineUtc:built.deposit.receiptDeadlineUtc,unit};
 if(list.length>1)booking.units=list;
 // Internal unit number goes to the operator text only, never to the guest (AGENTS: no internal house numbers).
 draft.operatorReviewText+='\n'+(list.length>1?'Egységek: '+list.join(', '):'Egység: '+unit)+' (csak kezelői adat, a vendéglevélben nem szerepel).';
 if(previoUnit&&!previoCreated)draft.operatorReviewText+='\n'+previoUnitLine(previoUnit,unit,previoReference);
 if(previoUnit&&previoCreated)draft.operatorReviewText+='\nPrevio (csak olvasó, létrehozás előtt): a(z) '+unit+' egységen nem volt más foglalás erre az időszakra.';
 draft.operatorReviewText+=collisionNote;
 if(previoCreated?.expiryUpdated===false)draft.operatorReviewText+='\nFIGYELEM: a chatből/telefonról előre kitöltött Previo-opció adatai (ár, egység) nem frissültek automatikusan – ellenőrizd a Previóban.';
 if(previoCreated)draft.operatorReviewText+='\nAz opció legfeljebb 48 óráig érvényes: ha addig nem erősíted meg a Previóban, a rendszer automatikusan lemondja.';
 if(previoCreated)draft.operatorReviewText+=`\nPrevio (V2, automatikus): opció létrehozva a Previo-tesztben – azonosító ${previoCreated.resId}, ${list.length>1?'egységek '+list.join(', '):'egység '+unit}, lejár a foglalói határidővel${previoWriter.sendContact&&sentContact?'; kapcsolattartó: név, e-mail'+(sentContact.phone?', telefon':''):'; kapcsolattartó: csak név'}. A foglaló beérkezésekor a rendszer megerősíti.`;
 const proof=attestConfirmation({key:attestationKey,tenantId:record.tenantId,caseId:record.caseId,expectedRevision:record.revision,draft,booking,checkedAt:clock()});
 let saved;
 try{saved=await transport('/rest/v1/rpc/sc_tm_confirm_booking',{method:'POST',body:{p_tenant:record.tenantId,p_case:record.caseId,p_expected:record.revision,p_booking:booking,p_draft:draft,p_proof:proof}});}
 catch(error){
  // Our record was not saved: a Previo option created just now for it must not stay behind.
  if(previoCreated?.created===true){try{await previoWriter.setStatus({resId:previoCreated.resId,status:'cancelled'});}catch{const e=Error('PREVIO_ORPHAN_OPTION');e.code='PREVIO_ORPHAN_OPTION';e.resId=previoCreated.resId;throw e;}}
  throw error;
 }
 // A conflict (nothing saved, no error) must not leave our new Previo option behind either.
 if(!saved&&previoCreated?.created===true){try{await previoWriter.setStatus({resId:previoCreated.resId,status:'cancelled'});}catch{fail('PREVIO_ORPHAN_OPTION');}}
 return {saved,deposit:built.deposit,previo:previoCreated};
}

// One-click V2, step 1 (owner PERM-20261112-ONECLICK, 2026-11-12): read-only preview of exactly what the one-click
// action will do - units, price, deposit, the guest letter with its SC booking number, Previo unit/price checks. No
// write. "ready" only when every check passed; otherwise the blockers say why and the button stays off.
export async function previewTestMailboxBooking({record,unit,units=null,transport,quoteFn=fetchPublicPriceReference,unitCheckFn=null,priceCheckFn=null,
 previoWriterOn=false,clock=()=>new Date().toISOString()}={}){
 const {values,list,cabin,quote,previoUnit,language}=await prepareConfirmation({record,unit,units,transport,quoteFn,unitCheckFn,
  previoReference:undefined});
 const voucher=voucherFor({tenantId:record.tenantId,caseId:record.caseId});
 const built=buildBookingConfirmation({values,quote,previo:{reference:'V2-0',recordedAt:clock()},language,bookingNumber:voucher,depositFrom:bookingReceivedAt(record.data,clock())});
 const blockers=[];
 if(previoWriterOn!==true)blockers.push('PREVIO_WRITE_DISABLED');
 if(typeof unitCheckFn!=='function'||previoUnit?.status!=='free')blockers.push('PREVIO_UNIT_UNVERIFIED');
 // Owner 2026-11-15: no V2 booking without the guest's name (Previo contact + voucher).
 if(!String(values.name||'').trim())blockers.push('NAME_REQUIRED');
 let price={status:'not_checked'};
 if(list.length>1)price={status:'multi_unit'};
 else if(typeof priceCheckFn==='function'){let c=null;try{c=await priceCheckFn({values,cabin});}catch{}
  // Previo quotes the list price: a returning-guest discount (owner 2026-11-19) is compared before the discount.
  const listTotal=quote.total+(Number.isSafeInteger(quote.returningDiscount?.amount)?quote.returningDiscount.amount:0)+(Number.isSafeInteger(quote.weeklyFree?.amount)?quote.weeklyFree.amount:0); // 7=6 too (owner 2026-11-27)
  price=c?.status==='read'?{status:c.total===listTotal?'match':'mismatch',previoTotal:c.total}:{status:c?.status==='not_comparable'?'not_comparable':'unreadable'};}
 if(price.status==='mismatch')blockers.push('PREVIO_PRICE_MISMATCH');
 const deposit=built.deposit;
 return {ready:blockers.length===0,blockers,units:list,total:quote.total,price,
  deposit:{pct:deposit.pct,amount:deposit.amount,receiptDeadlineUtc:deposit.receiptDeadlineUtc},
  voucher,language,letterText:built.text,previewHash:oneClickPreviewHash({record,list,cabin,quote,deposit,language})};
}

// One-click V2, step 2: the existing finalize (Previo TEST option with read-back, idempotent voucher, compensating
// cancel when our save fails) bound to the preview hash, then the existing approval of the confirmation letter it
// produced (sc_tm_decide: machine draft, so its creator may approve; the DB re-checks the approve permission). The
// operator's session must hold write AND approve. Nothing is sent. If the approval step fails after a successful
// finalize, the case stays finalized with the letter pending approval (safe; the normal approve button still works).
// Owner 2026-11-21: the staff confirmed the pre-filled booking IN PREVIO (status 2); our case is finalized with that
// Previo reference and the guest gets our confirmation letter (approved here, sent by the operator's click).
// previo = the case's own booking as read back from Previo just now: {resId, unit, from, to, price}.
// optionLetter (owner 2026-11-27, letter sent while Previo still shows an OPTION): „Foglalását rögzítettük … a foglaló
// beérkezése után válik véglegessé” instead of „Foglalását megerősítettük”.
export async function previoConfirmedLetter({record,previo,attestationKey,transport,quoteFn=fetchPublicPriceReference,unitCheckFn=null,clock=()=>new Date().toISOString(),optionLetter=false}={}){
 const v=record?.data?.state?.values||{};
 if(!previo||!Number.isSafeInteger(previo.resId)||!previo.unit)fail('PREVIO_NOT_CONFIRMED');
 if(previo.from!==v.arrival||previo.to!==v.departure)fail('PREVIO_DATES_EDITED');
 const voucher=voucherFor({tenantId:record.tenantId,caseId:record.caseId});
 // The price the staff left in Previo must be the one we would write in the letter (else the staff decide by hand).
 const quote=quoteFn(quoteInputFromCase(v,splitCabinFromUnits(v.unit,[previo.unit])??cabinKeyFromUnit(v.unit)));
 if(Number.isSafeInteger(previo.price)&&Number.isSafeInteger(quote?.accommodation)&&previo.price!==previoTotalHuf(quote))fail('PREVIO_PRICE_EDITED');
 const {saved,deposit}=await confirmTestMailboxBooking({record,previoReference:'V2-'+previo.resId,previoRecorded:true,unit:previo.unit,attestationKey,transport,quoteFn,unitCheckFn,clock,
  bookingNumber:voucher,confirmedLetter:optionLetter!==true});
 if(!saved)return {saved:null,approved:false,deposit};
 const text=saved.data?.drafts?.at(-1)?.text;let approvedRow=null;
 if(typeof text==='string'&&saved.data?.state?.approval==='pending'){
  try{approvedRow=await transport('/rest/v1/rpc/sc_tm_decide',{method:'POST',body:{p_tenant:record.tenantId,p_case:record.caseId,p_expected:Number(saved.revision),
   p_draft_hash:sha(text),p_decision:'approve',p_reason:null}});}catch{approvedRow=null;}
 }
 return {saved:approvedRow||saved,approved:!!approvedRow,deposit};
}

export async function oneClickTestMailboxBooking({record,unit,units=null,previewHash,oneClickConfirmed,previoWriter,attestationKey,transport,
 quoteFn=fetchPublicPriceReference,unitCheckFn=null,clock=()=>new Date().toISOString()}={}){
 if(oneClickConfirmed!==true)fail('ONECLICK_NOT_CONFIRMED');
 if(!String(record?.data?.state?.values?.name||'').trim())fail('NAME_REQUIRED');
 if(typeof previewHash!=='string'||!/^[a-f0-9]{64}$/.test(previewHash))fail('PREVIEW_CHANGED');
 if(typeof unitCheckFn!=='function')fail('PREVIO_UNIT_UNVERIFIED');
 // Previo must say "free" for every unit right now (the plain finalize only refuses "taken").
 const {saved,deposit,previo}=await confirmTestMailboxBooking({record,previoAuto:true,previoWriter,unit,units,attestationKey,transport,quoteFn,
  unitCheckFn,clock,expectedPreviewHash:previewHash,requireFree:true});
 if(!saved)return {saved:null,approved:false,deposit,previo};
 const text=saved.data?.drafts?.at(-1)?.text;
 let approvedRow=null;
 if(typeof text==='string'&&saved.data?.state?.approval==='pending'){
  try{approvedRow=await transport('/rest/v1/rpc/sc_tm_decide',{method:'POST',body:{p_tenant:record.tenantId,p_case:record.caseId,p_expected:Number(saved.revision),
   p_draft_hash:sha(text),p_decision:'approve',p_reason:null}});}catch{approvedRow=null;}
 }
 return {saved:approvedRow||saved,approved:!!approvedRow,deposit,previo};
}

// Separate operator step: the deposit has arrived (date as the operator saw it on the bank statement).
// previoConfirmed: Previo already shows the booking as confirmed (staff did it there) → no Previo write at all.
export async function markTestMailboxDepositReceived({record,receivedOn,depositConfirmed,transport,previoWriter=null,previoConfirmed=false}={}){
 if(depositConfirmed!==true)fail('DEPOSIT_NOT_CONFIRMED');
 if(typeof transport!=='function')fail('SETUP_REQUIRED');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn||''))fail('INVALID_DATE');
 if(record?.data?.booking?.status!=='finalized')fail('NOT_FINALIZED');
 const v2=previoConfirmed===true?null:String(record.data.booking.previo?.reference||'').match(V2_REFERENCE);
 if(v2&&!previoWriter)fail('PREVIO_WRITE_DISABLED');
 const saved=await transport('/rest/v1/rpc/sc_tm_deposit_received',{method:'POST',body:{p_tenant:record.tenantId,p_case:record.caseId,p_expected:record.revision,p_received_on:receivedOn}});
 // V2: the Previo option becomes "confirmed" (green). Our state is already saved; a failed Previo update is reported.
 let previo=null;
 if(v2&&saved){try{await previoWriter.setStatus({resId:Number(v2[1]),status:'confirmed'});previo='confirmed';}catch{previo='confirm_failed';}}
 return previo?Object.assign(saved,{previoSync:previo}):saved;
}

// V2 (owner 2026-11-11): cancellation from the operator view. Our state first (database, under CAS); then, for a V2
// booking, the Previo TEST record is cancelled (7). A manual V1 reference is only marked here: the operator cancels in
// Previo by hand. No guest letter is generated or sent.
export async function cancelTestMailboxBooking({record,reason,cancelConfirmed,transport,previoWriter=null}={}){
 if(cancelConfirmed!==true)fail('CANCEL_NOT_CONFIRMED');
 if(typeof transport!=='function')fail('SETUP_REQUIRED');
 const text=String(reason||'').trim();
 if(!text||text.length>300||/[\r\n]/.test(text))fail('INVALID_REASON');
 if(!['finalized','deposit_received'].includes(record?.data?.booking?.status))fail('NOT_ACTIVE_BOOKING');
 const v2=String(record.data.booking.previo?.reference||'').match(V2_REFERENCE);
 if(v2&&!previoWriter)fail('PREVIO_WRITE_DISABLED');
 const saved=await transport('/rest/v1/rpc/sc_tm_cancel_booking',{method:'POST',body:{p_tenant:record.tenantId,p_case:record.caseId,p_expected:record.revision,p_reason:text}});
 let previo=null;
 if(v2&&saved){try{await previoWriter.setStatus({resId:Number(v2[1]),status:'cancelled'});previo='cancelled';}catch{previo='cancel_failed';}}
 else if(saved)previo='manual';
 return saved?Object.assign(saved,{previoSync:previo}):saved;
}

// V2 modification (owner 2026-11-11): new dates and/or another unit of the same type for an active single-unit V2
// booking. Order: checks (ours + Previo, own booking excluded) -> Previo change with readback -> our state under the
// database lock -> a new confirmation letter that must be approved again. If our save fails after the Previo change,
// the Previo booking is set back to the previous dates/unit (best effort, reported).
export const MODIFY_SCOPE='test-mailbox-modify-v1';
export function attestModification({key,tenantId,caseId,expectedRevision,draft,change,checkedAt}){
 if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))fail('SETUP_REQUIRED');
 const fields=[MODIFY_SCOPE,tenantId,caseId,String(expectedRevision),sha(draft.text),sha(draft.operatorReviewText),change.arrival,change.departure,change.unit,String(change.depositAmount),checkedAt];
 if(fields.some(v=>typeof v!=='string'||!v||/[\r\n]/.test(v)))fail('INVALID_EVIDENCE');
 return {scope:MODIFY_SCOPE,checkedAt,attestation:createHmac('sha256',Buffer.from(key,'hex')).update(fields.join('\n')).digest('hex')};
}
export async function modifyTestMailboxBooking({record,arrival,departure,unit,modifyConfirmed,attestationKey,transport,previoWriter=null,unitCheckFn=null,
 quoteFn=fetchPublicPriceReference,clock=()=>new Date().toISOString()}={}){
 if(modifyConfirmed!==true)fail('MODIFY_NOT_CONFIRMED');
 if(typeof transport!=='function')fail('SETUP_REQUIRED');
 const b=record?.data?.booking;
 if(!['finalized','deposit_received'].includes(b?.status))fail('NOT_ACTIVE_BOOKING');
 if(Array.isArray(b.units))fail('MULTI_UNIT_MODIFY_UNSUPPORTED');
 const v2=String(b.previo?.reference||'').match(V2_REFERENCE);
 if(!v2)fail('PREVIO_MANUAL_BOOKING');
 if(!previoWriter)fail('PREVIO_WRITE_DISABLED');
 const old=record.data.state?.values||{};
 if(!/^\d{4}-\d{2}-\d{2}$/.test(arrival||'')||!/^\d{4}-\d{2}-\d{2}$/.test(departure||'')||departure<=arrival)fail('INVALID_DATE');
 if(arrival===old.arrival&&departure===old.departure&&unit===b.unit)fail('NOTHING_CHANGED');
 // Generic "Osztott" booking: the new unit must be the same split type as the booked one (A/B stays A/B, C stays C).
 const splitOld=splitCabinFromUnits(old.unit,[b.unit]);
 const cabin=splitOld??cabinKeyFromUnit(old.unit);
 if(splitOld&&splitCabinFromUnits(old.unit,[unit])!==splitOld)fail('UNIT_NOT_IN_TYPE');
 if(!unitsForCabin(cabin).includes(unit))fail('UNIT_NOT_IN_TYPE');
 const values={...old,arrival,departure};
 let quote;
 try{quote=quoteFn(quoteInputFromCase(values,cabin));}catch(error){if(error?.code==='PRICE_FACTS_MISSING')fail('CONFIRMATION_FACTS_MISSING');fail('CONFIRMATION_PRICE_MISSING');}
 if(await unitTaken({transport,record,unit,arrival,departure}))fail('UNIT_TAKEN');
 const voucher=voucherFor({tenantId:record.tenantId,caseId:record.caseId});
 if(typeof unitCheckFn==='function'){let r;try{r=await unitCheckFn({unit,arrival,departure,previoReference:voucher});}catch{r={status:'unknown'};}
  if(r?.status==='taken')fail('UNIT_TAKEN_IN_PREVIO');}
 const language=/^(hu|de|en|si)$/.test(values.language||'')?values.language:'hu';
 const built=buildBookingConfirmation({values,quote,previo:{reference:b.previo.reference,recordedAt:b.previo.recordedAt},language,bookingNumber:voucher,modified:true,depositFrom:bookingReceivedAt(record.data,b.previo.recordedAt)});
 const resId=Number(v2[1]);
 const changedInPrevio=await previoWriter.modifyBooking({tenantId:record.tenantId,caseId:record.caseId,resId,oldValues:old,values,cabin,unit,totalHuf:previoAccommodationHuf(quote)});
 const draft={text:built.text,operatorReviewText:built.operatorReviewText+
  `\nMódosítás: ${old.arrival}→${old.departure}, egység ${b.unit} ⇒ ${arrival}→${departure}, egység ${unit} (csak kezelői adat). Previo-foglalás ${resId} módosítva és visszaolvasva.`+
  (b.status==='deposit_received'?'\nA foglaló már beérkezett: az esetleges különbözetet kézzel egyeztesd a vendéggel.':'')};
 const change={arrival,departure,unit,depositAmount:built.deposit.amount};
 const proof=attestModification({key:attestationKey,tenantId:record.tenantId,caseId:record.caseId,expectedRevision:record.revision,draft,change,checkedAt:clock()});
 let saved;
 const revert=async()=>{try{await previoWriter.modifyBooking({tenantId:record.tenantId,caseId:record.caseId,resId,oldValues:values,values:old,cabin,unit:b.unit,
   totalHuf:previoAccommodationHuf(quoteFn(quoteInputFromCase(old,cabin)))});return true;}catch{return false;}};
 try{saved=await transport('/rest/v1/rpc/sc_tm_modify_booking',{method:'POST',body:{p_tenant:record.tenantId,p_case:record.caseId,p_expected:record.revision,p_change:change,p_draft:draft,p_proof:proof}});}
 catch(error){if(!(await revert())){const e=Error('PREVIO_MODIFY_NOT_REVERTED');e.code='PREVIO_MODIFY_NOT_REVERTED';throw e;}throw error;}
 if(!saved&&!(await revert()))fail('PREVIO_MODIFY_NOT_REVERTED');
 return {saved,deposit:built.deposit,previo:changedInPrevio};
}

// Owner 2026-11-27: preliminary vs final confirmation letter. The first confirmation draft of a booking says which one
// went out; a final letter prepared later (sc_tm_final_letter) marks the booking final.
const CONFIRMED_WORDING=/Foglalását megerősítettük|Buchung mit den folgenden Angaben bestätigt|We have confirmed your booking|rezervacijo smo potrdili/;
export function confirmationLetterKind(data){
 if(data?.booking?.finalLetter)return 'final';
 const first=(Array.isArray(data?.drafts)?data.drafts:[]).find(d=>d?.confirmation===true&&typeof d.text==='string'&&!d.depositReminder);
 return first?(CONFIRMED_WORDING.test(first.text)?'final':'preliminary'):null;
}
export const FINAL_LETTER_SCOPE='test-mailbox-final-letter-v1';
export function attestFinalLetter({key,tenantId,caseId,expectedRevision,draft,previoReference,checkedAt}){
 if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))fail('SETUP_REQUIRED');
 const fields=[FINAL_LETTER_SCOPE,tenantId,caseId,String(expectedRevision),sha(draft.text),sha(draft.operatorReviewText),previoReference,checkedAt];
 if(fields.some(v=>typeof v!=='string'||!v||/[\r\n]/.test(v)))fail('INVALID_EVIDENCE');
 return {scope:FINAL_LETTER_SCOPE,checkedAt,attestation:createHmac('sha256',Buffer.from(key,'hex')).update(fields.join('\n')).digest('hex')};
}
// The preliminary letter went out, then the staff confirmed the option in Previo: the confirmed letter with the SAME
// booking number, price and deposit deadline (rebuilt from the stored booking), saved once and approved; sent by the
// operator's click. Previo is the source: other dates or another price stop before anything is saved.
export async function prepareFinalLetter({record,previo,attestationKey,transport,quoteFn=fetchPublicPriceReference,clock=()=>new Date().toISOString()}={}){
 const data=record?.data,b=data?.booking,values=data?.state?.values||{};
 if(typeof transport!=='function')fail('SETUP_REQUIRED');
 if(b?.status!=='finalized')fail('NOT_FINALIZED');
 if(confirmationLetterKind(data)!=='preliminary')fail('FINAL_LETTER_ALREADY_SENT');
 if(!previo||!Number.isSafeInteger(previo.resId)||!previo.unit)fail('PREVIO_NOT_CONFIRMED');
 if(previo.from!==values.arrival||previo.to!==values.departure)fail('PREVIO_DATES_EDITED');
 const quote=quoteFn(quoteInputFromCase(values,splitCabinFromUnits(values.unit,[previo.unit])??cabinKeyFromUnit(values.unit)));
 if(Number.isSafeInteger(previo.price)&&Number.isSafeInteger(quote?.accommodation)&&previo.price!==previoTotalHuf(quote))fail('PREVIO_PRICE_EDITED');
 const language=/^(hu|de|en|si)$/.test(values.language||'')?values.language:'hu';
 // The final letter keeps the deadline of the preliminary one: from the booking's arrival (12-06 rule), or – a booking
 // finalized before that rule – from the recording time.
 const finalBuild=depositFrom=>buildBookingConfirmation({values,quote,previo:{reference:b.previo?.reference,recordedAt:b.previo?.recordedAt},language,
  bookingNumber:voucherFor({tenantId:record.tenantId,caseId:record.caseId}),confirmed:true,depositFrom});
 const same=x=>x.deposit.amount===b.deposit?.amount&&x.deposit.receiptDeadlineUtc===b.deposit?.deadlineUtc;
 let built=finalBuild(bookingReceivedAt(data,b.previo?.recordedAt));
 if(!same(built))built=finalBuild(null);
 if(!same(built))fail('FINAL_LETTER_FACTS_CHANGED');
 const draft={text:built.text,operatorReviewText:built.operatorReviewText+'\nVégleges visszaigazolás: a Previóban az opció véglegesített foglalásra váltva (előzetes levél után).'};
 const proof=attestFinalLetter({key:attestationKey,tenantId:record.tenantId,caseId:record.caseId,expectedRevision:record.revision,draft,previoReference:String(b.previo?.reference||''),checkedAt:clock()});
 const saved=await transport('/rest/v1/rpc/sc_tm_final_letter',{method:'POST',body:{p_tenant:record.tenantId,p_case:record.caseId,p_expected:record.revision,p_draft:draft,p_proof:proof}});
 if(!saved)return {saved:null,approved:false};
 let approved=null;
 try{approved=await transport('/rest/v1/rpc/sc_tm_decide',{method:'POST',body:{p_tenant:record.tenantId,p_case:record.caseId,p_expected:Number(saved.revision),
  p_draft_hash:sha(draft.text),p_decision:'approve',p_reason:null}});}catch{approved=null;}
 return {saved:approved||saved,approved:!!approved};
}
