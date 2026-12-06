// Owner 2026-12-06 (PERM-20261206-COLLISION-SELF-CANCEL): live re-test of the fix. Two CONCURRENT chat pre-fills (the
// system's real path incl. the new post-write collision check) for VIP 1 on one free stay in Previo TEST 73521.
// Expected: exactly one active option; the other cancelled by the system itself. Then the remaining option is cancelled
// and everything read back. Logs codes, ids, statuses only; the key is never printed.
import {buildStatusXml,buildVoucherSearchXml,reservationsWithVoucher,voucherFor,WRITE_SWITCH_VALUE} from '../shared-core/server-previo-reservation-write.mjs';
import {prefillChatBooking} from '../shared-core/server-chat-prefill.mjs';
import {checkPrevioUnit} from '../shared-core/server-previo-unit-check.mjs';
const PERM='PERM-20261206-COLLISION-SELF-CANCEL',TENANT='sarberki-test';
const key=process.env.PREVIO_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
const H={Authorization:'ApiKey '+key,'Content-Type':'application/xml',Accept:'application/xml'};
const post=async(path,body)=>(await fetch('https://api.previo.app'+path,{method:'POST',redirect:'error',headers:H,body})).text();
const find=async(caseId,a,d)=>{const voucher=voucherFor({tenantId:TENANT,caseId});const t=await post('/x1/hotel/searchReservations',buildVoucherSearchXml({hotelId:'73521',voucher,arrival:a,departure:d}));
 if(/<error>/.test(t))throw Error('SEARCH_FAILED');return reservationsWithVoucher(t,voucher).map(r=>({resId:r.resId,statusId:r.statusId}));};
let stay=null;
for(const [a,d] of [['2027-09-06','2027-09-09'],['2027-09-13','2027-09-16'],['2027-09-20','2027-09-23']]){const c=await checkPrevioUnit({apiKey:key,unit:'1',arrival:a,departure:d});console.log('PRECHECK vip 1',a,d,c.status);if(c.status==='free'){stay={a,d};break;}}
if(!stay){console.log('SKIPPED: no free VIP stay');process.exit(0);}
const env={CHAT_PREVIO_PREFILL:'test-only',PREVIO_WRITE_ENABLED:WRITE_SWITCH_VALUE,PREVIO_WRITE_PERMISSION_ID:PERM,PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:key,PREVIO_READ_API_ENABLED:'sandbox-73521-only'};
const facts={arrival:stay.a,departure:stay.d,adults:2,children:0,childAges:[],cabin:'vip'};
const pricing={quote:{status:'public_reference',cabin:'vip',accommodation:100000,total:100000},decision:null};
const cases=['probe2-b1-20261206','probe2-b2-20261206'];
const rs=await Promise.all(cases.map((c,i)=>prefillChatBooking({env,tenantId:TENANT,caseId:c,facts,name:'Teszt Ütközéspróba C'+(i+1),email:'sarberkito@gmail.com',phone:'',pricing}).catch(e=>({status:'threw',reason:e?.code||'ERROR'}))));
rs.forEach((r,i)=>console.log('RESULT',i+1,JSON.stringify({status:r.status,reason:r.reason??null,unit:r.unit??null,resId:r.resId??null,collisionCancelled:r.collisionCancelled??null,collision:r.collision??null})));
const before=await Promise.all(cases.map(c=>find(c,stay.a,stay.d)));
const activeBefore=before.flat().filter(r=>r.statusId!==7).length;
console.log('PREVIO BEFORE CLEANUP',JSON.stringify(before),'active',activeBefore);
console.log('VERDICT',activeBefore===1&&rs.filter(r=>r.status==='created').length===1?'PASS (one active option, the other cancelled by the system)':'FAIL');
for(const [i,c] of cases.entries())for(const r of before[i].filter(x=>x.statusId!==7)){const t=await post('/x1/hotel/reservation',buildStatusXml({resId:r.resId,status:'cancelled'}).xml);console.log('CLEANUP CANCEL',r.resId,/<error>/.test(t)?'ERROR':'ok');}
const after=await Promise.all(cases.map(c=>find(c,stay.a,stay.d)));
console.log('READBACK',JSON.stringify(after),after.flat().every(r=>r.statusId===7)?'ALL-CANCELLED':'NOT-CANCELLED');
