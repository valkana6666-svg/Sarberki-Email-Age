// PERM-20261215-BOOKING-200-LIVE3 (owner 2026-12-15 „Engedélyezem”; #9 7703009151 stage 2): three 48-hour options in
// Previo TEST 73521, one per channel (chat, e-mail chain, phone), through each channel's own understanding and the
// existing pre-fill path; one repeat each (idempotency); read back and compared with the independent expectation of
// scripts/booking-200.mjs. Fictional names, no guest contact. Mode „check”: read back only (after the expiry cancel).
// Prints ids, units, dates, totals and statuses only.
import {createHash} from 'node:crypto';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {requestFacts} from '../sarberki-chatbot-project/chat-request-client.mjs';
import {voiceFacts} from '../shared-core/voice-turn.mjs';
import {threadValues,chatFacts} from '../shared-core/server-email-auto-plan.mjs';
import {buildChatOffer} from '../shared-core/server-chat-offer.mjs';
import {prefillChatBooking} from '../shared-core/server-chat-prefill.mjs';
import {voucherFor,buildVoucherSearchXml} from '../shared-core/server-previo-reservation-write.mjs';
import {previoUnitChecker} from '../shared-core/server-previo-unit-check.mjs';
import {unitsForCabin} from '../shared-core/server-test-mailbox-confirm.mjs';
import {expectedPrice} from './booking-200.mjs';

const key=process.env.PREVIO_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
const PERM='PERM-20261215-BOOKING-200-LIVE3',TENANT='sarberki-test',mode=process.argv[2]||'write';
const env={CHAT_PREVIO_PREFILL:'test-only',VOICE_INTAKE:'test-only',EMAIL_AUTO:'test-only',PREVIO_WRITE_ENABLED:'sandbox-73521-only',
 PREVIO_HOTEL_ID:'73521',PREVIO_WRITE_PERMISSION_ID:PERM,PREVIO_API_KEY:key,PREVIO_READ_API_ENABLED:'sandbox-73521-only'};
const clock=()=>new Date();
const C=[
 {channel:'chat',name:'Teszt Kétszáz Chat',text:['Jó napot! Deluxe faházat szeretnénk 2027. október 20-23, 2 felnőtt.'],want:{cabin:'deluxe',arrival:'2027-10-20',departure:'2027-10-23',adults:2,ages:[]}},
 {channel:'email',name:'Teszt Kétszáz Email',text:['Guten Tag, wir möchten ein Familienhaus vom 20. bis 23. Oktober 2027 für 3 Erwachsene und 1 Kind (6 Jahre) buchen.'],want:{cabin:'family',arrival:'2027-10-20',departure:'2027-10-23',adults:3,ages:[6]}},
 {channel:'phone',name:'Teszt Kétszáz Telefon',text:['Jó napot, a VIP faházat szeretnénk jövő év október huszadikától huszonkettedikéig, két felnőtt.'],want:{cabin:'vip',arrival:'2027-10-20',departure:'2027-10-22',adults:2,ages:[]}}];
const post=async(p,x)=>(await fetch('https://api.previo.app/x1/hotel/'+p,{method:'POST',redirect:'error',headers:{Authorization:'ApiKey '+key,'Content-Type':'application/xml',Accept:'application/xml'},body:x})).text();
const tag=(b,t)=>b.match(new RegExp(`<${t}>([^<]*)</${t}>`))?.[1]??null;
const ROOMS=(await import('../shared-core/previo-booking-intent.mjs')).PREVIO_TEST_73521.rooms,OBJ=Object.fromEntries(Object.entries(ROOMS).map(([u,o])=>[String(o),u]));
let bad=0;
for(const c of C){
 const caseId='tm-'+createHash('sha256').update(PERM+':'+c.channel).digest('hex').slice(0,24),voucher=voucherFor({tenantId:TENANT,caseId});
 const find=async()=>[...(await post('searchReservations',buildVoucherSearchXml({hotelId:'73521',voucher,arrival:c.want.arrival,departure:c.want.departure}))).matchAll(/<reservation>([\s\S]*?)<\/reservation>/g)].map(m=>m[1]).filter(x=>x.includes(`<voucher>${voucher}</voucher>`));
 const out={channel:c.channel,voucher};
 if(mode==='check'){const rows=await find();out.records=rows.map(x=>({resId:tag(x,'resId'),statusId:tag(x,'statusId'),expires:tag(x,'optionExpiration')}));console.log('CHECK',JSON.stringify(out));continue;}
 let facts;
 if(c.channel==='chat'){const s=createChatInquirySession({clock});for(const t of c.text)s.reply(t);facts=requestFacts(s.snapshot());}
 else if(c.channel==='phone')facts=voiceFacts(c.text,{clock}).facts;
 else facts=chatFacts(threadValues(c.text.map(t=>({text:t,at:clock().toISOString()}))));
 const f=c.want,okFacts=facts&&facts.arrival===f.arrival&&facts.departure===f.departure&&facts.adults===f.adults&&JSON.stringify(facts.childAges||[])===JSON.stringify(f.ages)&&facts.cabin===f.cabin;
 out.understood=okFacts?'OK':JSON.stringify(facts);
 if(!okFacts){console.log('RESULT',JSON.stringify(out));bad++;continue;}
 // Offer with a fresh read-only unit check per unit (the same checker the pre-fill uses).
 const check=previoUnitChecker(env,fetch);
 const capacityFn=async({cabin,arrival,departure})=>{let n=0;for(const u of unitsForCabin(cabin)){const r=await check({unit:u,arrival,departure});if(r?.status==='unknown')return {};if(r?.status==='free')n++;}return {freeByCabin:{[cabin]:n}};};
 const offer=await buildChatOffer({facts,language:'hu',capacityFn,alternatives:false,now:()=>clock().toISOString()});
 const expected=expectedPrice(f);out.offer=offer.status;out.offerTotal=offer.total??null;out.expected=expected;
 if(offer.status!=='AVAILABLE'){console.log('RESULT',JSON.stringify(out));bad++;continue;}
 const t0=Date.now();
 const r=await prefillChatBooking({env,tenantId:TENANT,caseId,facts,name:c.name,email:'',phone:'',channel:c.channel,historyFn:null,now:()=>t0});
 const again=await prefillChatBooking({env,tenantId:TENANT,caseId,facts,name:c.name,email:'',phone:'',channel:c.channel,historyFn:null,now:()=>t0});
 const rows=await find(),x=rows[0]||'';
 const expLocal=new Date(t0+48*3600000).toLocaleString('sv-SE',{timeZone:'Europe/Budapest',hour12:false}).slice(0,19);
 Object.assign(out,{prefill:r.status,reason:r.reason||null,repeat:again.status+(again.created===false?'(existing)':''),records:rows.length,resId:tag(x,'resId'),statusId:tag(x,'statusId'),
  unit:OBJ[x.match(/<object>\s*<objId>(\d+)/)?.[1]]||null,from:x.match(/<term>\s*<from>(\d{4}-\d{2}-\d{2})/)?.[1]||null,to:x.match(/<term>[\s\S]*?<to>(\d{4}-\d{2}-\d{2})/)?.[1]||null,
  previoTotal:Number(x.match(/<price>([0-9.]+)<\/price>/)?.[1]??tag(x,'total')??NaN),expires:tag(x,'optionExpiration'),expectedExpires:expLocal});
 const errs=[];
 if(r.status!=='created')errs.push('prefill');if(rows.length!==1)errs.push('records');if(out.statusId!=='1')errs.push('status');
 if(out.from!==f.arrival||out.to!==f.departure)errs.push('dates');if(!unitsForCabin(f.cabin).includes(out.unit))errs.push('unit');
 if(out.offerTotal!==expected)errs.push('offer≠expected');if(out.previoTotal!==expected)errs.push('previo≠expected');
 if(String(out.expires||'').replace('T',' ').slice(0,16)!==expLocal.slice(0,16))errs.push('expiry');
 out.verdict=errs.length?'FAIL '+errs.join(','):'PASS';if(errs.length)bad++;
 console.log('RESULT',JSON.stringify(out));
}
process.exit(bad?1:0);
