// PERM-20261204-PREVIO-ACCOUNT-ITEM-PROBE (owner 2026-12-04 „Próbáld ki”): ONE 0 Ft item „Próba (API-teszt, 0 Ft)” on
// the fictional TEST booking 118747509 via XML Hotel.addAccountItem, account items read back before and after.
// TEST 73521 only. Prints only codes, item names, prices and counts – no guest data.
const key=process.env.PREVIO_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
const RES='118747509',NAME='Próba (API-teszt, 0 Ft)';
const post=async(m,inner)=>{const r=await fetch('https://api.previo.app/x1/hotel/'+m,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
 headers:{Authorization:'ApiKey '+key,'X-Previo-Hotel-Id':'73521','Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>73521</hotId>${inner}</request>`});return r.text();};
const err=t=>/<error>/.test(t)?{code:(t.match(/<code>([^<]{0,20})/)||[])[1]||null,message:(t.match(/<message>([^<]{0,200})/)||[])[1]||null}:null;
const items=async()=>{const a=await post('getAccountItems',`<resId>${RES}</resId>`);if(err(a))return {error:err(a)};
 return [...a.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>({name:(m[1].match(/<name>([^<]{0,90})<\/name>/)||[])[1]||null,price:(m[1].match(/<price>([0-9.-]+)<\/price>/)||[])[1]||null,count:(m[1].match(/<count>([0-9.]+)<\/count>/)||[])[1]||null}));};
const s=await post('searchReservations','<term><from>2027-10-20</from><to>2027-10-22</to></term><termType>overlap</termType>');
const block=[...s.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]).find(b=>(b.match(/<resId>(\d+)/)||[])[1]===RES);
const comId=block?.match(/<comId>(\d+)<\/comId>/)?.[1];
if(!comId){console.log('BLOCKED reservation not found',JSON.stringify(err(s)));process.exit(1);}
const before=await items();console.log('BEFORE',JSON.stringify(before));
if(Array.isArray(before)&&before.some(i=>i.name===NAME)){console.log('ALREADY_PRESENT – not added again');process.exit(0);}
const t=await post('addAccountItem',`<comId>${comId}</comId><currency><code>HUF</code></currency><account><item><name>${NAME}</name><count>1</count><price>0</price><taxRate>27</taxRate></item></account>`);
console.log('ADD',JSON.stringify(err(t)||{ok:true,tags:[...new Set([...t.matchAll(/<([A-Za-z]+)>/g)].map(m=>m[1]))].join(',')}));
console.log('AFTER',JSON.stringify(await items()));
