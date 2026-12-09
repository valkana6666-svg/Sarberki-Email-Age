// Pure channel-independent decision. Evidence is injected; no network, booking,
// sending, operator authorization or guest-price approval happens here.
import {normalizeInquiryInput} from '../intake-normalize.mjs';
import {ambiguousPartyFieldsFromText} from '../sarberki-core.mjs';
import {assessAccommodationInquiry} from './inquiry-assessment.mjs';
import {stageFacts,capacityInput,capacityFresh,selectedCapacityOptions,wholeCabinCandidates} from '../booking-filter.mjs';
import {normalizeAvailability,EVIDENCE_TTL_MS} from './availability-model.mjs';
import {verifiedPriceBreakdown} from './verified-pricing.mjs';
import {splitCapacityOptions} from '../split-units.mjs';
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const number=value=>Number.isSafeInteger(value)?value:null;
const currentEvidence=(evidence,cabin,input,now,tenant)=>{
 if(evidence?.valid!==true||evidence.tenantId!==tenant)return null;
 const normalized=normalizeAvailability({tenantId:evidence.tenantId,cabin:evidence.unit,
  arrival:evidence.arrival,departure:evidence.departure,source:evidence.source,
  checkedAt:evidence.checkedAt,availableUnits:evidence.availableUnits,
  availability:typeof evidence.status==='string'?evidence.status.toLowerCase():null,verification_scope:evidence.scope},
 {arrival:input.arrival,departure:input.departure,cabin},{tenantId:tenant,now});
 return normalized.valid?normalized:null;
};
function decideCapacity(result,input,ready,now,tenant){
 const unknown={status:'UNKNOWN',verified:false,selectedOptions:[],input};
 if(!ready||result?.tenantId!==tenant||result.arrival!==input.arrival||
  result.departure!==input.departure||result.guests!==input.guests||
  !capacityFresh(result,input,now)||!['available_options','unverified_options','unavailable_options'].every(k=>Array.isArray(result[k])&&result[k].every(r=>r&&typeof r==='object')))return unknown;
 const split=input.cabin?.startsWith('split');
 let permitted=[];
 if(split){
  const pools={};
  for(const [key,cabin] of [['splitAB','splitA'],['splitC','splitC']]){
   const evidence=currentEvidence(result.split_pool_checks?.[key]?.evidence,cabin,input,now,tenant);
   pools[key]={verified:Boolean(evidence),availability:evidence?.status.toLowerCase()||'unverified',availableUnits:evidence?.availableUnits??null};
  }
  const p=input.placement;
  const request=p?{kind:p.exactIds?.length?'exact':'mixed',requestedAB:p.ab,requestedC:p.c,
   exactUnitIds:p.exactIds||[],requiresAdjacent:p.adjacent}:null;
  permitted=splitCapacityOptions(input.guests,pools,request).filter(x=>x.availability_verified&&x.availability==='available'&&x.capacity>=input.guests)
   .map(x=>({...x,key:x.requiredC&&!x.requiredAB?'splitC':x.requiredAB&&!x.requiredC?'splitAB':'splitCombination',units:x.units.length}));
 }
 const {candidates,rejected}=wholeCabinCandidates(input);
 // Local physical incompatibility also permits independently verified
 // alternatives. UNKNOWN capacity must never be interpreted as sold out.
 const requestedWholeIncompatible=Boolean(input.cabin==='deluxe'&&rejected.some(row=>row.key===input.cabin&&row.reason==='capacity_incompatible'));
 const requestedWholeUnavailable=Boolean(input.cabin&&!split&&
  !result.available_options.some(row=>row.key===input.cabin)&&
  !result.unverified_options.some(row=>row.key===input.cabin)&&
  result.unavailable_options.some(row=>{
   if(row.key!==input.cabin)return false;
   const expected=candidates.find(c=>c.key===row.key&&c.units===row.units&&c.capacity===row.capacity);
   const evidence=currentEvidence(row.evidence,row.key,input,now,tenant);
   return expected&&evidence&&(evidence.status==='UNAVAILABLE'||evidence.availableUnits<expected.units);
  }));
 const requestedCPool=input.cabin==='splitC'?currentEvidence(result.split_pool_checks?.splitC?.evidence,'splitC',input,now,tenant):null;
 const requestedCUnits=input.placement?.c||input.units||1;
 const requestedCUnavailable=Boolean(requestedCPool&&requestedCPool.availableUnits<requestedCUnits&&
  result.unavailable_options.some(row=>row.key==='splitC'&&row.units===requestedCUnits&&row.availability_verified===true)&&
  !result.unverified_options.some(row=>row.key==='splitC'));
 const requestedUnavailable=input.fallback!==false&&(requestedWholeIncompatible||requestedWholeUnavailable||requestedCUnavailable);
 const selectedRows=requestedUnavailable?result.available_options.filter(row=>row.availability==='available'&&row.availability_verified===true):selectedCapacityOptions(result,input);
 const selected=selectedRows.flatMap(row=>{
  if(split&&!requestedUnavailable){
   const plan=permitted.find(p=>p.key===row.key&&p.units===row.units&&
    (row.requiredAB===undefined||row.requiredAB===p.requiredAB)&&(row.requiredC===undefined||row.requiredC===p.requiredC));
   return plan?[plan]:[];
  }
  // Unspecified cabin inquiries also accept verified split type-pool evidence.
  // Pool verification does not prove a specific physical apartment or pairing.
  if((!input.cabin||requestedUnavailable)&&row.units===1&&['splitAB','splitC'].includes(row.key)){
   if(row.key==='splitC'&&input.guests>4)return [];
   const poolKey=row.key==='splitAB'?'splitAB':'splitC';
   const evidence=currentEvidence(result.split_pool_checks?.[poolKey]?.evidence,poolKey==='splitAB'?'splitA':'splitC',input,now,tenant);
   return evidence?.status==='AVAILABLE'&&evidence.availableUnits>=1?
    [{...row,evidence,availability:'available',availability_verified:true}]:[];
  }
  const expected=candidates.find(c=>c.key===row.key&&c.units===row.units&&c.capacity===row.capacity);
  const evidence=currentEvidence(row.evidence,row.key,input,now,tenant);
  return expected&&evidence?.status==='AVAILABLE'&&evidence.availableUnits>=expected.units?
   [{...expected,evidence,availability:'available',availability_verified:true}]:[];
 });
 if(selected.length)return {status:'AVAILABLE',verified:true,selectedOptions:selected,input};
 // Explicit zero is distinct from missing/failed evidence, never inferred from
 // an empty list. Other unverified placements retain UNKNOWN.
 if(!split&&!result.unverified_options.some(row=>row.key===input.cabin)){
  const zero=result.unavailable_options.some(row=>{
   if(row.key!==input.cabin)return false;
   const expected=candidates.find(c=>c.key===row.key&&c.units===row.units&&c.capacity===row.capacity);
   const evidence=currentEvidence(row.evidence,row.key,input,now,tenant);
   return expected&&evidence&&(evidence.status==='UNAVAILABLE'||evidence.availableUnits<expected.units);
  });
  if(zero)return {status:'UNAVAILABLE',verified:true,selectedOptions:[],input};
 }
 return unknown;
}
function decidePrice(proof,capacity,now,facts,tenant){
 const unknown={status:'UNKNOWN',verified:false,breakdown:null,guestPriceApproved:false};
 if(!capacity.verified||capacity.status!=='AVAILABLE'||proof?.approved!==true||proof.tenantId!==tenant)return unknown;
 const i=capacity.input,selected=capacity.selectedOptions.find(x=>x.key===proof.unitId&&x.units===proof.units);
 const age=now-Date.parse(proof.checkedAt||'');
 if(!selected||proof.arrival!==i.arrival||proof.departure!==i.departure||proof.guests!==i.guests||
  !Number.isFinite(age)||age<0||age>EVIDENCE_TTL_MS||proof.adults!==facts.adults||
  proof.children!==facts.children||JSON.stringify(proof.child_ages)!==JSON.stringify(facts.child_ages))return unknown;
 const names=['base','seasonal','discount','tourismTax','optional'];
 if(names.some(name=>{
  const c=proof.components?.[name];
  return c?.approved!==true||c.tenantId!==tenant||c.unitId!==proof.unitId||
   c.arrival!==i.arrival||c.departure!==i.departure||c.guests!==i.guests||c.units!==proof.units||
   c.checkedAt!==proof.checkedAt||c.adults!==facts.adults||c.children!==facts.children||
   JSON.stringify(c.child_ages)!==JSON.stringify(facts.child_ages);
 }))return unknown;
 try{
  const totalCapacity=selected.requiredAB!==undefined?selected.capacity:selected.capacity*selected.units;
  const breakdown=verifiedPriceBreakdown({tenantId:tenant,unitId:proof.unitId,capacity:totalCapacity,guests:i.guests,components:proof.components});
  return {status:'VERIFIED',verified:true,breakdown,guestPriceApproved:false};
 }catch{return unknown;}
}
export function evaluateCentralInquiry({message='',language='hu',now=new Date(),facts=null,
 datesConfirmed=false,capacity=null,priceComponents=null,tenantId='sarberki',fallback=true}={}){
 // Trusted server context only; this is not an authentication or tenancy grant.
 // sarberki-live: the live store tenant (owner 2026-12-09; the live V1 e-mail path needs it too).
 if(!['sarberki','sarberki-test','sarberki-live'].includes(tenantId))throw Error('UNSUPPORTED_INQUIRY_TENANT');
 const time=now instanceof Date?now:new Date(now),timestamp=time.getTime();
 const parsed=String(message).trim()&&Number.isFinite(timestamp)?normalizeInquiryInput({sourceChannel:'manual',rawText:message,now:time}).normalized:{};
 const n={...parsed,...structuredClone(facts||{}),language,originalText:String(message)};
 const uncertain=ambiguousPartyFieldsFromText(message);
 if(uncertain.length)n.guests=null;
 if(uncertain.includes('adults')||uncertain.includes('guests'))n.adults=null;
 if(uncertain.includes('children')){n.children=null;n.child_ages=[];}
 n.adults=number(n.adults);n.children=number(n.children);n.guests=number(n.guests);
 if(n.guests===null&&n.adults!==null&&n.children!==null)n.guests=n.adults+n.children;
 n.child_ages=Array.isArray(n.child_ages)?n.child_ages:[];
 const dates=n.dates||{};
 const assessment=assessAccommodationInquiry({arrival:dates.arrival,departure:dates.departure,
  accommodation:n.cabin,guests:n.guests,adults:n.adults,children:n.children,childAges:n.child_ages});
 // A cabin type is optional for a general availability inquiry. An explicitly
 // unresolved/invalid type ('? ...') still requires clarification.
 const missing=assessment.missing.filter(x=>x!=='accommodation'||Boolean(n.cabin)),contradictions=[...assessment.contradictions];
 const values={arrival:dates.arrival||'',departure:dates.departure||'',guests:n.guests,
  adults:n.adults,children:n.children,child_ages:n.child_ages.join(','),unit:n.cabin||'',
  units_requested:n.units_requested,nights:n.nights,split_request_text:n.split_request_text||n.originalText};
 const staged=stageFacts(values);
 for(const [field,value] of Object.entries(staged)){
  if(value.status==='contradictory')contradictions.push({code:'invalid_'+field,message:'Ellentmondásos adat: '+field});
  if(value.status==='clarify')missing.push(field==='unit'?'accommodation':field);
 }
 // Owner rule 2026-11-14: a date without a year is the nearest future one (a day already past this year -> next year);
 // nobody books two years ahead, so the year is never asked back.
 if(n.units_open_request===true)missing.push('units_requested');
 if(n.guests>40||n.units_requested>10)contradictions.push({code:'party_or_units_out_of_range',message:'A létszám vagy egységszám kezelői pontosítást igényel.'});
 if(n.child_ages.some(age=>!Number.isInteger(age)||age<0||age>17))contradictions.push({code:'invalid_child_ages',message:'Érvényes 0–17 éves gyermekéletkor szükséges.'});
 let today=null;
 if(Number.isFinite(timestamp))today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'}).format(time);
 else missing.push('current_date');
 if(staged.arrival.status==='known'&&today&&dates.arrival<today)contradictions.push({code:'past_arrival',message:'Az érkezés múltbeli; kezelői pontosítás szükséges.'});
 const input=capacityInput(values,n.originalText);
 // An absent type allows a general search; an explicit unrecognized stored
 // choice requires clarification and must not become that general search.
 if(n.cabin&&!input.cabin)missing.push('accommodation');
 if(fallback===false)input.fallback=false;
 // A follow-up may only contain a phone number or child age. Preserve the
 // already normalized split request instead of re-parsing that latest turn.
 // Reviewed specific A/B/C cabin choices retain capacityInput's precedence.
 if(input.cabin==='split'&&n.split_request?.isSplit===true){
  const p=n.split_request;
  if(!Number.isInteger(p.requestedAB)||p.requestedAB<0||p.requestedAB>8||
   !Number.isInteger(p.requestedC)||p.requestedC<0||p.requestedC>4||
   !Array.isArray(p.exactUnitIds)||p.exactUnitIds.some(id=>! /^(?:7|8|9|10)[ABC]$/.test(id))||
   new Set(p.exactUnitIds).size!==p.exactUnitIds.length||
   (p.requiresAdjacent!==undefined&&typeof p.requiresAdjacent!=='boolean')){
   contradictions.push({code:'invalid_split_request',message:'Az osztott elhelyezési igény pontosítandó.'});
  }else{
   input.placement={ab:p.requestedAB,c:p.requestedC,adjacent:p.requiresAdjacent===true,...(p.sameHouse===true?{sameHouse:true}:{}),exactIds:[...p.exactUnitIds]};
   // "egy osztott faház A és B apartmanja": one house, two units (owner 2026-11-12) - not a units mismatch.
   if(p.sameHouse===true&&input.units===1&&p.requestedAB+p.requestedC>1)input.units=p.requestedAB+p.requestedC;
   if(input.units&&p.requestedAB+p.requestedC>0&&input.units!==p.requestedAB+p.requestedC)
    contradictions.push({code:'split_units_mismatch',message:'Az apartmanszám és az elhelyezési igény nem egyezik.'});
  }
 }
 // No named cabin means search all physically suitable one-unit types.
 const uniqueMissing=[...new Set(missing)],uniqueContradictions=[...new Map(contradictions.map(c=>[c.code,c])).values()];
 const ready=uniqueMissing.length===0&&uniqueContradictions.length===0;
 const decidedCapacity=decideCapacity(capacity,input,ready,timestamp,tenantId);
 if(ready&&!input.cabin?.startsWith('split')&&wholeCabinCandidates(input).rejected.some(r=>r.key===input.cabin))
  decidedCapacity.incompatible=true;
 // One split house holds at most 5 (C with an extra bed); more guests need several houses, which is never
 // assumed without an explicit multi-unit request (sweep 2026-11-12: "6 fő egy Osztott C házba").
 if(ready&&input.cabin?.startsWith('split')&&!(Number(input.units)>1)&&(!input.placement||input.placement.ab+input.placement.c<=1)&&Number(n.guests)>5)
  decidedCapacity.incompatible=true;
 return freeze({facts:n,missing:uniqueMissing,contradictions:uniqueContradictions,
  requiresHumanReview:uniqueContradictions.length>0||uniqueMissing.includes('dates_confirmation'),
  readyForCapacityCheck:ready,capacity:decidedCapacity,pricing:decidePrice(priceComponents,decidedCapacity,timestamp,n,tenantId),
  safety:{emailSent:false,bookingCreated:false,approval:'pending',guestPriceApproved:false}});
}
