// Owner 2026-12-03 (deposit recognition): the REST billing list links a payment DIRECTLY to our room reservation.
// Live shape (read-only runs 47132518020 / 47132724132): deposits are paid against ADV documents that name the
// reservation's comId in roomReservationIds. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBillingDocuments,linkReservationPayments,paymentLinkLine,previoBillingReader,resetBillingCache} from '../shared-core/server-previo-payment-link.mjs';
const pay=(payId,invId,price,issued='2026-12-01')=>({payId,invId,price,issued,type:3,curId:'2'});
const DOCS=parseBillingDocuments([
 {id:501,invoiceType:'PRI',roomReservationIds:[9001],currencyId:2,customer:{name:'Kitalált Vendég'}},
 {id:502,invoiceType:'ADV',roomReservationIds:[9001],currencyId:2},
 {id:503,invoiceType:'INV',roomReservationIds:[9001],currencyId:2},
 {id:600,invoiceType:'ADV',roomReservationIds:[7777],currencyId:2}]);
const R={resId:555,voucher:'SC-A',comId:'9001',price:181500,deposit:90750};
const L=(payments,o={})=>linkReservationPayments({reservation:{...R,...o},partnerReservations:o.partners??5,documents:o.documents??DOCS,payments});
test('parse: business fields only, ids as strings',()=>{
 assert.deepEqual(Object.keys(DOCS[0]).sort(),['code','curId','invId','roomIds']);
 assert.deepEqual(DOCS[1],{invId:'502',code:'ADV',roomIds:['9001'],curId:'2'});
 assert.doesNotMatch(JSON.stringify(DOCS),/Kitalált/);
 assert.deepEqual(parseBillingDocuments({data:[{id:1,invoiceType:'INV'}]})[0].roomIds,[]);
 assert.deepEqual(parseBillingDocuments('x'),[]);
});
test('deposit paid against the advance document is recognised directly (no partner guess)',()=>{
 const l=L([pay(1,502,90750)]);
 assert.equal(l.state,'deposit_paid');assert.equal(l.paid,90750);assert.equal(l.depositDue,0);assert.deepEqual(l.reasons,[]);
 assert.match(paymentLinkLine(l),/foglaló befizetve – 90 750 Ft/);
 assert.equal(L([pay(1,502,90750),pay(2,503,90750)]).state,'paid_in_full');
 assert.equal(L([pay(1,502,50000)]).state,'partial');
});
test('another reservation\'s payment, a proforma or a credit note never counts as our deposit',()=>{
 assert.equal(L([pay(1,600,90750)]).state,'none_recorded');
 const pri=L([pay(1,501,90750)]);assert.equal(pri.state,'uncertain');assert.ok(pri.reasons.includes('NON_INVOICE_DOCUMENT'));
 const cre=parseBillingDocuments([{id:502,invoiceType:'ADV',roomReservationIds:[9001]},{id:504,invoiceType:'CRE',roomReservationIds:[9001]}]);
 const c=L([pay(1,502,90750),pay(2,504,-90750)],{documents:cre});assert.equal(c.state,'uncertain');assert.deepEqual(c.reasons,['REFUND']);
 assert.equal(L([],{}).state,'none_recorded');
});
test('multi-room booking: a document naming any of its rooms counts',()=>{
 const l=L([pay(1,600,90750)],{comIds:['9001','7777']});assert.equal(l.state,'deposit_paid');
});
test('billing reader: switch, TEST only, headers, cache, error',async()=>{
 resetBillingCache();
 const env={PREVIO_PAYMENT_HINT:'test-only',PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:'k'.repeat(20)};
 assert.equal(previoBillingReader({...env,PREVIO_PAYMENT_HINT:'off'}),null);
 assert.equal(previoBillingReader({...env,PREVIO_HOTEL_ID:'753011'}),null);
 const calls=[];const f=async(u,o)=>{calls.push([u,o]);return {ok:true,json:async()=>[{id:502,invoiceType:'ADV',roomReservationIds:[9001]}]};};
 let t=Date.parse('2026-12-03T10:00:00Z');const read=previoBillingReader(env,f,{now:()=>t});
 const list=await read();assert.equal(list[0].code,'ADV');
 assert.match(calls[0][0],/^https:\/\/api\.previo\.app\/rest\/billing\/documents\?filterFrom=2025-10-29T00:00:00&filterTo=2026-12-04T23:59:59&filterDateType=issueDate$/);
 assert.equal(calls[0][1].method,'GET');assert.equal(calls[0][1].headers['X-Previo-Hotel-Id'],'73521');assert.equal(calls[0][1].redirect,'error');
 await read();assert.equal(calls.length,1);t+=11*60000;await read();assert.equal(calls.length,2);
 resetBillingCache();
 await assert.rejects(previoBillingReader(env,async()=>({ok:false,json:async()=>({})}))(),e=>e.code==='PREVIO_UNAVAILABLE');
 await assert.rejects(previoBillingReader(env,async()=>({ok:true,json:async()=>({error:'x'})}))(),e=>e.code==='PREVIO_UNAVAILABLE');
});
