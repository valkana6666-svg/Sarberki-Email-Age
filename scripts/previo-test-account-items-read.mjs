// Read-only (owner 2026-12-04 „kezdd a százalék gombbal”): how Previo stores a „%” button discount line. TEST 73521,
// account items of the bookings overlapping the given windows; prints item fields (name, price, count, taxRate, segId,
// ids) only – no guest data.
const key=process.env.PREVIO_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
const post=async(m,inner)=>{const r=await fetch('https://api.previo.app/x1/hotel/'+m,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
 headers:{Authorization:'ApiKey '+key,'X-Previo-Hotel-Id':'73521','Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>73521</hotId>${inner}</request>`});return r.text();};
for(const [from,to] of [['2027-03-10','2027-03-15'],['2027-10-20','2027-10-22']]){
 const s=await post('searchReservations',`<term><from>${from}</from><to>${to}</to></term><termType>overlap</termType>`);
 for(const b of [...s.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1])){
  const resId=b.match(/<resId>(\d+)/)?.[1],voucher=b.match(/<voucher>([A-Z0-9-]{1,40})</)?.[1]||null;if(!/^SC-/.test(voucher||''))continue;
  const a=await post('getAccountItems',`<resId>${resId}</resId>`);
  console.log('RES',resId,voucher,'status',b.match(/<statusId>(\d+)/)?.[1],'price',b.match(/<price>([0-9.]+)<\/price>/)?.[1]);
  for(const it of [...a.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>m[1]))console.log(' ITEM',it.replace(/\s+/g,' ').replace(/<(email|phone|firstname|lastname|guestName)>[^<]*<\/\1>/g,'').slice(0,600));
 }
}
