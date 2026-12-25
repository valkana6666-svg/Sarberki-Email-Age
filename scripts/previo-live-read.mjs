// Owner 2026-11-23 (PERM-20261123-LIVE-READ-PROBE, PERM-20261123-LIVE-SHOW): Claude's own READ-ONLY access to the live
// Previo property 753011, run in GitHub Actions with the repository secret PREVIO_LIVE_API_KEY (never in chat, never
// printed). Every call is on a fixed allowlist: GET REST reads, the XML reservation SEARCH, and the price suggester
// (a calculation – books nothing; the same call ran many times on TEST 73521 without a booking). No write, change,
// cancel or status call exists here. Output is sanitized: business data (types, plans, categories, free counts,
// totals) is printed; anything about real guests is reduced to counts and field names – never a value.
//
// Usage: node scripts/previo-live-read.mjs '<json>'   (the workflow passes the last line of
// docs/PREVIO-LIVE-READ-REQUEST.md). Example request:
// {"probes":["plans","kinds","rooms","guestCategories","calendar","price","reservations","get:/rest/guest-categories"],
//  "arrival":"2027-06-15","departure":"2027-06-17","cabin":"deluxe","adults":2,"from":"2026-11-23","to":"2026-11-25"}
import {PREVIO_LIVE_753011} from '../shared-core/previo-booking-intent.mjs';
import {readPrevioFreeCapacity} from '../shared-core/server-previo-rest-read.mjs';

const ORIGIN='https://api.previo.app',HOTEL='753011';
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const PII=/name|mail|phone|tel|address|street|city|zip|birth|document|passport|note|comment|company|vat|iban|card|contact|guest|person|first|last|surname/i;

// Shape only: keys and counts, never values (for anything that may hold guest data).
export function shape(x,depth=0){
 if(Array.isArray(x))return {array:x.length,item:x.length&&depth<3?shape(x[0],depth+1):null};
 if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).slice(0,60).map(k=>[k,depth<3&&x[k]&&typeof x[k]==='object'?shape(x[k],depth+1):typeof x[k]]));
 return typeof x;
}
// Business code lists ({id,name}): values are fine unless a key looks personal.
export function codeList(list){
 if(!Array.isArray(list))return shape(list);
 return list.slice(0,80).map(o=>Object.fromEntries(Object.entries(o||{}).filter(([k,v])=>!PII.test(k)||/^(name|hotelLangName)$/.test(k)).filter(([,v])=>v===null||['string','number','boolean'].includes(typeof v))));
}
// Guest categories: only the business fields the booking writer needs (category name like "Felnőtt", not a person).
export function guestCategoryList(list){
 const num=v=>Number.isSafeInteger(v)?v:null;
 return list.slice(0,20).map(c=>({guestCategoryId:num(c?.guestCategoryId),guestCategoryTypeId:num(c?.guestCategoryTypeId),ageFrom:num(c?.ageFrom),ageTo:num(c?.ageTo),
  isWithoutBed:c?.isWithoutBed===true,paysRecreationTax:c?.paysRecreationTax===true,name:typeof c?.name==='string'?c.name.slice(0,40):null}));
}
export function xmlShape(text){
 const blocks=[...String(text).matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]);
 const tags=[...new Set(blocks.flatMap(b=>[...b.matchAll(/<([A-Za-z][A-Za-z0-9]*)[ >]/g)].map(m=>m[1])))].sort();
 const status={};for(const b of blocks){const s=b.match(/<statusId>(\d+)<\/statusId>/)?.[1]??'?';status[s]=(status[s]||0)+1;}
 return {reservations:blocks.length,statusCounts:status,tags,error:/<error>/.test(text)?String(text.match(/<message>([^<]{0,160})/)?.[1]||'error'):null};
}

// Tag paths ("parent>child") of XML blocks – names only.
export function xmlTagPaths(blocks){
 const out=new Set();
 for(const b of blocks){const stack=[];for(const m of String(b).matchAll(/<(\/?)([A-Za-z][A-Za-z0-9]*)(\s[^>]*)?(\/?)>/g)){
  if(m[1]){stack.pop();continue;}out.add([...stack.slice(-2),m[2]].join('>'));if(!m[4])stack.push(m[2]);}}
 return [...out].sort();
}
const MONEY=/pay|paid|deposit|advance|prepay|zaloh|balance|due|debt|invoice|inv[A-Z]|invId|invName|bill|price|amount|sum|total|discount|currency|cur[A-Z]|curId/i;
// A partner/status name is printed only when it reads like a sales channel or a status, never a person.
const CHANNEL=/booking|airbnb|expedia|sz[aá]ll[aá]s|travel|tour|web|online|channel|previo|hotel|utaz|iroda|reise|portal|\.com|\.hu|direct|engine|ota|google|trip|agoda|hrs|e-?mail|telefon|phone|recep/i;
export function channelSafe(name,status=false){const n=String(name??'').trim();if(!n)return null;return status||CHANNEL.test(n)?n.slice(0,40):'(other)';}

export function previoLiveReader({apiKey,fetchImpl=globalThis.fetch}){
 if(typeof apiKey!=='string'||!/^[A-Za-z0-9._~+/=-]{16,512}$/.test(apiKey))throw Object.assign(Error('PREVIO_LIVE_API_KEY missing'),{code:'KEY'});
 const H={Authorization:'ApiKey '+apiKey,'X-Previo-Hotel-Id':HOTEL,'X-Previo-Language-ID':'2',Accept:'application/json'};
 const call=async(path,opts={})=>{
  const r=await fetchImpl(ORIGIN+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),...opts,headers:{...H,...(opts.headers||{})}});
  const text=await r.text();let json=null;try{json=JSON.parse(text);}catch{}
  return {status:r.status,json,text,error:r.ok?null:String(json?.error||json?.message||text).slice(0,200)};
 };
 const get=path=>{
  // Only plain REST paths, GET only.
  if(!/^\/rest\/[a-z0-9/_-]{1,80}(\?[a-zA-Z0-9=&_:-]{0,160})?$/.test(path))throw Object.assign(Error('PATH_NOT_ALLOWED'),{code:'PATH'});
  return call(path,{method:'GET'});
 };
 return {
  plans:async()=>{const r=await get('/rest/rate-plan');return {http:r.status,error:r.error,plans:codeList(r.json)};},
  kinds:async()=>{const r=await get('/rest/premise/kind?obtId=1');return {http:r.status,error:r.error,kinds:codeList(r.json)};},
  rooms:async()=>{const r=await get('/rest/rooms');return {http:r.status,error:r.error,rooms:r.status===200?codeList(r.json):null};},
  // The live answer nests the list: {categories:{defaultCategoryId, categories:[{guestCategoryId,…}]}} (run 47071462901).
  // Business code list only (id, type, age range, bed, tax flag, category name); no guest data exists here.
  guestCategories:async()=>{const r=await get('/rest/guest-categories');const root=r.json?.categories&&!Array.isArray(r.json.categories)?r.json.categories:r.json;
   const list=Array.isArray(root?.categories)?root.categories:Array.isArray(root)?root:null;
   return {http:r.status,error:r.error,categories:r.status===200?(list&&list.some(c=>Number.isSafeInteger(c?.guestCategoryId))?guestCategoryList(list):codeList(list||root)):null,
   defaultCategoryId:Number.isSafeInteger(root?.defaultCategoryId)?root.defaultCategoryId:null};},
  calendar:async({arrival,departure})=>{
   const mapping=Object.fromEntries(Object.entries(PREVIO_LIVE_753011.roomKinds).map(([k,v])=>[k,String(v)]));
   try{const x=await readPrevioFreeCapacity({apiKey,hotelId:HOTEL,ratePlanId:String(PREVIO_LIVE_753011.ratePlanId),mapping,cabins:Object.keys(mapping),arrival,departure,allowLive:true,fetchImpl,timeoutMs:15000});
    return {freeByCabin:x.freeByCabin,complete:x.complete,bookingCreated:x.bookingCreated,writeAttempted:x.writeAttempted};}
   catch(e){return {error:e.code||'READ_FAILED'};}
  },
  // Price calculation only (books nothing). Needs the live adult guest-category id from guestCategories.
  price:async({arrival,departure,cabin,adults,adultCategoryId})=>{
   if(!Number.isSafeInteger(adultCategoryId))return {skipped:'ADULT_CATEGORY_UNKNOWN'};
   const roomKindId=PREVIO_LIVE_753011.roomKinds[cabin];if(!roomKindId)return {skipped:'CABIN_UNKNOWN'};
   const body={rooms:[{from:arrival,to:departure,roomKindId,ratePlanId:PREVIO_LIVE_753011.ratePlanId,guests:Array(adults).fill({guestCategoryId:adultCategoryId})}]};
   const r=await call('/rest/reservations/accounts/suggester',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const j=r.json||{};
   return {http:r.status,error:r.error,totalPrice:Number.isFinite(j.totalPrice)?j.totalPrice:null,currency:j?.currency?.currencyCode??null,shape:r.status===200?shape(j):null};
  },
  // Reservation SEARCH (XML, read): counts, statuses and field names only – no value of any reservation.
  reservations:async({from,to})=>{
   const xml=`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><term><from>${from}</from><to>${to}</to></term><termType>overlap</termType><statuses>${[1,2,3,6,7,8,9,10].map(i=>`<cosId>${i}</cosId>`).join('')}</statuses></request>`;
   const r=await call('/x1/hotel/searchReservations',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:xml});
   return {http:r.status,...xmlShape(r.text)};
  },
  // Payments (XML Hotel.getPayments, a read): status, error text, count and field names only – never an amount or name.
  payments:async({from,to})=>{
   const xml=`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><term><from>${from}</from><to>${to}</to></term></request>`;
   const r=await call('/x1/hotel/getPayments',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:xml});
   const blocks=[...String(r.text).matchAll(/<payment>([\s\S]*?)<\/payment>/g)].map(m=>m[1]);
   // Owner 2026-11-25: how far back – aggregate only (earliest/latest issue date, count per year); no amount or name.
   const days=blocks.map(b=>b.match(/<issued>(\d{4}-\d{2}-\d{2})/)?.[1]).filter(Boolean).sort();
   const perYear={};for(const d of days)perYear[d.slice(0,4)]=(perYear[d.slice(0,4)]||0)+1;
   // Shape of the link fields only (counts): is there an invoice id, what does the description look like (never its text).
   const desc=blocks.map(b=>(b.match(/<description>([^<]*)<\/description>/)?.[1]||'').trim());
   const shapeOf={empty:desc.filter(d=>!d).length,hasLongNumber:desc.filter(d=>/\d{6,}/.test(d)).length,hasSlashNumber:desc.filter(d=>/\d+\/\d+/.test(d)).length,
    hasWordFoglal:desc.filter(d=>/foglal|előleg|eloleg|deposit|anzahl/i.test(d)).length,withInvId:blocks.filter(b=>/<invId>\d+<\/invId>/.test(b)).length};
   const types={};for(const b of blocks){const t=b.match(/<cptId>(\d+)<\/cptId>/)?.[1]??'?';types[t]=(types[t]||0)+1;}
   return {http:r.status,payments:blocks.length,earliest:days[0]??null,latest:days.at(-1)??null,perYear,descriptionShape:shapeOf,paymentTypeCounts:types,tags:[...new Set([...String(r.text).matchAll(/<([A-Za-z][A-Za-z0-9]*)[ >]/g)].map(m=>m[1]))].sort(),
    error:/<error>/.test(r.text)?String(r.text.match(/<message>([^<]{0,160})/)?.[1]||'error'):null};
  },
  // Owner 2026-11-25: does getPayments filter by reservation? One past checked-out reservation is picked INSIDE the
  // run (its id is never printed); only counts and field names come out.
  paymentsByReservation:async({from,to})=>{
   const sx=`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><term><from>${from}</from><to>${to}</to></term><termType>overlap</termType><statuses><cosId>9</cosId></statuses></request>`;
   const rs=await call('/x1/hotel/searchReservations',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:sx});
   const resIds=[...String(rs.text).matchAll(/<resId>(\d+)<\/resId>/g)].map(m=>m[1]);
   if(!resIds.length)return {reservations:0};
   const out=[];
   for(const id of resIds.slice(0,3)){
    const px=`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><resId>${id}</resId></request>`;
    const r=await call('/x1/hotel/getPayments',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:px});
    const n=[...String(r.text).matchAll(/<payment>/g)].length;
    out.push({http:r.status,payments:n,foundRows:Number(String(r.text).match(/<foundRows>(\d+)/)?.[1]??NaN),error:/<error>/.test(r.text)?String(r.text.match(/<message>([^<]{0,160})/)?.[1]||'error'):null});
   }
   return {reservationsInWindow:resIds.length,checked:out};
  },
  // Owner 2026-11-25 ("a számlákat is felismerje egyenként"): can ONE payment be tied to ONE reservation? Compares,
  // inside the run, the numbers in each payment's description / number field / invoice id with the reservation ids,
  // vouchers and any invoice ids of the reservations in the window. Only COUNTS come out – never a value.
  paymentLink:async({from,to})=>{
   const pr=await call('/x1/hotel/getPayments',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId></request>`});
   const sx=`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><term><from>${from}</from><to>${to}</to></term><termType>overlap</termType></request>`;
   const rs=await call('/x1/hotel/searchReservations',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:sx});
   const resBlocks=[...String(rs.text).matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]);
   const resIds=new Set(),vouchers=new Set(),resInv=new Set();
   for(const b of resBlocks){const id=b.match(/<resId>(\d+)<\/resId>/)?.[1];if(id)resIds.add(id);const v=b.match(/<voucher>([^<]+)<\/voucher>/)?.[1]?.trim();if(v)vouchers.add(v);
    for(const m of b.matchAll(/<invId>(\d+)<\/invId>/g))resInv.add(m[1]);}
   const pays=[...String(pr.text).matchAll(/<payment>([\s\S]*?)<\/payment>/g)].map(m=>m[1]).filter(b=>{const d=b.match(/<issued>(\d{4}-\d{2}-\d{2})/)?.[1];return d&&d>=from&&d<=to;});
   const c={paymentsInWindow:pays.length,descNumbers:0,descIsResId:0,descIsVoucher:0,numberField:{empty:0,digits:0,withLetters:0,lengths:{}},numberIsResId:0,numberIsVoucher:0,invIdInReservation:0,anyLink:0};
   for(const b of pays){
    const desc=(b.match(/<description>([^<]*)<\/description>/)?.[1]||''),nums=desc.match(/[A-Za-z0-9-]{5,}/g)||[];
    if(/\d{5,}/.test(desc))c.descNumbers++;
    const dr=nums.some(n=>resIds.has(n.replace(/\D/g,''))),dv=nums.some(n=>vouchers.has(n));if(dr)c.descIsResId++;if(dv)c.descIsVoucher++;
    const num=(b.match(/<number>([^<]*)<\/number>/)?.[1]||'').trim();
    if(!num)c.numberField.empty++;else if(/^\d+$/.test(num))c.numberField.digits++;else c.numberField.withLetters++;
    if(num)c.numberField.lengths[num.length]=(c.numberField.lengths[num.length]||0)+1;
    const nr=num&&resIds.has(num.replace(/\D/g,'')),nv=num&&vouchers.has(num);if(nr)c.numberIsResId++;if(nv)c.numberIsVoucher++;
    const inv=b.match(/<invId>(\d+)<\/invId>/)?.[1],ir=inv&&resInv.has(inv);if(ir)c.invIdInReservation++;
    if(dr||dv||nr||nv||ir)c.anyLink++;
   }
   const resTags=[...new Set([...String(rs.text).matchAll(/<([A-Za-z][A-Za-z0-9]*)[ >]/g)].map(m=>m[1]))].filter(t=>/inv|pay|bill|fact|deposit|advance|price|sum/i.test(t)).sort();
   return {httpPayments:pr.status,httpReservations:rs.status,reservationsInWindow:resBlocks.length,vouchers:vouchers.size,reservationInvoiceIds:resInv.size,reservationMoneyTags:resTags,...c};
  },
  // Owner 2026-11-25 (#9 7161329077/7161371109): which FINANCE and SOURCE facts does a reservation itself carry
  // (all channels: web, phone, manual, OTA)? Reports tag paths, the status code list, partner (channel) counts – a
  // partner name only when it looks like a sales channel, never a person – and the tag set of Hotel.getReservation and
  // the REST reservation detail for up to 3 reservations. Never a guest value, price or note.
  // Owner 12-03 (deposit recognition): which document type each payment of the window is linked to (REST
  // billing/documents: id = invId, invoiceType INV/ADV/PRI/REC/CRE, roomReservationIds), and the XML document type
  // names (getDocuments) for those types. Counts and type labels only – no amount, name, number or id is printed.
  depositDocs:async({from,to})=>{
   const pay=await call('/x1/hotel/getPayments',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><term><from>${from}</from><to>${to}</to></term></request>`});
   const pays=[...String(pay.text).matchAll(/<payment>([\s\S]*?)<\/payment>/g)].map(m=>({inv:m[1].match(/<invId>(\d+)<\/invId>/)?.[1]||null,issued:m[1].match(/<issued>(\d{4}-\d{2}-\d{2})/)?.[1]||null,neg:/<price>-/.test(m[1])}));
   const inWin=pays.filter(p=>p.issued&&p.issued>=from&&p.issued<=to);
   const d=await get(`/rest/billing/documents?filterFrom=${from}T00:00:00&filterTo=${to}T23:59:59&filterDateType=issueDate`);
   const list=Array.isArray(d.json)?d.json:[];const byId=new Map(list.map(x=>[String(x.id),x]));
   const linked={},withRes={},parents={};
   for(const p of inWin){const doc=p.inv?byId.get(p.inv):null;const k=p.inv?(doc?doc.invoiceType:'(document outside window)'):'(no invId)';linked[k]=(linked[k]||0)+1;
    if(doc){withRes[k]=withRes[k]||{yes:0,no:0};withRes[k][Array.isArray(doc.roomReservationIds)&&doc.roomReservationIds.length?'yes':'no']++;
     if(Array.isArray(doc.parentDocumentIds)&&doc.parentDocumentIds.length){const pt=doc.parentDocumentIds.map(i=>byId.get(String(i))?.invoiceType||'?').join('+');parents[k+'<-'+pt]=(parents[k+'<-'+pt]||0)+1;}}}
   const docTypes={};for(const x of list)docTypes[x.invoiceType]=(docTypes[x.invoiceType]||0)+1;
   // Which reservation id roomReservationIds holds: the XML comId or resId (counts only).
   const sr=await call('/x1/hotel/searchReservations',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><term><from>${from}</from><to>2027-12-31</to></term><termType>overlap</termType></request>`});
   const blocks=[...String(sr.text).matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]);
   const comIds=new Set(blocks.map(b=>b.match(/<comId>(\d+)<\/comId>/)?.[1]).filter(Boolean)),resIds=new Set(blocks.map(b=>b.match(/<resId>(\d+)<\/resId>/)?.[1]).filter(Boolean));
   const idMatch={com:0,res:0,neither:0,docs:0};
   for(const x of list.filter(x=>x.invoiceType==='ADV'))for(const id of x.roomReservationIds||[]){idMatch.docs++;const k=String(id);if(comIds.has(k))idMatch.com++;else if(resIds.has(k))idMatch.res++;else idMatch.neither++;}
   return {reservationsRead:blocks.length,advIdMatch:idMatch,paymentsHttp:pay.status,paymentsTotal:pays.length,paymentsInWindow:inWin.length,refundsInWindow:inWin.filter(p=>p.neg).length,documentsHttp:d.status,documentsInWindow:list.length,docTypes,paymentLinkedTo:linked,documentHasReservation:withRes,parentChains:parents};
  },
  reservationFinance:async({from,to})=>{
   const sx=`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><term><from>${from}</from><to>${to}</to></term><termType>overlap</termType></request>`;
   const rs=await call('/x1/hotel/searchReservations',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:sx});
   const blocks=[...String(rs.text).matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]);
   const paths=xmlTagPaths(blocks);
   const statuses={},partners={},types={};
   for(const b of blocks){
    const st=b.match(/<status>([\s\S]*?)<\/status>/)?.[1]||'',sid=st.match(/<statusId>(\d+)/)?.[1]||b.match(/<statusId>(\d+)/)?.[1]||'?';
    statuses[sid]=statuses[sid]||{count:0,name:channelSafe(st.match(/<name>([^<]{0,40})/)?.[1],true)};statuses[sid].count++;
    const pa=b.match(/<partner>([\s\S]*?)<\/partner>/)?.[1];
    const pk=pa===undefined?'(no partner tag)':pa.trim()===''?'(empty)':'#'+(pa.match(/<(?:prpId|prtId|parId|id)>(\d+)/)?.[1]||'?');
    partners[pk]=partners[pk]||{count:0,channelName:pa?channelSafe(pa.match(/<name>([^<]{0,60})/)?.[1]):null,nameWords:pa?String(pa.match(/<name>([^<]{0,60})/)?.[1]||'').trim().split(/\s+/).filter(Boolean).length:null};partners[pk].count++;
    const ty=b.match(/<type>([\s\S]*?)<\/type>/)?.[1];const tk=ty===undefined?'(none)':(ty.match(/<\w*Id>(\d+)/)?.[1]||ty.replace(/<[^>]+>/g,'').trim().slice(0,20)||'(empty)');types[tk]=(types[tk]||0)+1;
   }
   const ids=blocks.map(b=>b.match(/<resId>(\d+)<\/resId>/)?.[1]).filter(Boolean).slice(0,3),detail=[];
   for(const id of ids){
    const gx=`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><resId>${id}</resId></request>`;
    const g=await call('/x1/hotel/getReservation',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:gx});
    const r1=await get('/rest/reservation/'+id),r2=await get('/rest/reservations/'+id);
    const gp=xmlTagPaths([String(g.text)]);
    detail.push({xmlGetReservation:{http:g.status,error:/<error>/.test(g.text)?String(g.text.match(/<message>([^<]{0,160})/)?.[1]||'error'):null,moneyPaths:gp.filter(t=>MONEY.test(t)),pathCount:gp.length},
     restReservation:{http:r1.status,error:r1.error,shape:r1.json?shape(r1.json):null},restReservations:{http:r2.status,error:r2.error,shape:r2.json?shape(r2.json):null}});
   }
   // Read-named XML operations that might hold a reservation's account/payments (get*/search* only): status + money tag paths.
   const ops={};
   for(const op of ['getReservationPayments','getReservationAccount','getAccountItems','searchInvoices','getInvoices','getReservationInvoices']){
    if(!ids[0])break;
    const r=await call('/x1/hotel/'+op,{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><resId>${ids[0]}</resId></request>`});
    const tp=xmlTagPaths([String(r.text)]);ops[op]={http:r.status,error:/<error>/.test(r.text)?String(r.text.match(/<message>([^<]{0,120})/)?.[1]||'error'):null,moneyPaths:tp.filter(t=>MONEY.test(t)),pathCount:tp.length};
   }
   return {http:rs.status,reservations:blocks.length,tagPaths:paths,moneyPaths:paths.filter(t=>MONEY.test(t)),statuses,partners,types,detail,ops};
  },
  // Any other plain REST GET (e.g. a code list): status and SHAPE only.
  get:async path=>{const r=await get(path);return {path,http:r.status,error:r.error,shape:r.json?shape(r.json):null};}
 };
}

export async function run(request,{apiKey,fetchImpl}={}){
 const q=request||{};const reader=previoLiveReader({apiKey,fetchImpl});const out={};
 const probes=Array.isArray(q.probes)?q.probes.slice(0,12):[];
 let adultCategoryId=Number.isSafeInteger(q.adultCategoryId)?q.adultCategoryId:null;
 for(const p of probes){
  try{
   if(p==='calendar'){if(!day(q.arrival)||!day(q.departure))out[p]={skipped:'DATES'};else out[p]=await reader.calendar(q);}
   else if(p==='price'){if(!day(q.arrival)||!day(q.departure))out[p]={skipped:'DATES'};else out[p]=await reader.price({...q,adults:Number(q.adults)||2,adultCategoryId});}
   // Several price calculations in one run (owner 12-03: capacity check of Family, Deluxe, VIP): at most 8 checks,
   // each {cabin,adults}; the same calculation as 'price' (books nothing).
   else if(p==='prices'){if(!day(q.arrival)||!day(q.departure)||!Array.isArray(q.checks))out[p]={skipped:'DATES_OR_CHECKS'};
    else{out[p]=[];for(const c of q.checks.slice(0,8)){const adults=Number(c?.adults);if(!Number.isSafeInteger(adults)||adults<1||adults>12){out[p].push({skipped:'ADULTS'});continue;}
     out[p].push({cabin:c.cabin,adults,...await reader.price({...q,cabin:c.cabin,adults,adultCategoryId})});}}}
   else if(p==='reservations'){if(!day(q.from)||!day(q.to)||q.to<q.from)out[p]={skipped:'DATES'};else out[p]=await reader.reservations(q);}
   else if(p==='paymentsByReservation'){if(!day(q.from)||!day(q.to)||q.to<q.from)out[p]={skipped:'DATES'};else out[p]=await reader.paymentsByReservation(q);}
   else if(p==='paymentLink'){if(!day(q.from)||!day(q.to)||q.to<q.from)out[p]={skipped:'DATES'};else out[p]=await reader.paymentLink(q);}
   else if(p==='depositDocs'){if(!day(q.from)||!day(q.to)||q.to<q.from)out[p]={skipped:'DATES'};else out[p]=await reader.depositDocs(q);}
   else if(p==='reservationFinance'){if(!day(q.from)||!day(q.to)||q.to<q.from)out[p]={skipped:'DATES'};else out[p]=await reader.reservationFinance(q);}
   else if(p==='payments'){if(!day(q.from)||!day(q.to)||q.to<q.from)out[p]={skipped:'DATES'};else out[p]=await reader.payments(q);}
   else if(p.startsWith('get:'))out[p]=await reader.get(p.slice(4));
   else if(['plans','kinds','rooms','guestCategories'].includes(p)){
    out[p]=await reader[p]();
    // The adult category for the price probe, if the list names one.
    if(p==='guestCategories'&&Array.isArray(out[p].categories)&&adultCategoryId===null){
     const a=out[p].categories.find(c=>/feln|adult|erwachs/i.test(String(c.name||'')));const id=a?.guestCategoryId??a?.id??a?.guaId;if(Number.isSafeInteger(id))adultCategoryId=id;}
    // The live answer is {defaultCategoryId, categories:[{guestCategoryId,…}]} (run 47071462901): the default is the adult.
    if(p==='guestCategories'&&adultCategoryId===null&&Number.isSafeInteger(out[p].defaultCategoryId))adultCategoryId=out[p].defaultCategoryId;
   }else out[p]={skipped:'UNKNOWN_PROBE'};
  }catch(e){out[p]={error:e.code||'FAILED'};}
 }
 return out;
}

if(import.meta.url===`file://${process.argv[1]}`){
 let request={};try{request=JSON.parse(process.argv[2]||'{}');}catch{console.log('BAD_REQUEST');process.exit(1);}
 run(request,{apiKey:process.env.PREVIO_LIVE_API_KEY}).then(r=>console.log(JSON.stringify(r,null,1))).catch(e=>{console.log('BLOCKED',e.code||e.message);process.exit(1);});
}
