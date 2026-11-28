// READ-ONLY (Claude, PERM-20261128-WORK-BANK-DETAILS ext. 6, owner 2026-11-28 „Nézz meg egy másik számlát”):
// find the PROPERTY's own block on existing live 753011 documents. Lesson of 11-28: the <supplier> block can be a
// guest, so a block is taken ONLY if its own <name> contains "Sárberki"; anything else is never output. Plain log:
// per document, block tag names and a yes/no flag. The selected block (tax/registration ids removed) and the bank
// fields directly inside it are printed only encrypted to the request's public key.
import {createCipheriv,publicEncrypt,randomBytes,constants} from 'node:crypto';
import {readFileSync} from 'node:fs';
const OFFICIAL=/vat|tax|dic|ico|registration|regNo|companyId|identifier/i;
const OWN=/s[áa]rberki/i;
export function topBlocks(docXml){
 const out=[];const re=/<([A-Za-z_]+)>([\s\S]*?)<\/\1>/g;let m;
 while((m=re.exec(docXml)))if(/<[A-Za-z_]+>/.test(m[2]))out.push({tag:m[1],body:m[2]});
 return out;
}
export function ownBlock(docXml){
 for(const b of topBlocks(docXml)){const n=(b.body.match(/<name>([^<]*)<\/name>/)||[])[1]||'';if(OWN.test(n))return b;}
 return null;
}
export function clean(body){return body.replace(/<([A-Za-z_]+)>[^<]*<\/\1>/g,(all,t)=>OFFICIAL.test(t)?'':all).trim();}
export function seal(text,pubPem){
 const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv),body=Buffer.concat([c.update(text,'utf8'),c.final()]);
 const wrapped=publicEncrypt({key:pubPem,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},k);
 return [wrapped,iv,c.getAuthTag(),body].map(b=>b.toString('base64')).join('.');
}
if(import.meta.url===`file://${process.argv[1]}`){
 const key=process.env.PREVIO_LIVE_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
 const pub=readFileSync('docs/PREVIO-LIVE-HOTEL-BLOCK-REQUEST.md','utf8').match(/-----BEGIN PUBLIC KEY-----[\s\S]*?-----END PUBLIC KEY-----/)?.[0];if(!pub){console.log('BLOCKED pubkey');process.exit(1);}
 const call=async(method,inner)=>{const r=await fetch('https://api.previo.app/x1/hotel/'+method,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{Authorization:'ApiKey '+key,'Content-Type':'application/xml',Accept:'application/xml'},body:`<?xml version="1.0"?><request><hotId>753011</hotId>${inner}</request>`});return {http:r.status,text:await r.text()};};
 const s=await call('searchReservations',`<term><from>2026-06-01</from><to>2027-06-30</to></term><termType>overlap</termType><statuses>${[1,2,3,4,5,6,7,8,9].map(i=>`<cosId>${i}</cosId>`).join('')}</statuses>`);
 const coms=[...new Set([...s.text.matchAll(/<comId>(\d+)<\/comId>/g)].map(m=>m[1]))].slice(0,12);
 console.log('SEARCH',s.http,'companies',coms.length);let n=0;
 for(const com of coms){
  const d=await call('getDocuments',`<comId>${com}</comId><term><from>2026-01-01</from><to>2027-12-31</to></term>`);
  for(const x of [...d.text.matchAll(/<document>([\s\S]*?)<\/document>/g)].map(m=>m[1])){n++;
   const blocks=topBlocks(x).map(b=>b.tag),own=ownBlock(x);
   console.log('DOC',n,'blocks',JSON.stringify(blocks),'own name block:',own?own.tag:'none');
   if(own){console.log('SEALED',seal(clean(own.body),pub));process.exit(0);}
   if(n>=15){console.log('STOP 15 documents, none with own name');process.exit(2);}
  }
 }
 console.log('NO own block found');process.exit(2);
}
