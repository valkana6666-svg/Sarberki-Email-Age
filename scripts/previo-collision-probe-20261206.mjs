// Owner 2026-12-06 (PERM-20261206-COLLISION-PROBE): „Mindkettőt engedélyezem, próbáld ki a TEST-ben.” Previo TEST 73521
// only, fictional data, every created reservation is cancelled at once and read back.
//  A) one option write on an OCCUPIED unit (Deluxe 11, 2027-10-12→19, occupied by 118667351): Previo must refuse
//     (expected error 1001 → UNIT_TAKEN). If Previo accepts it, that is a critical finding: cancel + read back.
//  B) two CONCURRENT chat pre-fills (the system's real path: fresh unit check → createOption → UNIT_TAKEN fallback) for
//     VIP (single unit '1') on the same free stay: exactly one option may be created; the other must end without one.
// Logs only codes, reservation ids, statuses. The key comes from the workflow secret and is never printed.
import {buildReservationXml,writePrevioReservation,buildStatusXml,buildVoucherSearchXml,reservationsWithVoucher,voucherFor,WRITE_SWITCH_VALUE} from '../shared-core/server-previo-reservation-write.mjs';
import {prefillChatBooking} from '../shared-core/server-chat-prefill.mjs';
import {checkPrevioUnit} from '../shared-core/server-previo-unit-check.mjs';

const PERM='PERM-20261206-COLLISION-PROBE',TENANT='sarberki-test';
const key=process.env.PREVIO_API_KEY;if(!key||key.length<16){console.log('BLOCKED key');process.exit(1);}
const H={Authorization:'ApiKey '+key,'Content-Type':'application/xml',Accept:'application/xml'};
const post=async(path,body)=>{const r=await fetch('https://api.previo.app'+path,{method:'POST',redirect:'error',headers:H,body});return r.text();};
const find=async(caseId,arrival,departure)=>{const voucher=voucherFor({tenantId:TENANT,caseId});
 const t=await post('/x1/hotel/searchReservations',buildVoucherSearchXml({hotelId:'73521',voucher,arrival,departure}));
 if(/<error>/.test(t))throw Error('SEARCH_FAILED');return reservationsWithVoucher(t,voucher).map(r=>({resId:r.resId,statusId:r.statusId}));};
let critical=false;
async function cancelAll(label,caseId,arrival,departure){
 const found=await find(caseId,arrival,departure);
 for(const r of found.filter(x=>x.statusId!==7)){
  const t=await post('/x1/hotel/reservation',buildStatusXml({resId:r.resId,status:'cancelled'}).xml);
  console.log(label,'CANCEL',r.resId,/<error>/.test(t)?'ERROR':'ok');
 }
 const back=await find(caseId,arrival,departure);
 const ok=back.every(x=>x.statusId===7);
 console.log(label,'READBACK',JSON.stringify(back),ok?'ALL-CANCELLED':'NOT-CANCELLED');
 if(!ok)critical=true;
 return found;
}

// ---- A ----
{
 const arrival='2027-10-12',departure='2027-10-19',caseId='probe-a-20261206';
 const pre=await checkPrevioUnit({apiKey:key,unit:'11',arrival,departure});
 console.log('A PRECHECK unit 11',pre.status);
 const request=buildReservationXml({tenantId:TENANT,caseId,values:{arrival,departure,adults:'2',children:'0',child_ages:''},cabin:'deluxe',unit:'11',
  contactName:'Teszt Ütközéspróba A',totalHuf:100000,optionExpiresUtc:new Date(Date.now()+2*3600000).toISOString(),channel:'chat',note:'Ütközéspróba A. Azonnal lemondandó.'});
 let res;
 try{const r=await writePrevioReservation({env:{PREVIO_WRITE_ENABLED:WRITE_SWITCH_VALUE,PREVIO_API_KEY:key},permissionId:PERM,request});
  res={created:r.created,resId:r.resId,statusId:r.statusId};}
 catch(e){res={error:e?.code||'ERROR',previoCode:e?.previoCode??null};}
 console.log('A RESULT',JSON.stringify(res));
 console.log('A VERDICT',res.error==='UNIT_TAKEN'?'PASS (Previo refused, 1001 → UNIT_TAKEN)':res.error?'REFUSED-OTHER-CODE':'CRITICAL: Previo accepted a write on an occupied unit');
 const found=await cancelAll('A',caseId,arrival,departure);
 if(found.length)critical=true;
}

// ---- B ----
{
 const candidates=[['2027-09-06','2027-09-09'],['2027-09-13','2027-09-16'],['2027-09-20','2027-09-23'],['2027-10-04','2027-10-07'],['2027-11-15','2027-11-18']];
 let stay=null;
 for(const [arrival,departure] of candidates){const c=await checkPrevioUnit({apiKey:key,unit:'1',arrival,departure});console.log('B PRECHECK vip 1',arrival,departure,c.status);if(c.status==='free'){stay={arrival,departure};break;}}
 if(!stay){console.log('B SKIPPED: no free VIP stay among candidates');}
 else{
  const env={CHAT_PREVIO_PREFILL:'test-only',PREVIO_WRITE_ENABLED:WRITE_SWITCH_VALUE,PREVIO_WRITE_PERMISSION_ID:PERM,PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:key,PREVIO_READ_API_ENABLED:'sandbox-73521-only'};
  const pricing={quote:{status:'public_reference',cabin:'vip',accommodation:100000,total:100000},decision:null};
  const facts={arrival:stay.arrival,departure:stay.departure,adults:2,children:0,childAges:[],cabin:'vip'};
  const one=(caseId,name)=>prefillChatBooking({env,tenantId:TENANT,caseId,facts,name,email:'sarberkito@gmail.com',phone:'',pricing})
   .catch(e=>({status:'threw',reason:e?.code||'ERROR'}));
  const [r1,r2]=await Promise.all([one('probe-b1-20261206','Teszt Ütközéspróba B1'),one('probe-b2-20261206','Teszt Ütközéspróba B2')]);
  console.log('B RESULT 1',JSON.stringify({status:r1.status,reason:r1.reason??null,unit:r1.unit??null,resId:r1.resId??null}));
  console.log('B RESULT 2',JSON.stringify({status:r2.status,reason:r2.reason??null,unit:r2.unit??null,resId:r2.resId??null}));
  const created=[r1,r2].filter(r=>r.status==='created').length;
  console.log('B VERDICT',created===1?'PASS (exactly one option, the other refused)':created===2?'CRITICAL: two options on one unit':'NO-OPTION (none created)');
  const f1=await cancelAll('B1','probe-b1-20261206',stay.arrival,stay.departure);
  const f2=await cancelAll('B2','probe-b2-20261206',stay.arrival,stay.departure);
  console.log('B PREVIO RECORDS',f1.length+f2.length);
  if(f1.length+f2.length>1)critical=true;
 }
}
console.log(critical?'OVERALL: CRITICAL – see above':'OVERALL: no collision');
