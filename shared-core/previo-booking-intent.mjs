// V2 step 2 (owner 2026-11-07: V1 testing and V2 development in parallel). Builds, from a stored booking case,
// the request in Previo's own shape (REST `POST /rest/reservations/accounts/suggester`, documented in the Previo
// Postman collection: rooms[{from,to,roomKindId,ratePlanId,guests[{guestCategoryId,mealTypeId}]}]). The same
// structure is what a later, owner-approved booking write would carry, plus the chosen unit (roomId).
// Pure: no network, no write. Unknown ids refuse (no guessing a room, rate plan or guest category).
const fail=code=>{const e=Error(code);e.code=code;throw e;};
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;

// API TEST property 73521, read back by Claude 2026-11-09 (docs/PREVIO-TEST-23-EGYSEG-2026-11-06.md, 6. pont).
export const PREVIO_TEST_73521=Object.freeze({
 hotelId:'73521',ratePlanId:385033,
 roomKinds:Object.freeze({vip:1012895,family:1012897,deluxe:1012899,small:1012901,splitA:1012903,splitB:1012903,splitC:1012905}),
 rooms:Object.freeze({'1':2392185,'2':2392187,'3':2392189,'4':2392191,'5':2392193,'6':2392195,'11':2392197,'12':2392199,'13':2392201,'14':2392203,'15':2392205,
  '7/A':2392207,'7/B':2392209,'8/A':2392211,'8/B':2392213,'9/A':2392215,'9/B':2392217,'10/A':2392219,'10/B':2392221,
  '7/C':2392223,'8/C':2392225,'9/C':2392227,'10/C':2392229}),
 // Work verified PageParams.GUEST_CATEGORIES on 2026-11-10 (issue #9, comment 6761549089):
 // all minors retain child categories (no IFA); 0–2 and 3–8 use their own configured discounts.
 guestCategories:Object.freeze({adult:472221,child:Object.freeze([Object.freeze({id:976631,minAge:0,maxAge:2}),Object.freeze({id:976629,minAge:3,maxAge:8}),Object.freeze({id:472223,minAge:9,maxAge:17})])}),
 mealTypeId:null
});

// LIVE property 753011, READ-ONLY reference (Work, #9 7094271550 / 7094479542, 2026-11-23, live read-only key):
// GET /rest/premise/kind → 6 kinds / 23 units, GET /rest/rate-plan → 8 plans, base plan 146385. Used for live reads;
// a live WRITE only through server-previo-reservation-write.mjs with every live lock (prepared 2026-12-25, OFF).
export const PREVIO_LIVE_753011=Object.freeze({
 hotelId:'753011',ratePlanId:146385,
 roomKinds:Object.freeze({vip:766437,family:766435,deluxe:766439,small:766433,splitA:766441,splitB:766441,splitC:766443}),
 unitCounts:Object.freeze({vip:1,family:5,deluxe:4,small:1,splitAB:8,splitC:4}),
 // Live REST /rest/rooms, read-only (Claude probe run 2026-11-25, after Previo granted Hotel.rooms): the same 23 unit
 // names and types as TEST 73521 (TEST additionally keeps 5 sample units "Apartman 1–5", kind 1012357).
 rooms:Object.freeze({'1':1690393,'2':1690377,'3':1690379,'4':1690387,'5':1690389,'6':1690391,'11':1690395,'12':1690397,'13':1884915,'14':1884917,'15':1690375,
  '7/A':1690399,'7/B':1690401,'8/A':1690403,'8/B':1690405,'9/A':1690407,'9/B':1690409,'10/A':1690411,'10/B':1690413,
  '7/C':1690415,'8/C':1690417,'9/C':1690419,'10/C':1690421}),
 // Live REST /rest/guest-categories, read-only (Claude, run 51797020181, 2026-12-25): Felnőtt 254357 (default, pays IFA),
 // Gyerek 0-3 255815 (0–2, without bed), Gyerek 3-8 254359 (3–7), Gyerek 8-18 255813 (8–17); no child pays IFA.
 // The live Previo age limits (3–7 / 8–17) differ from the business rule. Owner 2026-12-26: „a 3-8 éveseknek kell
 // fizetni, a 3 alattiaknak nem kell, a 8 után meg már kell a 9 éveseknek” → under 3 free, 3–8 child price, from 9 on
 // full price (as TEST 73521). We map by the business rule: an 8-year-old goes to "Gyerek 3-8" (254359).
 guestCategories:Object.freeze({adult:254357,child:Object.freeze([Object.freeze({id:255815,minAge:0,maxAge:2}),Object.freeze({id:254359,minAge:3,maxAge:8}),Object.freeze({id:255813,minAge:9,maxAge:17})])}),
 mealTypeId:null
});

// guestCategories: {adult, child:[{id, minAge, maxAge}]} (default: the property's own); mealTypeId: null when the
// property has no meal plans (then it is left out). Children 9+ are priced as adults (owner 2026-11-09) – in Previo that
// is the child category's own behaviour above the included occupancy.
// Suggester check 2026-11-09 (73521, owner-approved read): Deluxe 2027-06-15→17, 2 adults = 126 000 + IFA 2 200.
export function previoPriceRequest({values,cabin,unit=null,property=PREVIO_TEST_73521,guestCategories=property.guestCategories,mealTypeId=property.mealTypeId??null}){
 if(!day(values?.arrival)||!day(values?.departure)||values.departure<=values.arrival)fail('DATES_REQUIRED');
 const roomKindId=property.roomKinds[cabin];if(!roomKindId)fail('ROOM_KIND_UNKNOWN');
 if(unit!==null&&!property.rooms[unit])fail('UNIT_UNKNOWN');
 const adults=Number(values.adults);if(!Number.isInteger(adults)||adults<1)fail('ADULTS_REQUIRED');
 const ages=String(values.child_ages||'').split(',').filter(Boolean).map(Number);
 if(Number(values.children||0)!==ages.length||ages.some(a=>!Number.isInteger(a)||a<0||a>17))fail('CHILD_AGES_REQUIRED');
 if(!Number.isSafeInteger(guestCategories?.adult)||(mealTypeId!==null&&!Number.isSafeInteger(mealTypeId)))fail('GUEST_CATEGORY_UNVERIFIED');
 const childCategory=age=>{const c=(guestCategories.child||[]).find(c=>age>=c.minAge&&age<=c.maxAge);if(!c)fail('GUEST_CATEGORY_UNVERIFIED');return c.id;};
 // Every child 0–17 goes in its verified age category; 9–17 retains adult pricing but no IFA.
 // The configured Previo discounts for younger children require a separate live price comparison.
 const guests=[...Array(adults).fill(guestCategories.adult),...ages.map(childCategory)]
  .map(guestCategoryId=>mealTypeId===null?{guestCategoryId}:{guestCategoryId,mealTypeId});
 const room={from:values.arrival,to:values.departure,roomKindId,ratePlanId:property.ratePlanId,guests};
 return Object.freeze({hotelId:property.hotelId,body:Object.freeze({rooms:[room]}),
  // For a later booking write only (not sent to the suggester): the operator-chosen physical unit.
  roomId:unit?property.rooms[unit]:null});
}
