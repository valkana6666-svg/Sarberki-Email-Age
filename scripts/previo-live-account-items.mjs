// READ-ONLY (Claude, owner 2026-12-16: „Nézd meg, van-e benne dézsa, és akkor add hozzá”): the account items (guest
// bill lines: accommodation, tourism tax, hot tub, other services, discounts) of every non-cancelled reservation in
// Previo 753011, 2021–2026, summed per year, item name, item type and VAT rate. Calls: Hotel.searchReservations and
// Hotel.getAccountItems (reads only). Plain log: HTTP codes and counts only; the figures ONLY encrypted to the public
// key in the request file. Item names are product names; no guest name, e-mail, phone, note or document number is read.
import {createCipheriv,publicEncrypt,randomBytes,constants} from 'node:crypto';import {readFileSync} from 'node:fs';
const key=process.env.PREVIO_LIVE_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
const pub=readFileSync('docs/PREVIO-LIVE-ACCOUNT-ITEMS-REQUEST.md','utf8').match(/-----BEGIN PUBLIC KEY-----[\s\S]*?-----END PUBLIC KEY-----/)?.[0];if(!pub){console.log('BLOCKED pubkey');process.exit(1);}
const seal=text=>{const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv),body=Buffer.concat([c.update(text,'utf8'),c.final()]);
 return [publicEncrypt({key:pub,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},k),iv,c.getAuthTag(),body].map(b=>b.toString('base64')).join('.');};
const HOTEL='753011',YEARS=[2021,2022,2023,2024,2025,2026],OK=new Set(['1','2','3','9','10']);
const call=async(method,inner)=>{for(let t=0;t<3;t++){try{const r=await fetch('https://api.previo.app/x1/hotel/'+method,{method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),
 headers:{Authorization:'ApiKey '+key,'Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId>${inner}</request>`});return {http:r.status,text:await r.text()};}catch(e){if(t===2)return {http:0,text:String(e)};}}};
const res=new Map();
for(const y of YEARS)for(let m=1;m<=12;m++){
 const from=`${y}-${String(m).padStart(2,'0')}-01`,to=m===12?`${y+1}-01-01`:`${y}-${String(m+1).padStart(2,'0')}-01`;
 const s=await call('searchReservations',`<term><from>${from}</from><to>${to}</to></term><termType>overlap</termType><statuses>${[...OK].map(i=>`<cosId>${i}</cosId>`).join('')}</statuses><limit><offset>0</offset><limit>1000</limit></limit>`);
 for(const b of [...s.text.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(x=>x[1])){const id=b.match(/<resId>(\d+)/)?.[1];if(!id||res.has(id))continue;
  const st=b.match(/<status>\s*<statusId>(\d+)/)?.[1];if(!OK.has(st))continue;
  res.set(id,{from:b.match(/<term>\s*<from>([^<]{10})/)?.[1],to:b.match(/<term>[\s\S]*?<to>([^<]{10})/)?.[1],price:Number(b.match(/<price>([0-9.]+)<\/price>/)?.[1]??NaN),cur:b.match(/<code>([A-Z]{3})<\/code>/)?.[1]||'?',coms:[...new Set([...b.matchAll(/<comId>(\d+)<\/comId>/g)].map(x=>x[1]))]});}
}
console.log('RESERVATIONS',res.size);
const DAY=86400000,share=(r,y)=>{const n=Math.round((Date.parse(r.to)-Date.parse(r.from))/DAY);if(!(n>0))return 0;const a=Math.max(Date.parse(r.from),Date.parse(y+'-01-01')),e=Math.min(Date.parse(r.to),Date.parse((y+1)+'-01-01'));return Math.max(0,Math.round((e-a)/DAY))/n;};
const comToRes=new Map();for(const [id,r] of res)for(const c of r.coms)comToRes.set(c,id);
const coms=[...comToRes.keys()];let calls=0,errors=0,accounts=0,items=0;const agg={},names={},check={};const seenAcc=new Set();
const tag=(b,t)=>b.match(new RegExp(`<${t}>([^<]*)</${t}>`))?.[1];
for(let i=0;i<coms.length;i+=40){const part=coms.slice(i,i+40);calls++;
 const a=await call('getAccountItems',`<comIds>${part.map(c=>`<comId>${c}</comId>`).join('')}</comIds>`);if(a.http!==200||/<error>/.test(a.text)){errors++;if(errors<4)console.log('ERR',a.http,(a.text.match(/<message>([^<]{0,120})/)||[])[1]||'');continue;}
 for(const acc of [...a.text.matchAll(/<accounts>([\s\S]*?)<\/accounts>/g)].map(x=>x[1])){const com=tag(acc,'comId');const rid=comToRes.get(com)||tag(acc,'resId');const r=res.get(rid);if(!r)continue;
  const k0=com+'|'+rid;if(seenAcc.has(k0))continue;seenAcc.add(k0);accounts++;
  for(const ga of [...acc.matchAll(/<groupAccount>([\s\S]*?)<\/groupAccount>/g)].map(x=>x[1])){const cur=ga.match(/<currency>[\s\S]*?<code>([A-Z]{3})<\/code>/)?.[1]||'?';
   for(const it of [...ga.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(x=>x[1])){items++;
    const name=(it.match(/<name>([^<]*)<\/name>/)?.[1]||'').trim().slice(0,60),price=Number(tag(it,'price')),count=Number(tag(it,'count')||1),type=tag(it,'itemType'),vat=it.match(/<vat>[\s\S]*?<rate>([0-9.]+)<\/rate>/)?.[1]??'?';
    if(!Number.isFinite(price))continue;
    for(const y of YEARS){const s=share(r,y);if(!s)continue;
     const k=`${y}|type${type}|vat${vat}|${cur}`;const g=agg[k]??={pxc:0,p:0,n:0};g.pxc+=price*count*s;g.p+=price*s;g.n++;
     const kn=`${y}|${cur}|type${type}|vat${vat}|${name.toLowerCase()}`;const h=names[kn]??={pxc:0,n:0};h.pxc+=price*count*s;h.n++;}}}}
 if(calls%20===0)console.log('PROGRESS',calls,accounts,items,errors);
}
// reference: the reservation prices of the same reservations (to see whether account items include the booking price)
for(const r of res.values())for(const y of YEARS){const s=share(r,y);if(s&&Number.isFinite(r.price)){const k=`${y}|${r.cur}`;check[k]=(check[k]||0)+r.price*s;}}
console.log('DONE calls',calls,'errors',errors,'accounts',accounts,'items',items);
const out=[];for(const [k,g] of Object.entries(agg).sort())out.push(`AGG ${k} sumPriceXCount=${Math.round(g.pxc)} sumPrice=${Math.round(g.p)} lines=${g.n}`);
for(const [k,v] of Object.entries(check).sort())out.push(`RESPRICE ${k} ${Math.round(v)}`);
for(const [k,h] of Object.entries(names).sort((a,b)=>a[0].localeCompare(b[0]))){if(h.n>=1)out.push(`NAME ${k} sum=${Math.round(h.pxc)} lines=${h.n}`);}
const sealed=seal(out.join('\n'));for(let i=0;i<sealed.length;i+=8000)console.log('SEALED',i/8000,sealed.slice(i,i+8000));
