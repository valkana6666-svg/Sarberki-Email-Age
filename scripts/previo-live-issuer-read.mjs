// READ-ONLY (Claude, PERM-20261128-WORK-BANK-DETAILS ext. 5, owner 2026-11-28): read the property's OWN issuer block
// (supplier: name, address, bank, account, IBAN, SWIFT) from one existing live 753011 document, so it can be copied
// into TEST 73521 settings. Calls: Hotel.searchReservations, Hotel.getDocuments (reads only). The issuer block is
// printed ONLY encrypted to the public key in the request file (RSA-OAEP + AES-256-GCM); the plain log shows tag
// names only. Guest/customer data, document numbers and tax ids are removed before encryption.
import {createCipheriv,publicEncrypt,randomBytes,constants} from 'node:crypto';
import {readFileSync} from 'node:fs';

const DROP=/^(customer|guest|guests|client|buyer|items|item|payments|payment|rows|row)$/i;
const OFFICIAL=/vat|tax|dic|ico|ic_dph|registration|regNo|companyId|identifier|euVat/i;
export function issuerBlock(docXml){
 const m=docXml.match(/<(supplier|issuer|seller|hotel|vendor)>([\s\S]*?)<\/\1>/i);if(!m)return null;
 let x=m[2];
 for(const t of (x.match(/<([A-Za-z_]+)>/g)||[]).map(s=>s.slice(1,-1)))if(DROP.test(t))x=x.replace(new RegExp(`<${t}>[\\s\\S]*?</${t}>`,'g'),'');
 return x.replace(/<([A-Za-z_]+)>[^<]*<\/\1>/g,(all,t)=>OFFICIAL.test(t)?'':all).trim();
}
// Bank fields anywhere in the document, outside customer/guest blocks: element path + value.
const BANK=/bank|iban|swift|bic|account|konto|ucet/i;
export function bankFields(docXml){
 let x=docXml;for(const t of ['customer','guest','guests','client','buyer','payments','payment'])x=x.replace(new RegExp(`<${t}>[\\s\\S]*?</${t}>`,'gi'),'');
 const out=[],stack=[];
 for(const m of x.matchAll(/<(\/?)([A-Za-z_]+)[^>]*>([^<]*)/g)){const [,close,t,v]=m;
  if(close){if(stack.at(-1)===t)stack.pop();continue;}
  if(/\/>/.test(m[0]))continue;
  stack.push(t);
  if(v.trim()&&stack.some(s=>BANK.test(s)))out.push(stack.join('>')+'='+v.trim());
 }
 return out;
}
export function tagNames(x){return [...new Set([...String(x).matchAll(/<([A-Za-z_]+)>/g)].map(m=>m[1]))];}
export function seal(text,pubPem){
 const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv),body=Buffer.concat([c.update(text,'utf8'),c.final()]);
 const wrapped=publicEncrypt({key:pubPem,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},k);
 return [wrapped,iv,c.getAuthTag(),body].map(b=>b.toString('base64')).join('.');
}

if(import.meta.url===`file://${process.argv[1]}`){
 const key=process.env.PREVIO_LIVE_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
 const req=readFileSync('docs/PREVIO-LIVE-ISSUER-REQUEST.md','utf8');
 const pub=req.match(/-----BEGIN PUBLIC KEY-----[\s\S]*?-----END PUBLIC KEY-----/)?.[0];if(!pub){console.log('BLOCKED pubkey');process.exit(1);}
 const HOTEL='753011';
 const call=async(method,inner)=>{const r=await fetch('https://api.previo.app/x1/hotel/'+method,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{Authorization:'ApiKey '+key,'Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId>${inner}</request>`});return {http:r.status,text:await r.text()};};
 const s=await call('searchReservations',`<term><from>2027-05-06</from><to>2027-05-09</to></term><termType>overlap</termType><statuses>${[1,2,3,4,5,6,7,8].map(i=>`<cosId>${i}</cosId>`).join('')}</statuses>`);
 const coms=[...new Set([...s.text.matchAll(/<comId>(\d+)<\/comId>/g)].map(m=>m[1]))].slice(0,8);
 console.log('SEARCH',s.http,'companies',coms.length);
 for(const com of coms){
  const d=await call('getDocuments',`<comId>${com}</comId><term><from>2026-01-01</from><to>2027-12-31</to></term>`);
  const docs=[...d.text.matchAll(/<document>([\s\S]*?)<\/document>/g)].map(m=>m[1]);
  for(const x of docs){const blk=issuerBlock(x);if(!blk){console.log('DOC no issuer block; tags',JSON.stringify(tagNames(x).filter(t=>!/name|mail|phone|address|street|city|zip|number|note|vat|ico|dic|iban|account|swift/i.test(t)).slice(0,40)));continue;}
   const bank=bankFields(x);
   console.log('ISSUER tags',JSON.stringify(tagNames(blk)),'bank paths',JSON.stringify(bank.map(b=>b.split('=')[0])));
   if(!bank.length){console.log('DOC tags (no bank)',JSON.stringify(tagNames(x).filter(t=>!/name|mail|phone|address|street|city|zip|number|note/i.test(t)).slice(0,60)));continue;}
   console.log('SEALED',seal(blk+'\n'+bank.join('\n'),pub));process.exit(0);}
 }
 console.log('NO issuer block found');process.exit(2);
}
