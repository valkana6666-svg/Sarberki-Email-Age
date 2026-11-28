// PERM-20261128-TEST-DISCOUNT-LINE (owner 2026-11-28): can the 20% returning-guest discount appear on the Previo folio as
// its OWN line (like the "%" button), set by the system? TEST 73521 only, fictional guests, options kept as test data.
// (A) full-price option + Hotel.addAccountItem with one negative "Kedvezmény 20 % - Szállás" item; read back.
// (B) guest categories (names/ids); if a "Törzsvendég" category exists, one option with that category and NO price,
//     so Previo prices it itself; read back price and folio. Prints item names/amounts/codes only – no guest data.
import {buildReservationXml,buildVoucherSearchXml,voucherFor,parseReservationResponse} from '../shared-core/server-previo-reservation-write.mjs';
import {fetchPublicPriceReference} from '../price-source/public-price-fallback.mjs';
import {createHash} from 'node:crypto';
const key=process.env.PREVIO_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
const HOTEL='73521';
const post=async(p,x)=>{const r=await fetch('https://api.previo.app/x1/hotel/'+p,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:'ApiKey '+key,'Content-Type':'application/xml',Accept:'application/xml'},body:x});return {http:r.status,text:await r.text()};};
const rest=async path=>{const r=await fetch('https://api.previo.app'+path,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'ApiKey '+key,'X-Previo-Hotel-Id':HOTEL,'X-Previo-Language-ID':'2',Accept:'application/json'}});let j=null;try{j=await r.json();}catch{}return {http:r.status,json:j};};
const err=t=>/<error>/.test(t)?((t.match(/<code>([^<]{0,20})/)||[])[1]||'')+' '+((t.match(/<message>([^<]{0,200})/)||[])[1]||'error'):null;
const items=t=>[...t.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>m[1]).map(it=>({name:(it.match(/<name>([^<]{0,90})<\/name>/)||[])[1]||null,count:(it.match(/<count>([^<]{0,12})<\/count>/)||[])[1]||null,price:(it.match(/<price>([^<]{0,20})<\/price>/)||[])[1]||null,taxRate:(it.match(/<taxRate>([^<]{0,8})<\/taxRate>/)||[])[1]||null,segId:(it.match(/<segId>(\d+)<\/segId>/)||[])[1]||null}));
async function ensure({tag,values,contactName,totalHuf,guaId=null,withPrice=true}){
 const caseId='tm-'+createHash('sha256').update('discount-line:'+tag).digest('hex').slice(0,24),voucher=voucherFor({tenantId:'sarberki-test',caseId});
 const find=async()=>[...(await post('searchReservations',buildVoucherSearchXml({hotelId:HOTEL,voucher,arrival:values.arrival,departure:values.departure}))).text.matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]).filter(b=>b.includes(`<voucher>${voucher}</voucher>`)&&!/<statusId>7<\/statusId>/.test(b));
 let list=await find();
 if(!list.length){
  let {xml}=buildReservationXml({tenantId:'sarberki-test',caseId,values,cabin:'deluxe',unit:'14',contactName,contact:{email:'sarberkito@gmail.com',phone:null},totalHuf,optionExpiresUtc:'2026-12-12T20:00:00Z',channel:'email',note:`Kedvezménysor-próba ${tag} (PERM-20261128-TEST-DISCOUNT-LINE)`});
  if(guaId)xml=xml.replace(/<guaId>472221<\/guaId>/g,`<guaId>${guaId}</guaId>`);
  if(!withPrice)xml=xml.replace(/<price>[\s\S]*?<\/price>/,'');
  const t=await post('reservation',xml);const r=parseReservationResponse(t.text);console.log(tag,'CREATE',JSON.stringify({http:t.http,ok:r.ok,error:err(t.text)}));
  list=await find();
 }
 const b=list[0];if(!b){console.log(tag,'NOT FOUND');return null;}
 const resId=b.match(/<resId>(\d+)/)?.[1];
 console.log(tag,'RES',JSON.stringify({resId,voucher,statusId:b.match(/<statusId>(\d+)/)?.[1],price:b.match(/<price>[\s\S]*?<total>([0-9.]+)/)?.[1]??b.match(/<price>([0-9.]+)<\/price>/)?.[1],guaIds:[...new Set([...b.matchAll(/<guaId>(\d+)/g)].map(m=>m[1]))]}));
 return {resId,b};
}
const acc=async(tag,resId)=>{const a=await post('getAccountItems',`<request><hotId>${HOTEL}</hotId><resId>${resId}</resId></request>`.replace(/^/,'<?xml version="1.0"?>'));
 console.log(tag,'ACCOUNT',a.http,err(a.text)||'ok',JSON.stringify(items(a.text)));return {text:a.text,comIds:[...new Set([...a.text.matchAll(/<comId>(\d+)<\/comId>/g)].map(m=>m[1]))]};};

// (A)
const values={arrival:'2027-11-02',departure:'2027-11-05',adults:'2',children:'0',child_ages:''};
const q=fetchPublicPriceReference({arrival:values.arrival,departure:values.departure,cabin:'deluxe',adults:2,children:[]});
console.log('LIST',JSON.stringify({accommodation:q.accommodation,tourismTax:q.tourismTax,total:q.accommodation+q.tourismTax}));
const A=await ensure({tag:'A',values,contactName:'Teszt Kedvezménysor',totalHuf:q.accommodation+q.tourismTax});
if(A){
 const a0=await acc('A',A.resId);
 const comId=A.b.match(/<comId>(\d+)<\/comId>/)?.[1]||a0.comIds[0];console.log('A comId found',!!comId,'from',A.b.match(/<comId>/)?'reservation':'account');
 if(/Kedvezmény 20/.test(a0.text))console.log('A discount line already present – not added again');
 else if(comId){
  const seg=items(a0.text).find(i=>/Szállás|Accommodation|szolgáltatás/i.test(i.name||''))?.segId;
  const disc=Math.round(q.accommodation*0.2);
  const x=`<?xml version="1.0"?><request><hotId>${HOTEL}</hotId><comId>${comId}</comId><currency><code>HUF</code></currency><account><item><name>Kedvezmény 20 % - Szállás</name><count>1</count><price>-${disc}</price><taxRate>5</taxRate>${seg?`<segId>${seg}</segId>`:''}</item></account></request>`;
  const r=await post('addAccountItem',x);console.log('A ADD',r.http,err(r.text)||'ok','segId sent',seg||null,'amount',-disc);
  await acc('A after',A.resId);
 }
}
// (B)
const gc=await rest('/rest/guest-categories');
const cats=Array.isArray(gc.json)?gc.json:(gc.json?.data||gc.json?.items||[]);
console.log('B CATEGORIES',gc.http,JSON.stringify((Array.isArray(cats)?cats:[]).map(c=>({id:c.id??c.guaId,name:c.name??c.title,discount:c.discount??c.accommodationDiscount??null})).slice(0,20)));
const torzs=(Array.isArray(cats)?cats:[]).find(c=>/törzs/i.test(String(c.name??c.title??'')));
if(torzs){
 const B=await ensure({tag:'B',values:{arrival:'2027-11-09',departure:'2027-11-12',adults:'2',children:'0',child_ages:''},contactName:'Teszt Törzskategória',totalHuf:0,guaId:torzs.id??torzs.guaId,withPrice:false});
 if(B)await acc('B',B.resId);
}else console.log('B no Törzsvendég category via API');
