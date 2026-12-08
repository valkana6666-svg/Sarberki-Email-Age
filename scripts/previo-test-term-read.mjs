// Read-only (Claude, 2026-12-08): Previo TEST 73521 – every reservation in one date range: ids, status, dates, price and
// the system's own SC-… voucher, plus note flags. No write; no guest name, e-mail, phone or note text is printed.
const req=JSON.parse(process.argv[2]||'{}');
if(!/^\d{4}-\d{2}-\d{2}$/.test(req.from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(req.to||'')){console.log('BLOCKED request');process.exit(1);}
const key=process.env.PREVIO_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
const statuses=[1,2,3,4,5,6,7,8].map(id=>`<cosId>${id}</cosId>`).join('');
const body=`<?xml version="1.0"?><request><hotId>73521</hotId><term><from>${req.from}</from><to>${req.to}</to></term><statuses>${statuses}</statuses><limit><offset>0</offset><limit>50</limit></limit></request>`;
const r=await fetch('https://api.previo.app/x1/hotel/searchReservations',{method:'POST',redirect:'error',headers:{Authorization:'ApiKey '+key,'Content-Type':'application/xml',Accept:'application/xml'},body});
const t=await r.text();
console.log('HTTP',r.status,'error:',(t.match(/<message>([^<]{0,160})/)||[])[1]||null);
const blocks=[...t.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]);
console.log('BLOCKS',blocks.length);
const SAFE=/^(?:resId|commId|voucher|statusId|cosId|from|to|dateFrom|dateTo|arrival|departure|created|createdAt|price|priceTotal|currency|objId|objName|obkId|obkName|adults|children|persons|guestCount|optionDate|optionExpiration|expiration)$/i;
for(const b of blocks){
 const leaves=[...b.matchAll(/<([A-Za-z]+)>([^<]{0,60})<\/\1>/g)].filter(m=>SAFE.test(m[1])).map(m=>m[1]+'='+(m[1]==='voucher'&&!/^SC-[0-9A-F]{16}$/.test(m[2])?'(other)':m[2]));
 const note=(b.match(/<note>([\s\S]*?)<\/note>/)||[])[1]||'';
 console.log('RES',[...new Set(leaves)].join(' '),'| note:',JSON.stringify({len:note.length,tub:/D[ÉE]ZSA/i.test(note),tubLines:(note.match(/D[ÉE]ZSA/gi)||[]).length,tubDays:[...new Set(note.match(/\d{4}-\d{2}-\d{2}|\d{2}\.\d{2}\.|március \d+\.?/g)||[])],phone:/telefon/i.test(note),chat:/chatb/i.test(note)}));
}
