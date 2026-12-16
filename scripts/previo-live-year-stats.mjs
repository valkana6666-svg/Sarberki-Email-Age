// READ-ONLY (Claude, owner 2026-12-16: „éles Previóba kérem a valódi számokat … a tavalyi nettó árbevétel … és a
// tavalyelőttit is”): guest nights and booking revenue per year (2021–2026; owner: „az elmúlt 5 évből”) from Previo 753011. Call: only
// Hotel.searchReservations. Plain log: HTTP codes and counts only. The figures (business data) are printed ONLY
// encrypted to the public key in the request file. Never a name, e-mail, phone, note or document number.
import {createCipheriv,publicEncrypt,randomBytes,constants} from 'node:crypto';import {readFileSync} from 'node:fs';
const key=process.env.PREVIO_LIVE_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
const pub=readFileSync('docs/PREVIO-LIVE-YEAR-STATS-REQUEST.md','utf8').match(/-----BEGIN PUBLIC KEY-----[\s\S]*?-----END PUBLIC KEY-----/)?.[0];if(!pub){console.log('BLOCKED pubkey');process.exit(1);}
const seal=text=>{const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv),body=Buffer.concat([c.update(text,'utf8'),c.final()]);
 return [publicEncrypt({key:pub,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},k),iv,c.getAuthTag(),body].map(b=>b.toString('base64')).join('.');};
const HOTEL='753011',YEARS=[2021,2022,2023,2024,2025,2026];
const call=async inner=>{const r=await fetch('https://api.previo.app/x1/hotel/searchReservations',{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
 headers:{Authorization:'ApiKey '+key,'Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId>${inner}</request>`});return {http:r.status,text:await r.text()};};
const tag=(b,t)=>b.match(new RegExp(`<${t}>([^<]*)</${t}>`))?.[1];
const res=new Map(),shapes=[];const out=[];let sample=null;
for(const y of YEARS)for(let m=1;m<=12;m++){
 const from=`${y}-${String(m).padStart(2,'0')}-01`,to=m===12?`${y+1}-01-01`:`${y}-${String(m+1).padStart(2,'0')}-01`;
 const s=await call(`<term><from>${from}</from><to>${to}</to></term><termType>overlap</termType><statuses>${[1,2,3,6,7,8,9,10].map(i=>`<cosId>${i}</cosId>`).join('')}</statuses><limit><offset>0</offset><limit>1000</limit></limit>`);
 const blocks=[...s.text.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(x=>x[1]);
 if(blocks.length>=1000)console.log('LIMIT HIT',from);console.log('MONTH',from,s.http,blocks.length,(s.text.match(/<message>([^<]{0,100})/)||[])[1]||'');
 for(const b of blocks){const id=tag(b,'resId');if(!id||res.has(id))continue;
  if(shapes.length<3&&/<code>HUF</.test(b)&&/<statusId>9</.test(b))shapes.push(['price','localVisitorTax','discount','currency'].map(t=>(b.match(new RegExp(`<${t}>[\\s\\S]*?</${t}>`))||[''])[0].replace(/\s+/g,'')).join(' '));
  if(!sample)sample=[...new Set([...b.matchAll(/<([A-Za-z]+)>/g)].map(x=>x[1]))].filter(t=>!/name|mail|phone|address|street|city|zip|note|vat|ico|dic|iban|account|voucher/i.test(t)).join(',');
  const price=Number(b.match(/<price>([0-9.]+)<\/price>/)?.[1]??b.match(/<price>[\s\S]*?<total>([0-9.]+)/)?.[1]??NaN);
  res.set(id,{status:b.match(/<status>\s*<statusId>(\d+)/)?.[1]??tag(b,'statusId'),tax:Number(b.match(/<localVisitorTax>[\s\S]*?([0-9.]+)\s*</)?.[1]??NaN),from:b.match(/<term>\s*<from>([^<]{10})/)?.[1],to:b.match(/<term>[\s\S]*?<to>([^<]{10})/)?.[1],
   guests:(b.match(/<guaId>/g)||[]).length,price,currency:b.match(/<code>([A-Z]{3})<\/code>/)?.[1]||'?',partner:/<partner>[\s\S]*?<prpId>\d+/.test(b)});}
}
console.log('RESERVATIONS',res.size);
const firstHuf=[...res.values()].find(r=>r.currency==='HUF');
const DAY=86400000,nights=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/DAY);
const agg={};
for(const r of res.values()){if(!r.from||!r.to)continue;const n=nights(r.from,r.to);if(n<=0)continue;
 for(const y of YEARS){const a=Math.max(Date.parse(r.from),Date.parse(y+'-01-01')),e=Math.min(Date.parse(r.to),Date.parse((y+1)+'-01-01'));const ny=Math.round((e-a)/DAY);if(ny<=0)continue;
  for(let mo=0;mo<12;mo++){const ma=Math.max(a,Date.UTC(y,mo,1)),me=Math.min(e,Date.UTC(y,mo+1,1)),nm=Math.round((me-ma)/DAY);if(nm<=0)continue;
   const k=`${y}|${r.status}`,km=`${y}-${String(mo+1).padStart(2,'0')}|${r.status}`;
   for(const kk of [k,km]){const g=agg[kk]??={bookings:new Set(),nights:0,guestNights:0,price:{},tax:{},priceMissing:0};
    g.bookings.add(r);g.nights+=nm;g.guestNights+=nm*r.guests;if(Number.isFinite(r.price))g.price[r.currency]=(g.price[r.currency]||0)+r.price*nm/n;else g.priceMissing++;if(Number.isFinite(r.tax))g.tax[r.currency]=(g.tax[r.currency]||0)+r.tax*nm/n;}}}}
for(const [k,g] of Object.entries(agg).sort())out.push(`${k} bookings=${g.bookings.size} nights=${g.nights} guestNights=${g.guestNights} price=${JSON.stringify(Object.fromEntries(Object.entries(g.price).map(([c,v])=>[c,Math.round(v)])))} visitorTax=${JSON.stringify(Object.fromEntries(Object.entries(g.tax).map(([c,v])=>[c,Math.round(v)])))} missing=${g.priceMissing}`);
out.push('TAGS '+sample);for(const x of shapes)out.push('SHAPE '+x);
const sealed=seal(out.join('\n'));for(let i=0;i<sealed.length;i+=8000)console.log('SEALED',i/8000,sealed.slice(i,i+8000));
