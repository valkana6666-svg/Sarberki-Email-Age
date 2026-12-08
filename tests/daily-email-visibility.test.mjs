import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleDailyEmails} from '../napi-kezelo/email-visibility.mjs';

const mail=(subject,text='',extra={})=>({id:subject,payload:{mimeType:'text/plain',headers:[{name:'Subject',value:subject},{name:'From',value:'Guest <guest@example.test>'}],body:{data:Buffer.from(text).toString('base64url')}},...extra});

test('daily topic filter retains booking, lake, fishing and approved guest questions across supported languages',()=>{
 const examples=[['Foglalás május',''],['Érdeklődés','Szeretnénk faházat foglalni.'],['Kérdés','Lehet éjszaka horgászni?'],
  ['Fizetés','A foglaló átutalása megtörtént.'],['Lemondás','Lemondanám a foglalásomat.'],['A tó megközelítése',''],
  ['Kérdés','Van Wi-Fi?'],['Kérdés','Vihetünk kutyát?'],['Kérdés','Van még szabad hely májusban?'],['Kérdés','Mennyi a foglaló?'],['Cabin availability',''],['Fishing at night',''],
  ['Buchung Ferienhaus',''],['Angelkarte',''],['Rezervacija hiške',''],['Ribolov na jezeru','']].map(([s,t])=>mail(s,t));
 assert.deepEqual(visibleDailyEmails(examples),examples);
});
test('bank request, newsletter, login notice and unrelated family message stay outside daily view',()=>{
 const messages=[mail('Számla','Kérem, utalja át a számla összegét.'),mail('Hírlevél','Heti akcióink.'),mail('Belépési kód','123456'),mail('Szia','Boldog születésnapot!'),mail('Teszt','A naptár frissült.')];
 assert.deepEqual(visibleDailyEmails(messages),[]);
});
test('short follow-ups use Gmail thread context regardless of order, never sender identity',()=>{
 const follow=mail('Re: Érdeklődés','Elfogadom.',{threadId:'booking'}),first=mail('Érdeklődés','Családi faházat szeretnék.',{threadId:'booking'});
 const other=mail('Utalás','Kérem, utalja át a számla összegét.',{threadId:'other'});
 assert.deepEqual(visibleDailyEmails([follow,other,first]),[follow,first]);
 assert.deepEqual(visibleDailyEmails([mail('Re: Faház foglalás','2 felnőtt, 1 gyermek.')]).length,1);
 assert.deepEqual(visibleDailyEmails([mail('Elfogadom.','')]),[]);
});
test('automated and bulk messages cannot qualify themselves or their thread with topic words',()=>{
 const auto=mail('Faház foglalás','',{threadId:'auto'});auto.payload.headers.push({name:'Auto-Submitted',value:'auto-replied'});
 const bulk=mail('Horgásztó ajánlat','');bulk.payload.headers.push({name:'List-Unsubscribe',value:'<https://example.test/unsubscribe>'});
 assert.deepEqual(visibleDailyEmails([auto,bulk,mail('Re: Kérdés','Elfogadom.',{threadId:'auto'})]),[]);
 const first=mail('Foglalás','',{threadId:'auto'});
 assert.deepEqual(visibleDailyEmails([auto,first]),[first]);
});
test('unreadable message is retained only with a relevant subject; restored bodies use the same filter',()=>{
 const relevant=mail('Faház','',{restoredText:null}),other=mail('Számla','',{restoredText:null});
 assert.deepEqual(visibleDailyEmails([relevant,other]),[relevant]);
 assert.equal(visibleDailyEmails([mail('Kérdés','',{restoredText:'Milyen horgászjegy kell?'})]).length,1);
 assert.deepEqual(visibleDailyEmails([mail('Kérdés','',{restoredText:'Kérem, utalja át a számla összegét.'})]),[]);
});
