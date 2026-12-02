// Work E2E 2026-12-02: the finance link of an option written minutes ago said RESERVATION_NOT_IN_WINDOW – the
// reservation list was cached for 10 minutes. A missing reservation now triggers one fresh read. Synthetic, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {previoCaseLink,resetPrevioFinanceCache} from '../shared-core/server-previo-finance.mjs';

const env={PREVIO_PAYMENT_HINT:'test-only',PREVIO_HOTEL_ID:'73521',PREVIO_API_KEY:'k'.repeat(20)};
const res=id=>`<reservation><resId>${id}</resId><statusId>1</statusId><term><from>2027-09-20 14:00</from><to>2027-09-27 10:00</to></term><price>271700</price></reservation>`;
test('an option missing from the cached list is looked up once more, fresh; a really missing one stays unknown',async()=>{
 resetPrevioFinanceCache();let searches=0,list=[res(100)];
 const fetchImpl=async url=>{const xml=String(url).includes('searchReservations')?(searches++,'<reservations>'+list.join('')+'</reservations>'):'<payments></payments>';return {ok:true,status:200,text:async()=>xml,json:async()=>({})};};
 const t=()=>Date.parse('2026-12-02T17:00:00Z');
 assert.notDeepEqual((await previoCaseLink(env,fetchImpl,{resId:100,deposit:1,now:t})).reasons,['RESERVATION_NOT_IN_WINDOW']);
 assert.equal(searches,1);
 list=[res(100),res(200)]; // written after the cache was filled
 const fresh=await previoCaseLink(env,fetchImpl,{resId:200,deposit:1,now:t});
 assert.notDeepEqual(fresh.reasons,['RESERVATION_NOT_IN_WINDOW']);assert.equal(searches,2,'exactly one extra read');
 const gone=await previoCaseLink(env,fetchImpl,{resId:300,deposit:1,now:t});
 assert.deepEqual(gone.reasons,['RESERVATION_NOT_IN_WINDOW']);assert.equal(searches,3);
});
