// Owner 2026-12-04: the díjbekérő issued in Previo is found for OUR reservation and attached as Previo's own PDF.
import test from 'node:test';
import assert from 'node:assert/strict';
import {reservationRooms,proformasFor,pdfFromPrint,proformaFilename,previoProformaService} from '../shared-core/server-previo-proforma.mjs';
import {newMessageMime,mailBody} from '../shared-core/server-test-mailbox-send.mjs';

const res=(resId,comId,voucher='',status=2)=>`<reservation><resId>${resId}</resId><comId>${comId}</comId><voucher>${voucher}</voucher><statusId>${status}</statusId></reservation>`;
const PDF=Buffer.concat([Buffer.from('%PDF-1.4\n'),Buffer.alloc(300,65)]);
const doc=(id,type,rooms,issued='2026-12-04T10:00:00',number='DB-'+id)=>({id,invoiceType:type,roomReservationIds:rooms,number,dateIssued:issued,priceSum:90750,currencyId:9});

test('our rooms: the reservation plus its voucher group; cancelled or unknown → null',()=>{
 const xml=res(1,11,'V1')+res(2,12,'V1')+res(3,13,'V1',7)+res(4,14,'X');
 assert.deepEqual(reservationRooms(xml,1),['11','12']);
 assert.deepEqual(reservationRooms(res(5,15),5),['15']);
 assert.equal(reservationRooms(xml,3),null);
 assert.equal(reservationRooms(xml,99),null);
});
test('only PRI documents naming our room, newest first; other documents and rooms ignored',()=>{
 const list=proformasFor([doc(1,'PRI',[11],'2026-12-01T09:00:00'),doc(2,'ADV',[11]),doc(3,'PRI',[99]),doc(4,'PRI',[12],'2026-12-03T09:00:00')],['11','12']);
 assert.deepEqual(list.map(x=>x.invId),[4,1]);
 assert.deepEqual({...list[0]},{invId:4,number:'DB-4',issued:'2026-12-03',total:90750,currencyId:9});
 assert.throws(()=>proformasFor({error:1},['11']),/PREVIO_UNAVAILABLE/);
});
test('print answer must be a real, bounded PDF; filename is safe',()=>{
 assert.equal(pdfFromPrint({pdf:PDF.toString('base64')}).subarray(0,5).toString(),'%PDF-');
 assert.throws(()=>pdfFromPrint({pdf:Buffer.from('<html>'+'x'.repeat(200)).toString('base64')}),/PROFORMA_PDF_INVALID/);
 assert.throws(()=>pdfFromPrint({}),/PROFORMA_PDF_INVALID/);
 assert.equal(proformaFilename('DB/2026 001'),'dijbekero-DB-2026-001.pdf');
 assert.equal(proformaFilename(''),'dijbekero-previo.pdf');
});
test('service: off without the billing switch; attaches only a PRI of this reservation, read-only calls',async()=>{
 assert.equal(previoProformaService({PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:'k'.repeat(20)}),null);
 assert.equal(previoProformaService({PREVIO_PAYMENT_HINT:'test-only',PREVIO_HOTEL_ID:'753011',PREVIO_API_KEY:'k'.repeat(20)}),null);
 const calls=[];
 const fetchImpl=async(url,init)=>{calls.push([init.method,new URL(url).pathname]);
  if(url.endsWith('/searchReservations'))return new Response('<reservations>'+res(118814351,160030861,'SC-1')+'</reservations>');
  if(url.includes('/rest/billing/documents?'))return Response.json([doc(85203133,'PRI',[160030861]),doc(777,'PRI',[555])]);
  if(url.includes('/print?invId=85203133&format=3'))return Response.json({pdf:PDF.toString('base64')});
  throw Error('unexpected '+url);};
 const s=previoProformaService({PREVIO_PAYMENT_HINT:'test-only',PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:'k'.repeat(20)},fetchImpl);
 const q={resId:118814351,arrival:'2027-09-27',departure:'2027-10-04'};
 assert.deepEqual((await s.list(q)).map(x=>x.invId),[85203133]);
 const a=await s.attachment({...q,invId:85203133});
 assert.equal(a.filename,'dijbekero-DB-85203133.pdf');assert.ok(a.bytes.equals(PDF));
 await assert.rejects(s.attachment({...q,invId:777}),/PROFORMA_NOT_FOUND/);
 assert.ok(calls.every(([m,path])=>m==='GET'||path==='/x1/hotel/searchReservations'));
});
test('letter MIME: without attachment unchanged; with it multipart/mixed carrying the PDF',()=>{
 assert.match(mailBody('Szia')[0],/^Content-Type: multipart\/alternative/);
 const mime=newMessageMime({recipient:'sarberkito@gmail.com',text:'Szia',subject:'Teszt',marker:'tm-x:1',attachment:{filename:'dijbekero-DB-1.pdf',bytes:PDF}});
 assert.match(mime,/Content-Type: multipart\/mixed; boundary="sarberki-mix-[a-f0-9]{20}"/);
 assert.match(mime,/Content-Type: multipart\/alternative/);
 assert.match(mime,/Content-Disposition: attachment; filename="dijbekero-DB-1.pdf"/);
 assert.ok(mime.includes(PDF.toString('base64').slice(0,60)));
 assert.throws(()=>mailBody('Szia',{filename:'../x.exe',bytes:PDF}),/PROFORMA_PDF_INVALID/);
});

// Owner 2026-12-04: our own díjbekérő PDF (not an invoice), from the stored case only; TEST issuer is fictional.
import {proformaFromCase,ownProformaAttachment,TEST_SUPPLIER} from '../shared-core/server-proforma-pdf.mjs';
const booked=(over={})=>({caseId:'tm-0123456789abcdef',data:{booking:{status:'finalized',previo:{reference:'V2-118814351'},deposit:{pct:50,amount:90750,deadlineUtc:'2026-12-06T17:00:00Z'}},
 state:{values:{name:'Teszt Levél Hanna',email:'sarberkito@gmail.com',unit:'Deluxe faház',arrival:'2027-09-27',departure:'2027-10-04',adults:4,children:1}},...over}});
test('own díjbekérő facts: number from the Previo booking, deposit amount and Budapest deadline, fictional TEST issuer',()=>{
 const d=proformaFromCase(booked(),{now:new Date('2026-12-04T12:00:00Z')});
 assert.equal(d.number,'DB-2026-118814351');assert.equal(d.reference,d.number);
 assert.equal(d.total,90750);assert.equal(d.due,'2026. 12. 06. 18:00');assert.equal(d.issued,'2026. 12. 04.');
 assert.match(d.items[0].name,/^Foglaló \(a szállásdíj 50 %-a\) – Deluxe faház, 2027\. 09\. 27\. – 2027\. 10\. 04\., 4 felnőtt, 1 gyermek$/);
 assert.equal(d.supplier,TEST_SUPPLIER);assert.match(TEST_SUPPLIER.iban,/^HU00 0000/);
 assert.ok(d.notes.some(n=>/nem számla/.test(n)));
});
test('own díjbekérő is refused when not due: not finalized, deposit received, no deposit, no name',()=>{
 const b=booked();
 for(const [mut,code] of [[r=>{r.data.booking.status='deposit_received';},'PROFORMA_NOT_DUE'],[r=>{r.data.booking.status='cancelled';},'PROFORMA_NOT_DUE'],
  [r=>{r.data.booking.deposit={};},'PROFORMA_NO_DEPOSIT'],[r=>{r.data.state.values.name=' ';},'NAME_REQUIRED']]){
  const r=structuredClone(b);mut(r);assert.throws(()=>proformaFromCase(r),new RegExp(code));
 }
});
test('own díjbekérő PDF: valid structure (header, xref offsets, EOF), embedded font, Hungarian text via ToUnicode',async()=>{
 const a=ownProformaAttachment(booked(),{now:new Date('2026-12-04T12:00:00Z')});
 assert.equal(a.filename,'dijbekero-DB-2026-118814351.pdf');
 const s=a.bytes.toString('latin1');
 assert.ok(s.startsWith('%PDF-1.4'));assert.ok(s.trimEnd().endsWith('%%EOF'));
 const start=Number(/startxref\n(\d+)/.exec(s)[1]);assert.ok(s.slice(start).startsWith('xref'));
 for(const m of s.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)){const off=Number(m[1]);assert.match(s.slice(off,off+12),/^\d+ 0 obj\n/);}
 assert.match(s,/\/FontFile2 \d+ 0 R/);assert.match(s,/\/Encoding \/Identity-H/);
 const {inflateSync}=await import('node:zlib');
 const streams=[...s.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(m=>{try{return inflateSync(Buffer.from(m[1],'latin1')).toString('latin1');}catch{return '';}});
 const cmaps=streams.filter(x=>x.includes('beginbfchar')).join('\n');
 for(const ch of 'ÍÉŐőáÖ')assert.ok(cmaps.includes('<'+ch.codePointAt(0).toString(16).padStart(4,'0')+'>'),ch);
});
test('letter with our own díjbekérő: multipart/mixed with the PDF named after its number',()=>{
 const a=ownProformaAttachment(booked());
 const mime=newMessageMime({recipient:'sarberkito@gmail.com',text:'Szia',subject:'Teszt',marker:'tm-x:1',attachment:a});
 assert.match(mime,/filename="dijbekero-DB-\d{4}-118814351\.pdf"/);
});
