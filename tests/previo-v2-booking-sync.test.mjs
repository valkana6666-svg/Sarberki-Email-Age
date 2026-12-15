import test from 'node:test';
import assert from 'node:assert/strict';
import {previoBookingWriter,V2_REFERENCE} from '../shared-core/server-previo-booking-sync.mjs';
import {confirmTestMailboxBooking,markTestMailboxDepositReceived,cancelTestMailboxBooking} from '../shared-core/server-test-mailbox-confirm.mjs';

// Synthetic only: fictional key, case and Previo answers; fetch is injected, nothing leaves the process.
const ENV={PREVIO_WRITE_ENABLED:'sandbox-73521-only',PREVIO_HOTEL_ID:'73521',PREVIO_WRITE_PERMISSION_ID:'PERM-20261111-V2-UI',PREVIO_API_KEY:'synthetic-previo-key-0123456789'};
const KEY='e5'.repeat(32);
const ok=(resId,voucher,status=1)=>`<reservations><reservation><comId>9${resId}</comId><resId>${resId}</resId><voucher>${voucher}</voucher><status><statusId>${status}</statusId></status></reservation></reservations>`;
// Stateful by default (owner 2026-12-02: success only after a fresh read-back): once an option is created, the
// voucher search returns it.
function previo({create='ok',search}={}){
 const calls=[];let created=null;
 const fetchImpl=async(url,o)=>{const path=new URL(url).pathname,body=String(o.body);calls.push({path,body});
  // Like Previo, a search answer carries each reservation's term (here: the searched one, unless the test gives its own).
  if(path.endsWith('/searchReservations')){const t=body.match(/<term><from>([^<]+)<\/from><to>([^<]+)<\/to>/),text=String(typeof search==='function'?search(calls):search??(created?ok(5001,created):'<reservations/>'));
   return new Response(t&&!text.includes('<term>')?text.replaceAll('<reservation>',`<reservation><term><from>${t[1]} 14:00:00</from><to>${t[2]} 10:00:00</to></term>`):text);}
  if(path.endsWith('/reservation')){
   if(body.includes('<gCosId>'))return new Response(ok(5001,'X',Number(body.match(/<gCosId>(\d+)/)[1])));
   if(create==='timeout')throw Object.assign(Error('t'),{name:'TimeoutError'});
   created=body.match(/<voucher>([^<]+)/)[1];return new Response(ok(5001,created));}
  throw Error('unexpected '+path);};
 return {calls,fetchImpl};
}
const record=()=>({tenantId:'sarberki-test',caseId:'tm-1a2b3c4d5e6f7a8b',revision:3,data:{state:{values:{arrival:'2027-06-15',departure:'2027-06-17',adults:'2',children:'0',unit:'Deluxe',language:'hu',name:'Teszt Elek'}},drafts:[],messages:[]}});
function db({saveResult='ok'}={}){const rpc=[];return {rpc,transport:async(path,o={})=>{
 if(path.startsWith('/rest/v1/sc_cases'))return [];
 rpc.push({path,body:o.body});
 if(saveResult==='throw')throw Object.assign(Error('DB'),{code:'DB'});
 if(saveResult==='null')return null;
 return {case_id:o.body.p_case,revision:4,data:{booking:{status:'finalized'}}};}};}

test('writer exists only with the switch, 73521, a permission id and a key',()=>{
 assert.equal(previoBookingWriter({},fetch),null);
 assert.equal(previoBookingWriter({...ENV,PREVIO_HOTEL_ID:'753011'},fetch),null);
 assert.equal(previoBookingWriter({...ENV,PREVIO_WRITE_PERMISSION_ID:'yes'},fetch),null);
 assert.equal(previoBookingWriter({...ENV,PREVIO_API_KEY:''},fetch),null);
 assert.equal(typeof previoBookingWriter(ENV,fetch).createOption,'function');
});

test('V2 finalize: search, create the option on the chosen unit, save "V2-<resId>", operator note; no guest contact data sent',async()=>{
 const p=previo(),d=db();
 const r=await confirmTestMailboxBooking({record:record(),previoAuto:true,previoWriter:previoBookingWriter(ENV,p.fetchImpl,{pauseMs:0}),unit:'12',attestationKey:KEY,transport:d.transport});
 assert.deepEqual(p.calls.map(c=>c.path),['/x1/hotel/searchReservations','/x1/hotel/reservation','/x1/hotel/searchReservations']);
 const xml=p.calls[1].body;
 assert.match(xml,/<objId>2392199<\/objId>/);assert.match(xml,/<cosId>1<\/cosId>/);assert.match(xml,/<name>Teszt Elek<\/name>/);assert.match(xml,/<total>128200<\/total>/); // owner screenshot 2026-11-27: Previo takes the GROSS price (126 000 stay + 2 200 IFA) and carves the IFA out
 assert.doesNotMatch(xml,/<email>|<phone>/);
 const saved=d.rpc[0].body;
 assert.equal(saved.p_booking.previoReference,'V2-5001');assert.match(saved.p_booking.previoReference,V2_REFERENCE);
 assert.match(saved.p_draft.operatorReviewText,/Previo \(V2, automatikus\): opció létrehozva .* azonosító 5001, egység 12/);
 assert.doesNotMatch(saved.p_draft.text,/5001|V2-|Previo/,'nothing internal in the guest letter');
 assert.match(saved.p_draft.text,/Foglalási szám: SC-[0-9A-F]{16}/,'the Previo voucher number is shown to the guest');
 assert.equal(saved.p_draft.text.match(/SC-[0-9A-F]{16}/)[0],xml.match(/<voucher>([^<]+)/)[1],'same number as sent to Previo');
 assert.equal(r.previo.resId,5001);
});

test('V2 finalize without the writer refuses; V1 manual path unchanged',async()=>{
 await assert.rejects(confirmTestMailboxBooking({record:record(),previoAuto:true,unit:'12',attestationKey:KEY,transport:db().transport}),/PREVIO_WRITE_DISABLED/);
 const d=db();await confirmTestMailboxBooking({record:record(),previoRecorded:true,previoReference:'P-1',unit:'12',attestationKey:KEY,transport:d.transport});
 assert.equal(d.rpc[0].body.p_booking.previoReference,'P-1');
});

test('our save fails or conflicts after the Previo create -> the new option is cancelled (no orphan)',async()=>{
 for(const saveResult of ['throw','null']){
  const p=previo(),d=db({saveResult});
  const run=confirmTestMailboxBooking({record:record(),previoAuto:true,previoWriter:previoBookingWriter(ENV,p.fetchImpl,{pauseMs:0}),unit:'12',attestationKey:KEY,transport:d.transport});
  if(saveResult==='throw')await assert.rejects(run,/DB/);else assert.equal((await run).saved,null);
  assert.match(p.calls.at(-1).body,/<resId>5001<\/resId><gCosId>7<\/gCosId>/,saveResult);
 }
});

test('slow create: re-read by voucher; found -> continue, not found -> PREVIO_WRITE_UNCERTAIN (never re-sent)',async()=>{
 const voucherSearch=calls=>{const v=calls.find(c=>c.path.endsWith('/reservation'))?.body.match(/<voucher>([^<]+)/)?.[1];return v?ok(5002,v):'<reservations/>';};
 const p1=previo({create:'timeout',search:voucherSearch});
 const w=previoBookingWriter(ENV,p1.fetchImpl,{pauseMs:0});
 const r=await w.createOption({tenantId:'t',caseId:'c',values:{arrival:'2027-06-15',departure:'2027-06-17',adults:'2',children:'0'},cabin:'deluxe',unit:'12',contactName:'X',totalHuf:128200,optionExpiresUtc:'2027-01-01T00:00:00Z'});
 assert.equal(r.resId,5002);assert.equal(p1.calls.filter(c=>c.path.endsWith('/reservation')).length,1,'create sent once');
 const p2=previo({create:'timeout'});
 await assert.rejects(previoBookingWriter(ENV,p2.fetchImpl,{pauseMs:0}).createOption({tenantId:'t',caseId:'c',values:{arrival:'2027-06-15',departure:'2027-06-17',adults:'2',children:'0'},cabin:'deluxe',unit:'12',contactName:'X',totalHuf:128200,optionExpiresUtc:'2027-01-01T00:00:00Z'}),/PREVIO_WRITE_UNCERTAIN/);
 assert.equal(p2.calls.filter(c=>c.path.endsWith('/reservation')).length,1);
});

test('an existing cancelled Previo record for the case is not reused',async()=>{
 const voucherSearch=calls=>{const v=calls[0].body.match(/<fulltext>([^<]+)/)[1];return ok(5003,v,7);};
 const p=previo({search:voucherSearch});
 await assert.rejects(previoBookingWriter(ENV,p.fetchImpl,{pauseMs:0}).createOption({tenantId:'t',caseId:'c',values:{arrival:'2027-06-15',departure:'2027-06-17',adults:'2',children:'0'},cabin:'deluxe',unit:'12',contactName:'X',totalHuf:128200,optionExpiresUtc:'2027-01-01T00:00:00Z'}),/PREVIO_BOOKING_NOT_ACTIVE/);
 assert.equal(p.calls.filter(c=>c.path.endsWith('/reservation')).length,0);
});

test('deposit received on a V2 booking -> Previo confirmed (2); a manual V1 reference -> no Previo call',async()=>{
 const rec=r=>({tenantId:'sarberki-test',caseId:'tm-1a2b3c4d5e6f7a8b',revision:4,data:{booking:{status:'finalized',previo:{reference:r}}}});
 const transport=async(_,o)=>({case_id:o.body.p_case,revision:5});
 const p=previo();
 const r=await markTestMailboxDepositReceived({record:rec('V2-5001'),receivedOn:'2026-11-11',depositConfirmed:true,transport,previoWriter:previoBookingWriter(ENV,p.fetchImpl)});
 assert.equal(r.previoSync,'confirmed');assert.match(p.calls[0].body,/<resId>5001<\/resId><gCosId>2<\/gCosId>/);
 const p2=previo();
 const r2=await markTestMailboxDepositReceived({record:rec('P-1'),receivedOn:'2026-11-11',depositConfirmed:true,transport,previoWriter:previoBookingWriter(ENV,p2.fetchImpl)});
 assert.equal(r2.previoSync,undefined);assert.equal(p2.calls.length,0);
 await assert.rejects(markTestMailboxDepositReceived({record:rec('V2-5001'),receivedOn:'2026-11-11',depositConfirmed:true,transport}),/PREVIO_WRITE_DISABLED/);
 // Owner 2026-11-22: the staff already confirmed it in Previo → no Previo write, writer not even needed.
 const p3=previo();
 const r3=await markTestMailboxDepositReceived({record:rec('V2-5001'),receivedOn:'2026-11-22',depositConfirmed:true,transport,previoWriter:previoBookingWriter(ENV,p3.fetchImpl),previoConfirmed:true});
 assert.equal(r3.previoSync,undefined);assert.equal(p3.calls.length,0);
 assert.equal((await markTestMailboxDepositReceived({record:rec('V2-5001'),receivedOn:'2026-11-22',depositConfirmed:true,transport,previoConfirmed:true})).revision,5);
});

test('cancel a V2 booking -> our state first, then Previo storno (7); manual reference -> no Previo call; inactive refused',async()=>{
 const rec=(r,status='deposit_received')=>({tenantId:'sarberki-test',caseId:'tm-1a2b3c4d5e6f7a8b',revision:5,data:{booking:{status,previo:{reference:r}}}});
 const calls=[];const transport=async(path,o)=>{calls.push(path);return {case_id:o.body.p_case,revision:6};};
 const p=previo();
 const r=await cancelTestMailboxBooking({record:rec('V2-5001'),reason:'Vendég lemondta',cancelConfirmed:true,transport,previoWriter:previoBookingWriter(ENV,p.fetchImpl)});
 assert.equal(r.previoSync,'cancelled');assert.deepEqual(calls,['/rest/v1/rpc/sc_tm_cancel_booking']);assert.match(p.calls[0].body,/<resId>5001<\/resId><gCosId>7<\/gCosId>/);
 const p2=previo();
 assert.equal((await cancelTestMailboxBooking({record:rec('P-1','finalized'),reason:'x',cancelConfirmed:true,transport,previoWriter:previoBookingWriter(ENV,p2.fetchImpl)})).previoSync,'manual');
 assert.equal(p2.calls.length,0);
 await assert.rejects(cancelTestMailboxBooking({record:rec('V2-5001','cancelled'),reason:'x',cancelConfirmed:true,transport}),/NOT_ACTIVE_BOOKING/);
 await assert.rejects(cancelTestMailboxBooking({record:rec('V2-5001'),reason:'x',cancelConfirmed:true,transport}),/PREVIO_WRITE_DISABLED/);
 await assert.rejects(cancelTestMailboxBooking({record:rec('V2-5001'),reason:'x',cancelConfirmed:false,transport}),/CANCEL_NOT_CONFIRMED/);
});

test('guest contact to Previo: only with its own switch and only from the test-pair sender; invalid values refuse',async()=>{
 const rec=sender=>({...record(),data:{...record().data,sender,state:{values:{...record().data.state.values,phone:'+36 30 000 0000'}}}});
 const run=async(env,sender)=>{const p=previo(),d=db();
  await confirmTestMailboxBooking({record:rec(sender),previoAuto:true,previoWriter:previoBookingWriter(env,p.fetchImpl,{pauseMs:0}),unit:'12',attestationKey:KEY,transport:d.transport});
  return {xml:p.calls.find(c=>c.path.endsWith('/reservation')).body,review:d.rpc[0].body.p_draft.operatorReviewText};};
 const on={...ENV,PREVIO_SEND_GUEST_CONTACT:'test-pair-only'};
 let r=await run(on,'László Kovács <sarberkito@gmail.com>');
 assert.match(r.xml,/<contactPerson><name>Teszt Elek<\/name><email>sarberkito@gmail.com<\/email><phone>\+36 30 000 0000<\/phone><\/contactPerson>/);
 assert.match(r.review,/kapcsolattartó: név, e-mail, telefon/);
 r=await run(ENV,'László Kovács <sarberkito@gmail.com>');
 assert.doesNotMatch(r.xml,/<email>|<phone>/,'switch off');assert.match(r.review,/kapcsolattartó: csak név/);
 r=await run(on,'Valaki <valaki@example.com>');
 assert.doesNotMatch(r.xml,/<email>|<phone>/,'not the test-pair sender');
});
test('contact person XML validation',async()=>{
 const {contactPersonXml}=await import('../shared-core/server-previo-reservation-write.mjs');
 assert.equal(contactPersonXml('A & B',null),'<contactPerson><name>A &amp; B</name></contactPerson>');
 assert.throws(()=>contactPersonXml('X',{email:'nem-email'}),/CONTACT_EMAIL_INVALID/);
 assert.throws(()=>contactPersonXml('X',{phone:'<script>'}),/CONTACT_PHONE_INVALID/);
});

test('multi-unit: two Családi houses -> one Previo reservation with two commissions, guests split per unit; units attested',async()=>{
 const rec={tenantId:'sarberki-test',caseId:'tm-1a2b3c4d5e6f7a8c',revision:3,data:{sender:'x <sarberkito@gmail.com>',state:{values:{arrival:'2027-06-20',departure:'2027-06-22',adults:'8',children:'0',unit:'Családi',units_requested:'2',language:'hu',name:'Teszt Csoport'}},drafts:[],messages:[]}};
 const p=previo(),d=db();
 await confirmTestMailboxBooking({record:rec,previoAuto:true,previoWriter:previoBookingWriter(ENV,p.fetchImpl,{pauseMs:0}),unit:'2',units:['2','3'],attestationKey:KEY,transport:d.transport});
 const xml=p.calls.find(c=>c.path.endsWith('/reservation')).body;
 assert.equal((xml.match(/<commission>/g)||[]).length,2);
 assert.match(xml,/<objId>2392187<\/objId>[\s\S]*<objId>2392189<\/objId>/);
 assert.equal((xml.match(/<numGuest>4<\/numGuest>/g)||[]).length,2);
 assert.match(xml,/<total>228800<\/total>/); // gross: stay + IFA
 const b=d.rpc[0].body.p_booking;assert.deepEqual(b.units,['2','3']);assert.equal(b.unit,'2');
 assert.match(d.rpc[0].body.p_draft.operatorReviewText,/Egységek: 2, 3/);
});
test('multi-unit refusals: wrong count, duplicates, other type; A+B pair of the split apartments allowed',async()=>{
 const base={tenantId:'sarberki-test',caseId:'tm-1a2b3c4d5e6f7a8d',revision:3,data:{state:{values:{arrival:'2027-06-20',departure:'2027-06-22',adults:'8',children:'0',unit:'Családi',units_requested:'2',language:'hu'}},drafts:[],messages:[]}};
 const run=(rec,unit,units)=>confirmTestMailboxBooking({record:rec,previoRecorded:true,previoReference:'P-1',unit,units,attestationKey:KEY,transport:db().transport});
 await assert.rejects(run(base,'2',null),/UNITS_COUNT_MISMATCH/);
 await assert.rejects(run(base,'2',['2','2']),/UNITS_INVALID/);
 await assert.rejects(run(base,'2',['2','11']),/UNIT_NOT_IN_TYPE/);
 const ab={...base,data:{...base.data,state:{values:{...base.data.state.values,adults:'4',unit:'2 fős apartman'}}}};
 const {CABIN_NAMES}=await import('../shared-core/price-insert-sentence.mjs');
 ab.data.state.values.unit=CABIN_NAMES.splitA.hu;
 const d=db();await confirmTestMailboxBooking({record:ab,previoRecorded:true,previoReference:'P-2',unit:'7/A',units:['7/A','7/B'],attestationKey:KEY,transport:d.transport});
 assert.deepEqual(d.rpc[0].body.p_booking.units,['7/A','7/B']);
});

test('booking number: shown in all four languages, refused if malformed; manual V1 path shows none',async()=>{
 const {buildBookingConfirmation}=await import('../shared-core/booking-confirmation-draft.mjs');
 const {fetchPublicPriceReference}=await import('../price-source/public-price-fallback.mjs');
 const values={arrival:'2027-06-15',departure:'2027-06-17',adults:'2',children:'0',unit:'Deluxe'};
 const quote=fetchPublicPriceReference({arrival:'2027-06-15',departure:'2027-06-17',cabin:'deluxe',adults:2,children:[]});
 const previo={reference:'V2-5001',recordedAt:new Date().toISOString()};
 const labels={hu:'Foglalási szám',de:'Buchungsnummer',en:'Booking number',si:'Številka rezervacije'};
 for(const [language,label] of Object.entries(labels)){
  const r=buildBookingConfirmation({values,quote,previo,language,bookingNumber:'SC-0123456789ABCDEF'});
  assert.match(r.text,new RegExp(label+': SC-0123456789ABCDEF'));assert.doesNotMatch(r.text,/V2-5001/);
 }
 assert.throws(()=>buildBookingConfirmation({values,quote,previo,language:'hu',bookingNumber:'20260003'}),/BOOKING_NUMBER_INVALID/);
 assert.doesNotMatch(buildBookingConfirmation({values,quote,previo,language:'hu'}).text,/Foglalási szám/);
});

// ---- V2 modification (owner 2026-11-11) ----
import {modifyTestMailboxBooking} from '../shared-core/server-test-mailbox-confirm.mjs';
import {voucherFor,buildModifyXml} from '../shared-core/server-previo-reservation-write.mjs';
function previoModify({failModify=false,readbackWrong=false}={}){
 const calls=[];let state={from:'2027-06-15',to:'2027-06-17',objId:2392199};
 const block=v=>`<reservations><reservation><comId>777</comId><resId>5001</resId><voucher>${v}</voucher><term><from>${state.from} 14:00:00</from><to>${state.to} 10:00:00</to></term><status><statusId>1</statusId></status><object><objId>${state.objId}</objId></object></reservation></reservations>`;
 const fetchImpl=async(url,o)=>{const path=new URL(url).pathname,body=String(o.body);calls.push({path,body});
  if(path.endsWith('/searchReservations'))return new Response(block(body.match(/<fulltext>([^<]+)/)[1]));
  if(failModify)return new Response('<error><code>1007</code><message>x</message></error>');
  const from=body.match(/<from>(\d{4}-\d{2}-\d{2})/)?.[1];const to=body.match(/<to>(\d{4}-\d{2}-\d{2})/)?.[1];const obj=body.match(/<objId>(\d+)/)?.[1];
  if(!readbackWrong)state={from,to,objId:Number(obj)};
  return new Response('<reservations><reservation><resId>5001</resId><voucher>x</voucher></reservation></reservations>');};
 return {calls,fetchImpl,get state(){return state;}};
}
const v2rec=(status='finalized')=>({tenantId:'sarberki-test',caseId:'tm-1a2b3c4d5e6f7a9a',revision:5,data:{state:{values:{arrival:'2027-06-15',departure:'2027-06-17',adults:'2',children:'0',unit:'Deluxe',language:'hu'}},
 booking:{status,unit:'12',previo:{reference:'V2-5001',recordedAt:new Date().toISOString()},deposit:{pct:50,amount:63000}},drafts:[],messages:[]}});
test('modify XML: resId, the room by comId + new objId, new term and price; 73521 only',()=>{
 const x=buildModifyXml({resId:5001,comId:777,cabin:'deluxe',unit:'13',values:{arrival:'2027-06-20',departure:'2027-06-23'},totalHuf:191300}).xml;
 for(const part of ['<resId>5001</resId>','<comId>777</comId><obkId>1012899</obkId><objId>2392201</objId>','<from>2027-06-20 14:00:00</from><to>2027-06-23 10:00:00</to>','<total>191300</total>'])assert.ok(x.includes(part),part);
 assert.throws(()=>buildModifyXml({resId:5001,comId:777,cabin:'deluxe',unit:'13',values:{arrival:'2027-06-20',departure:'2027-06-23'},totalHuf:1,property:{hotelId:'753011'}}),/SANDBOX_ONLY/);
});
test('modify: Previo changed and read back, our state saved with a new letter ("módosítottuk"), number unchanged',async()=>{
 const p=previoModify(),d=db();
 const r=await modifyTestMailboxBooking({record:v2rec(),arrival:'2027-06-20',departure:'2027-06-23',unit:'13',modifyConfirmed:true,attestationKey:KEY,transport:d.transport,previoWriter:previoBookingWriter(ENV,p.fetchImpl)});
 assert.deepEqual(p.state,{from:'2027-06-20',to:'2027-06-23',objId:2392201});
 const body=d.rpc[0].body;assert.equal(d.rpc[0].path,'/rest/v1/rpc/sc_tm_modify_booking');
 assert.deepEqual({...body.p_change},{arrival:'2027-06-20',departure:'2027-06-23',unit:'13',depositAmount:r.deposit.amount});
 assert.match(body.p_draft.text,/módosítottuk/);assert.match(body.p_draft.text,/2027\.06\.20\. – 2027\.06\.23\./);
 assert.ok(body.p_draft.text.includes('Foglalási szám: '+voucherFor({tenantId:'sarberki-test',caseId:'tm-1a2b3c4d5e6f7a9a'})));
 assert.doesNotMatch(body.p_draft.text,/5001|[Ee]gység|V2-/,'no unit number or resId for the guest');
 assert.equal(body.p_proof.scope,'test-mailbox-modify-v1');
});
test('modify refusals and safety: no change, manual booking, multi-unit, Previo error, unverified readback, save failure reverts',async()=>{
 const w=f=>previoBookingWriter(ENV,f);
 await assert.rejects(modifyTestMailboxBooking({record:v2rec(),arrival:'2027-06-15',departure:'2027-06-17',unit:'12',modifyConfirmed:true,attestationKey:KEY,transport:db().transport,previoWriter:w(previoModify().fetchImpl)}),/NOTHING_CHANGED/);
 const manual=v2rec();manual.data.booking.previo.reference='P-1';
 await assert.rejects(modifyTestMailboxBooking({record:manual,arrival:'2027-06-20',departure:'2027-06-23',unit:'12',modifyConfirmed:true,attestationKey:KEY,transport:db().transport,previoWriter:w(previoModify().fetchImpl)}),/PREVIO_MANUAL_BOOKING/);
 const multi=v2rec();multi.data.booking.units=['12','13'];
 await assert.rejects(modifyTestMailboxBooking({record:multi,arrival:'2027-06-20',departure:'2027-06-23',unit:'12',modifyConfirmed:true,attestationKey:KEY,transport:db().transport,previoWriter:w(previoModify().fetchImpl)}),/MULTI_UNIT_MODIFY_UNSUPPORTED/);
 const d1=db();await assert.rejects(modifyTestMailboxBooking({record:v2rec(),arrival:'2027-06-20',departure:'2027-06-23',unit:'13',modifyConfirmed:true,attestationKey:KEY,transport:d1.transport,previoWriter:w(previoModify({failModify:true}).fetchImpl)}),/PREVIO_REJECTED/);
 assert.equal(d1.rpc.length,0,'nothing saved when Previo refuses');
 const d2=db();await assert.rejects(modifyTestMailboxBooking({record:v2rec(),arrival:'2027-06-20',departure:'2027-06-23',unit:'13',modifyConfirmed:true,attestationKey:KEY,transport:d2.transport,previoWriter:w(previoModify({readbackWrong:true}).fetchImpl)}),/PREVIO_MODIFY_UNVERIFIED/);
 assert.equal(d2.rpc.length,0);
 const p3=previoModify(),d3=db({saveResult:'throw'});
 await assert.rejects(modifyTestMailboxBooking({record:v2rec(),arrival:'2027-06-20',departure:'2027-06-23',unit:'13',modifyConfirmed:true,attestationKey:KEY,transport:d3.transport,previoWriter:w(p3.fetchImpl)}),/DB/);
 assert.deepEqual(p3.state,{from:'2027-06-15',to:'2027-06-17',objId:2392199},'Previo set back to the previous dates/unit');
});

test('owner 2026-12-02 („Minden opcionális foglalás 48 óráig legyen érvényes”): every new option expires within 48 hours, any channel',async()=>{
 const seen=[],writer=sendContact=>({sendContact,createOption:async a=>{seen.push(a);return {resId:5001,voucher:'SC-0123456789ABCDEF',status:1};}});
 const at='2026-12-02T17:00:00.000Z',clock=()=>at;
 const r=await confirmTestMailboxBooking({record:record(),previoAuto:true,previoWriter:writer(false),unit:'12',attestationKey:KEY,transport:db().transport,clock});
 assert.equal(seen[0].optionExpiresUtc,'2026-12-04T17:00:00.000Z');
 const chat=record();chat.data.sourceReceipt={provider:'chat'};chat.data.state.values.email='sarberkito@gmail.com';
 await confirmTestMailboxBooking({record:chat,previoAuto:true,previoWriter:writer(false),unit:'12',attestationKey:KEY,transport:db().transport,clock});
 assert.equal(seen[1].optionExpiresUtc,'2026-12-04T17:00:00.000Z','chat/phone too');
 void r;
});
