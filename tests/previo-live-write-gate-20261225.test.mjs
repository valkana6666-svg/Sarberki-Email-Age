// Owner 2026-12-25 („Igen, kezdd el”): the live Previo (753011) write is PREPARED and OFF. Synthetic only: no network,
// fictional keys and permission ids. The TEST path (73521) must stay exactly as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReservationXml,buildVoucherSearchXml,writePrevioReservation,liveWriteAllowed,LIVE_WRITE_SWITCH_VALUE,WRITE_SWITCH_VALUE}
 from '../shared-core/server-previo-reservation-write.mjs';
import {PREVIO_LIVE_753011,PREVIO_TEST_73521} from '../shared-core/previo-booking-intent.mjs';

const LIVE_PERM='PERM-20270101-LIVE-WRITE';
const LIVE_ENV=Object.freeze({SARBERKI_DEPLOYMENT:'live',PREVIO_LIVE_WRITE:LIVE_WRITE_SWITCH_VALUE,PREVIO_LIVE_WRITE_PERMISSION:LIVE_PERM,
 PREVIO_LIVE_WRITE_API_KEY:'synthetic-live-write-key-0123',PREVIO_API_KEY:'synthetic-test-key-0123456789',PREVIO_LIVE_API_KEY:'synthetic-live-read-key-0123'});
const req=Object.freeze({url:'https://api.previo.app/x1/hotel/reservation',hotelId:'753011',voucher:'SC-0123456789ABCDEF',arrival:'2027-06-15',departure:'2027-06-17',xml:'<request/>'});
const ok=resId=>`<reservations><reservation><resId>${resId}</resId><voucher>SC-0123456789ABCDEF</voucher><term><from>2027-06-15 14:00:00</from><to>2027-06-17 10:00:00</to></term><statusId>1</statusId></reservation></reservations>`;

test('live write lock: every condition is needed; any missing one refuses before a request',async()=>{
 assert.equal(liveWriteAllowed(LIVE_ENV),true);
 const broken=[{SARBERKI_DEPLOYMENT:'test'},{SARBERKI_DEPLOYMENT:undefined},{PREVIO_LIVE_WRITE:'on'},{PREVIO_LIVE_WRITE:WRITE_SWITCH_VALUE},
  {PREVIO_LIVE_WRITE_PERMISSION:'PERM-20270101-T9'},{PREVIO_LIVE_WRITE_PERMISSION:''},{PREVIO_LIVE_WRITE_API_KEY:'short'},
  {PREVIO_LIVE_WRITE_API_KEY:LIVE_ENV.PREVIO_API_KEY},{PREVIO_LIVE_WRITE_API_KEY:LIVE_ENV.PREVIO_LIVE_API_KEY}];
 let calls=0;const fetchImpl=async()=>{calls++;return new Response('');};
 for(const b of broken){
  const env={...LIVE_ENV,...b};assert.equal(liveWriteAllowed(env),false,JSON.stringify(b));
  await assert.rejects(writePrevioReservation({env,permissionId:LIVE_PERM,request:req,fetchImpl}),/SANDBOX_ONLY/);
 }
 // The TEST switch alone never opens the live property.
 await assert.rejects(writePrevioReservation({env:{PREVIO_WRITE_ENABLED:WRITE_SWITCH_VALUE,PREVIO_API_KEY:LIVE_ENV.PREVIO_API_KEY},permissionId:LIVE_PERM,request:req,fetchImpl}),/SANDBOX_ONLY/);
 // The caller's permission must be the recorded live one; the host must be Previo's.
 await assert.rejects(writePrevioReservation({env:LIVE_ENV,permissionId:'PERM-20270101-LIVE-WRITE-X',request:req,fetchImpl}),/OWNER_PERMISSION_REQUIRED/);
 await assert.rejects(writePrevioReservation({env:LIVE_ENV,permissionId:LIVE_PERM,request:{...req,url:'https://evil.example/x1/hotel/reservation'},fetchImpl}),/SANDBOX_ONLY/);
 assert.equal(calls,0);
});

test('live write with every lock: own live write key, search first, read-back; never the TEST key',async()=>{
 const seen=[];let made=false;
 const fetchImpl=async(url,o)=>{seen.push({path:url.split('/x1/')[1],auth:o.headers.Authorization,hot:/<hotId>(\d+)/.exec(o.body)?.[1]});
  if(url.endsWith('/hotel/reservation')){made=true;return new Response(ok(77));}
  return new Response(made?ok(77):'<reservations></reservations>');};
 const r=await writePrevioReservation({env:LIVE_ENV,permissionId:LIVE_PERM,request:req,fetchImpl,readBackPauseMs:0});
 assert.equal(r.created,true);assert.equal(r.readBack,true);assert.equal(r.resId,77);
 assert.deepEqual(seen.map(s=>s.path),['hotel/searchReservations','hotel/reservation','hotel/searchReservations']);
 assert.ok(seen.every(s=>s.auth==='ApiKey '+LIVE_ENV.PREVIO_LIVE_WRITE_API_KEY));
 assert.equal(seen[0].hot,'753011');
});

test('live builder: only the exact verified live property object; unverified guest categories refuse',()=>{
 const base={tenantId:'sarberki-live',caseId:'case-synthetic-1',values:{arrival:'2027-06-15',departure:'2027-06-17',adults:'2',children:'0',child_ages:''},
  cabin:'deluxe',unit:'12',contactName:'Teszt Vendég',totalHuf:100000,optionExpiresUtc:'2027-06-01T10:00:00.000Z'};
 assert.throws(()=>buildReservationXml({...base,property:{...PREVIO_LIVE_753011}}),/SANDBOX_ONLY/,'a copy is not the verified object');
 assert.throws(()=>buildReservationXml({...base,property:{...PREVIO_TEST_73521,hotelId:'753011'}}),/SANDBOX_ONLY/);
 // Verified live ids (run 51797020181); owner 12-26: 3–8 child price (an 8-year-old too), from 9 on "Gyerek 8-18".
 const x=buildReservationXml({...base,values:{...base.values,children:'3',child_ages:'5,8,9'},property:PREVIO_LIVE_753011});
 assert.equal(x.hotelId,'753011');
 for(const part of ['<hotId>753011</hotId>','<obkId>766439</obkId>','<objId>1690397</objId>','<prlId>146385</prlId>','<guaId>255813</guaId>'])assert.ok(x.xml.includes(part),part);
 assert.equal((x.xml.match(/<guaId>254359<\/guaId>/g)||[]).length,2,'5 and 8 years: Gyerek 3-8');
 assert.equal((x.xml.match(/<guaId>255813<\/guaId>/g)||[]).length,1,'9 years: Gyerek 8-18');
 assert.equal((x.xml.match(/<guaId>254357<\/guaId>/g)||[]).length,2);
 assert.match(buildVoucherSearchXml({hotelId:'753011',voucher:req.voucher,arrival:req.arrival,departure:req.departure}),/<hotId>753011<\/hotId>/);
 assert.throws(()=>buildVoucherSearchXml({hotelId:'12345',voucher:req.voucher,arrival:req.arrival,departure:req.departure}),/SANDBOX_ONLY/);
});
