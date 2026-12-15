// Server-only. V2 (owner 2026-11-11: "jussunk el a V2 szintig"): the operator's existing buttons drive the Previo
// TEST booking – "Véglegesítés" creates an option on the chosen unit, "Foglaló beérkezett" confirms it. Built on the
// proven pieces (server-previo-reservation-write.mjs: create/confirm/cancel PASS on 73521, 2026-11-10/11).
// Locks: API TEST 73521 only; switch PREVIO_WRITE_ENABLED=sandbox-73521-only (default off); a recorded owner
// permission id in PREVIO_WRITE_PERMISSION_ID; idempotent voucher per case. No guest e-mail/phone is sent.
import {buildNoteXml,buildReservationXml,buildStatusXml,buildModifyXml,buildVoucherSearchXml,reservationsWithVoucher,sameStayDates,parseReservationResponse,voucherFor,hotelLocal,
 writePrevioReservation,WRITE_SWITCH_VALUE,PREVIO_XML_ORIGIN} from './server-previo-reservation-write.mjs';

const fail=code=>{const e=Error(code);e.code=code;throw e;};
export const V2_REFERENCE=/^V2-(\d{1,12})$/;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const list1=units=>!Array.isArray(units)||units.length<=1;

// null = V2 writing is off (the V1 manual Previo step applies).
// Hotel-local Previo time ("YYYY-MM-DD HH:MM[:SS]") → UTC ISO (Budapest, CET/CEST); null if not a valid time.
export function utcOfHotelLocal(local){
 const m=String(local||'').match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?/);if(!m)return null;
 const guess=Date.parse(m[1]+'T'+m[2]+':'+(m[3]||'00')+'Z');if(Number.isNaN(guess))return null;
 for(const off of [60,120]){const iso=new Date(guess-off*60000).toISOString();if(hotelLocal(iso).slice(0,16)===(m[1]+' '+m[2]))return iso;}
 return null;
}
export function previoBookingWriter(env,fetchImpl=globalThis.fetch,{pauseMs=5000}={}){
 if(env?.PREVIO_WRITE_ENABLED!==WRITE_SWITCH_VALUE||String(env?.PREVIO_HOTEL_ID)!=='73521')return null;
 const permissionId=env.PREVIO_WRITE_PERMISSION_ID;
 if(typeof permissionId!=='string'||!/^PERM-\d{8}-[A-Z0-9-]{2,40}$/.test(permissionId))return null;
 if(typeof env.PREVIO_API_KEY!=='string'||env.PREVIO_API_KEY.length<16)return null;
 const writeEnv={PREVIO_WRITE_ENABLED:WRITE_SWITCH_VALUE,PREVIO_API_KEY:env.PREVIO_API_KEY};
 // Guest contact (e-mail, phone) goes to Previo only with its own switch; TEST: fictional test-pair letters only.
 const sendContact=env.PREVIO_SEND_GUEST_CONTACT==='test-pair-only';
 const post=async(path,xml)=>{
  const r=await fetchImpl(PREVIO_XML_ORIGIN+path,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000),
   headers:{Authorization:'ApiKey '+env.PREVIO_API_KEY,'Content-Type':'application/xml',Accept:'application/xml'},body:xml});
  if(r.status===401||r.status===403)fail('PREVIO_AUTH_REFUSED');
  return r.text();
 };
 const findOwn=async request=>{const text=await post('/x1/hotel/searchReservations',buildVoucherSearchXml(request));
  if(/<error>/.test(text))fail('PREVIO_SEARCH_FAILED');return reservationsWithVoucher(text,request.voucher);};
 return Object.freeze({permissionId,sendContact,
  // Creates (or finds, if this case already has one) the option on the unit. A slow answer is re-read by voucher,
  // never re-sent: an unconfirmed outcome stops with PREVIO_WRITE_UNCERTAIN for a manual Previo check.
  async createOption({tenantId,caseId,values,cabin,unit,units=null,parties=null,contactName,contact=null,totalHuf,optionExpiresUtc,channel='email',note=null,mainNote=null}){
   const request=buildReservationXml({tenantId,caseId,values,cabin,unit,units,parties,contactName,contact:sendContact?contact:null,totalHuf,optionExpiresUtc,channel,note,mainNote});
   try{
    const r=await writePrevioReservation({env:writeEnv,permissionId,request,fetchImpl,readBackPauseMs:Math.min(pauseMs,1500)});
    // An existing record for this case is reused only while it is active (option/confirmed); a cancelled one stops.
    if(r.created===false&&![1,2].includes(r.statusId))fail('PREVIO_BOOKING_NOT_ACTIVE');
    // Owner 2026-11-19: the case's option already exists (chat pre-fill, 48 h): its expiry moves to the deposit deadline
    // (documented modify + optionExpiration, read back). Not verified -> the operator note says so; nothing else changes.
    let expiryUpdated=null;
    if(r.created===false&&r.statusId===1&&list1(units)){
     try{expiryUpdated=await this.extendOption({tenantId,caseId,resId:r.resId,values,cabin,unit,totalHuf,optionExpiresUtc});}catch{expiryUpdated=false;}
    }
    return {resId:r.resId,voucher:request.voucher,created:r.created,expiryUpdated};
   }catch(error){
    if(!['PREVIO_TIMEOUT','PREVIO_UNAVAILABLE','PREVIO_RESPONSE_UNREADABLE'].includes(error?.code))throw error;
    await sleep(pauseMs);
    let found=[];try{found=await findOwn(request);}catch{fail('PREVIO_WRITE_UNCERTAIN');}
    if(found.length===1&&found[0].ok){if(!sameStayDates(found[0],request))fail('PREVIO_DATES_MISMATCH');return {resId:found[0].resId,voucher:request.voucher,created:true};}
    fail('PREVIO_WRITE_UNCERTAIN');
   }
  },
  async extendOption({tenantId,caseId,resId,values,cabin,unit,totalHuf,optionExpiresUtc}){
   const voucher=voucherFor({tenantId,caseId});
   const find=async()=>{const text=await post('/x1/hotel/searchReservations',buildVoucherSearchXml({hotelId:'73521',voucher,arrival:values.arrival,departure:values.departure}));
    if(/<error>/.test(text))fail('PREVIO_SEARCH_FAILED');
    return [...text.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]).filter(b=>b.includes(`<voucher>${voucher}</voucher>`)&&b.includes(`<resId>${resId}</resId>`))
     .map(b=>({comId:Number(b.match(/<comId>(\d+)<\/comId>/)?.[1]),expiry:b.match(/<optionExpiration>([^<]*)<\/optionExpiration>/)?.[1]??null}));};
   const before=await find();if(before.length!==1||!before[0].comId)return false;
   // Owner 2026-12-02 („Minden opcionális foglalás 48 óráig legyen érvényes”): the existing option's expiry is never
   // moved later – the earlier of the two stays.
   const keep=utcOfHotelLocal(before[0].expiry);
   if(keep&&Date.parse(keep)<Date.parse(optionExpiresUtc))optionExpiresUtc=keep;
   const result=parseReservationResponse(await post('/x1/hotel/reservation',buildModifyXml({resId,comId:before[0].comId,cabin,unit,values,totalHuf,optionExpiresUtc}).xml));
   if(!result.ok)return false;
   const after=await find();
   return after.length===1&&String(after[0].expiry||'').slice(0,16)===hotelLocal(optionExpiresUtc).slice(0,16);
  },
  // Modification: find the reservation by its voucher (old dates), require exactly one room, send the change, then
  // read it back at the new dates. A changed outcome that cannot be read back -> PREVIO_MODIFY_UNVERIFIED.
  async modifyBooking({tenantId,caseId,resId,oldValues,values,cabin,unit,totalHuf,optionExpiresUtc=null}){
   const voucher=voucherFor({tenantId,caseId});
   const rows=async v=>{const text=await post('/x1/hotel/searchReservations',buildVoucherSearchXml({hotelId:'73521',voucher,arrival:v.arrival,departure:v.departure}));
    if(/<error>/.test(text))fail('PREVIO_SEARCH_FAILED');
    return [...text.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]).filter(b=>b.includes(`<voucher>${voucher}</voucher>`)&&b.includes(`<resId>${resId}</resId>`))
     .map(b=>({comId:Number(b.match(/<comId>(\d+)<\/comId>/)?.[1]),statusId:Number(b.match(/<statusId>(\d+)<\/statusId>/)?.[1]),objId:Number(b.match(/<object>\s*<objId>(\d+)/)?.[1]),
      from:b.match(/<term>\s*<from>(\d{4}-\d{2}-\d{2})/)?.[1],to:b.match(/<term>[\s\S]*?<to>(\d{4}-\d{2}-\d{2})/)?.[1]}));};
   const before=await rows(oldValues);
   if(before.length!==1||![1,2].includes(before[0].statusId))fail('PREVIO_BOOKING_NOT_ACTIVE');
   const req=buildModifyXml({resId,comId:before[0].comId,cabin,unit,values,totalHuf,optionExpiresUtc});
   const result=parseReservationResponse(await post('/x1/hotel/reservation',req.xml));
   if(!result.ok)fail(result.code);
   const after=await rows(values);
   const expectedObj=buildModifyXml({resId,comId:before[0].comId,cabin,unit,values,totalHuf}).xml.match(/<objId>(\d+)/)[1];
   if(after.length!==1||after[0].from!==values.arrival||after[0].to!==values.departure||String(after[0].objId)!==expectedObj)fail('PREVIO_MODIFY_UNVERIFIED');
   return {resId,comId:before[0].comId,previous:before[0],current:after[0]};
  },
  // Owner 2026-11-27 (PERM-20261127-VOICE-TUB-NOTE): add lines to the note (gNote) of the case's own SC-reservation (one
  // active option/confirmed reservation by its voucher), then read it back. Never another reservation.
  async appendNote({tenantId,caseId,arrival,departure,lines}){
   const voucher=voucherFor({tenantId,caseId});
   const unxml=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
   const find=async()=>{const text=await post('/x1/hotel/searchReservations',buildVoucherSearchXml({hotelId:'73521',voucher,arrival,departure}));
    if(/<error>/.test(text))fail('PREVIO_SEARCH_FAILED');
    return [...text.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]).filter(b=>b.includes(`<voucher>${voucher}</voucher>`))
     .map(b=>({resId:Number(b.match(/<resId>(\d+)<\/resId>/)?.[1]),statusId:Number(b.match(/<statusId>(\d+)<\/statusId>/)?.[1]),note:unxml(b.match(/<gNote>([^<]*)<\/gNote>/)?.[1]||'')}));};
   // Previo drops commas, dashes and „|” from a note (73521, 11-21 and 11-27): compare letters and digits only.
   const flat=s=>String(s||'').normalize('NFC').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
   const before=(await find()).filter(r=>[1,2].includes(r.statusId));
   if(before.length!==1)fail('PREVIO_BOOKING_NOT_ACTIVE');
   const add=lines.filter(l=>!flat(before[0].note).includes(flat(l)));if(!add.length)return {resId:before[0].resId,added:0};
   // A later answer for the same day („Délután 4-től”) replaces our own earlier phone line of that day.
   const days=add.map(l=>l.match(/^DÉZSAFÜRDŐ (\d{4}\.\d{2}\.\d{2}\.)/)?.[1]).filter(Boolean);
   const kept=days.reduce((n,d)=>n.replace(new RegExp(`\\s*\\|?\\s*DÉZSAFÜRDŐ ${d.replace(/\./g,'\\.')}[^()|]*\\(telefonos igény\\)`,'g'),''),before[0].note)
    // Owner's call 2026-11-27 18:19: once days are given, our own „napok egyeztetendők” line of this call goes.
    .replace(days.length?/\s*\|?\s*DÉZSAFÜRDŐ napok egyeztetendők[^()|]*\(telefonos igény\)/g:/$^/,'').trim();
   const note=[kept,...add].filter(Boolean).join(' | ');
   const result=parseReservationResponse(await post('/x1/hotel/reservation',buildNoteXml({resId:before[0].resId,note}).xml));
   if(!result.ok)fail(result.code);
   const after=(await find()).find(r=>r.resId===before[0].resId);
   if(!after||!add.every(l=>flat(after.note).includes(flat(l))))fail('PREVIO_NOTE_UNVERIFIED');
   return {resId:before[0].resId,added:add.length};
  },
  // Owner 2026-12-06 (PERM-20261206-COLLISION-SELF-CANCEL): cancel the case's OWN option (status 1, by its voucher and
  // resId) that lost a concurrent collision, then read back status 7. Never another reservation, never a confirmed one.
  async cancelOwnOption({tenantId,caseId,resId,arrival,departure}){
   const req={hotelId:'73521',voucher:voucherFor({tenantId,caseId}),arrival,departure};
   const before=(await findOwn(req)).filter(r=>r.resId===resId);
   if(before.length!==1||before[0].statusId!==1)fail('PREVIO_BOOKING_NOT_ACTIVE');
   const result=parseReservationResponse(await post('/x1/hotel/reservation',buildStatusXml({resId,status:'cancelled'}).xml));
   if(!result.ok)fail(result.code);
   const after=(await findOwn(req)).filter(r=>r.resId===resId);
   if(after.length!==1||after[0].statusId!==7)fail('PREVIO_CANCEL_UNVERIFIED');
   return true;
  },
  async setStatus({resId,status}){
   const result=parseReservationResponse(await post('/x1/hotel/reservation',buildStatusXml({resId,status}).xml));
   if(!result.ok)fail(result.code);
   return result;
  }
 });
}
