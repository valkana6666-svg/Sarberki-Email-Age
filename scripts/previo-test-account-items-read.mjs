// Read-only, TEST 73521 only. 12-06 (owner „kezdd az ütközésbiztonsági ellenőrzéssel”): did the timed expiry cancel the
// options left from the 12-02 live series, and which system options (SC-) are active? Prints ids, status, term, room,
// option expiry and the „Chatből” flag only – no guest data.
const key=process.env.PREVIO_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
const post=async(m,inner)=>{const r=await fetch('https://api.previo.app/x1/hotel/'+m,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
 headers:{Authorization:'ApiKey '+key,'X-Previo-Hotel-Id':'73521','Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>73521</hotId>${inner}</request>`});return r.text();};
const statuses=[1,2,3,4,5,6,7,8].map(id=>`<cosId>${id}</cosId>`).join('');
for(const [from,to] of [['2026-12-01','2027-12-31']]){
 const s=await post('searchReservations',`<term><from>${from}</from><to>${to}</to></term><termType>overlap</termType><statuses>${statuses}</statuses><limit><offset>0</offset><limit>500</limit></limit>`);
 if(/<error>/.test(s)){console.log('ERROR',s.match(/<code>(\d+)/)?.[1]);process.exit(1);}
 const rows=[...s.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]).map(b=>({resId:b.match(/<resId>(\d+)/)?.[1],voucher:b.match(/<voucher>([A-Z0-9-]{1,40})</)?.[1]||'',
  status:b.match(/<statusId>(\d+)/)?.[1],from:b.match(/<from>([^<]{10})/)?.[1],to:b.match(/<to>([^<]{10})/)?.[1],obj:b.match(/<objId>(\d+)/)?.[1]||b.match(/<roomId>(\d+)/)?.[1]||null,
  optExp:b.match(/<optionExpiration>([^<]*)</)?.[1]||null,chat:/Chatből/.test(b),changed:b.match(/<(?:changed|modified|updated)[A-Za-z]*>([^<]*)</)?.[1]||null}));
 console.log('TOTAL',rows.length,'SC',rows.filter(r=>r.voucher.startsWith('SC-')).length);
 for(const r of rows.filter(r=>r.voucher.startsWith('SC-')).sort((a,b)=>String(a.from).localeCompare(String(b.from))))console.log('SC',JSON.stringify(r));
}
