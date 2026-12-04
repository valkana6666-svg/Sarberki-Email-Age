// Server-only. Owner 2026-12-04 („Igen, meg kell csinálni a díjbekérőt a preview-ban.”): the díjbekérő (proforma, PRI)
// is issued by the staff IN PREVIO; the system only finds it and attaches Previo's own PDF to the letter. Read-only:
// REST billing/documents (list) and billing/documents/print?format=3 ({pdf: base64}, run 47344147260). Our system
// never issues or changes a billing document. Same switch as the other billing reads (PREVIO_PAYMENT_HINT=test-only,
// hotel 73521) – no new variable. The document must name one of OUR reservation's room reservations (comId).
const ORIGIN='https://api.previo.app';
const MAX_PDF=8*1024*1024;
const fail=code=>{const e=Error(code);e.code=code;throw e;};
const isDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''));

// Pure: our reservation's room reservation ids (comId) – the reservation itself plus the rooms of the same voucher.
export function reservationRooms(xml,resId){
 const all=[...String(xml||'').matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(([,b])=>({
  resId:(b.match(/<resId>(\d+)<\/resId>/)||[])[1],comId:(b.match(/<comId>(\d+)<\/comId>/)||[])[1],
  voucher:((b.match(/<voucher>([^<]{1,60})<\/voucher>/)||[])[1]||'').trim(),status:Number((b.match(/<statusId>(\d+)<\/statusId>/)||[])[1])}));
 const own=all.find(x=>x.resId===String(resId));
 if(!own||!own.comId||own.status===7)return null;
 const group=own.voucher?all.filter(x=>x.voucher===own.voucher&&x.status!==7&&x.comId):[own];
 return [...new Set(group.map(x=>x.comId))];
}
// Pure: the PRI documents of these rooms, newest first. Only facts the signed-in operator needs to pick the right one.
export function proformasFor(json,rooms){
 const list=Array.isArray(json)?json:Array.isArray(json?.data)?json.data:null;
 if(!list)fail('PREVIO_UNAVAILABLE');
 const set=new Set((rooms||[]).map(String));
 return list.filter(d=>d?.invoiceType==='PRI'&&Number.isSafeInteger(d.id)&&Array.isArray(d.roomReservationIds)&&d.roomReservationIds.some(id=>set.has(String(id))))
  .map(d=>Object.freeze({invId:d.id,number:typeof d.number==='string'?d.number.slice(0,40):String(d.number??'').slice(0,40),
   issued:isDay(String(d.dateIssued||'').slice(0,10))?String(d.dateIssued).slice(0,10):null,
   total:Number.isFinite(Number(d.priceSum))?Math.round(Number(d.priceSum)):null,currencyId:d.currencyId??null}))
  .sort((a,b)=>String(b.issued||'').localeCompare(String(a.issued||''))||b.invId-a.invId);
}
// Pure: Previo's print answer → PDF bytes (must really be a PDF, bounded size).
export function pdfFromPrint(json){
 const s=typeof json?.pdf==='string'?json.pdf:null;
 if(!s||s.length>MAX_PDF*1.4)fail('PROFORMA_PDF_INVALID');
 const bytes=Buffer.from(s,'base64');
 if(bytes.length<100||bytes.length>MAX_PDF||bytes.subarray(0,5).toString('latin1')!=='%PDF-')fail('PROFORMA_PDF_INVALID');
 return bytes;
}
export const proformaFilename=number=>'dijbekero-'+(String(number||'').replace(/[^A-Za-z0-9-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)||'previo')+'.pdf';

export function previoProformaService(env,fetchImpl=globalThis.fetch){
 if(env?.PREVIO_PAYMENT_HINT!=='test-only'||String(env?.PREVIO_HOTEL_ID)!=='73521'||typeof env?.PREVIO_API_KEY!=='string'||env.PREVIO_API_KEY.length<16)return null;
 const H={Authorization:'ApiKey '+env.PREVIO_API_KEY,'X-Previo-Hotel-Id':'73521','X-Previo-Language-ID':'2'};
 const call=async(path,init)=>{let r;
  try{r=await fetchImpl(ORIGIN+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),...init,headers:{...H,...init.headers}});}catch{fail('PREVIO_UNAVAILABLE');}
  return r;};
 async function list({resId,arrival,departure}){
  if(!Number.isSafeInteger(resId)||!isDay(arrival)||!isDay(departure))fail('INVALID_INPUT');
  const s=await call('/x1/hotel/searchReservations',{method:'POST',headers:{'Content-Type':'application/xml',Accept:'application/xml'},
   body:`<?xml version="1.0"?><request><hotId>73521</hotId><term><from>${arrival}</from><to>${departure}</to></term><termType>overlap</termType></request>`});
  const xml=await s.text();
  if(!s.ok||/<error>/.test(xml))fail('PREVIO_UNAVAILABLE');
  const rooms=reservationRooms(xml,resId);if(!rooms)fail('PREVIO_BOOKING_NOT_ACTIVE');
  // Fresh (no cache): the staff may have issued the díjbekérő a minute ago.
  const day=ms=>new Date(ms).toISOString().slice(0,10),t=Date.now();
  const d=await call(`/rest/billing/documents?filterFrom=${day(t-400*86400000)}T00:00:00&filterTo=${day(t+86400000)}T23:59:59&filterDateType=issueDate`,{method:'GET',headers:{Accept:'application/json'}});
  if(!d.ok)fail('PREVIO_UNAVAILABLE');
  let json;try{json=await d.json();}catch{fail('PREVIO_UNAVAILABLE');}
  return proformasFor(json,rooms);
 }
 return Object.freeze({
  list,
  // The chosen document must still belong to this reservation at send time.
  async attachment({invId,...q}){
   const found=(await list(q)).find(x=>x.invId===invId);
   if(!found)fail('PROFORMA_NOT_FOUND');
   const p=await call('/rest/billing/documents/print?invId='+invId+'&format=3',{method:'GET',headers:{Accept:'application/json'}});
   if(!p.ok)fail('PREVIO_UNAVAILABLE');
   let json;try{json=await p.json();}catch{fail('PROFORMA_PDF_INVALID');}
   return Object.freeze({filename:proformaFilename(found.number),bytes:pdfFromPrint(json),invId});
  }
 });
}
