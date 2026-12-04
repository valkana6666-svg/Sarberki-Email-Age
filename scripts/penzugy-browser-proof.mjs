// Owner 2026-11-25: browser walk-through of the finance view (Pénzügyi kezelő) on an emulated iPhone.
// The REAL built pages run on the TEST origin, but every request is answered locally: static files from dist/,
// the operator session and booking-cases with FICTIONAL rows. No network, no real login, no real data.
// Usage: COMMIT_REF=<sha> node scripts/build-static.cjs && node scripts/penzugy-browser-proof.mjs [screenshot-dir]
import {chromium,devices} from 'playwright';
import {readFileSync,existsSync} from 'node:fs';
import {join,extname} from 'node:path';
const ORIGIN='https://leafy-chimera-2403e5.netlify.app',DIST='dist',shots=process.argv[2]||null;
const NOW=Date.now(),H=3600000,iso=ms=>new Date(ms).toISOString();
const fin=(deadline,extra={})=>({amount:90750,deadlineUtc:deadline,receivedOn:null,reference:'V2-1',reminders:{first:false,final:false},...extra});
const row=(id,booking,finance,name)=>({tenantId:'sarberki-test',caseId:'tm-'+id.repeat(16),revision:1,category:booking==='deposit_received'?'closed':'progress',kind:'test-mailbox',approval:null,
 summary:{name,email:null,channel:'chat',unit:'Deluxe',arrival:'2027-06-10',departure:'2027-06-13',guests:2,receivedAt:iso(NOW-5*24*H),booking,depositDue:booking==='finalized'?finance.deadlineUtc:null,finance}});
const ROWS=[row('a','finalized',fin(iso(NOW-3*H)),'Teszt Lejárt'),row('b','finalized',fin(iso(NOW+20*H),{reminders:{first:true,final:false}}),'Teszt Hamarosan'),
 row('c','finalized',fin(iso(NOW+5*24*H),{reference:'V2-777',amount:120000}),'Teszt Várakozó'),row('d','deposit_received',fin(null,{receivedOn:'2026-11-24'}),'Teszt Beérkezett'),
 {...row('e',null,null,'Teszt Nyitott'),category:'incoming'}];
const MIME={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const results=[];const check=(name,ok,detail='')=>{results.push({name,ok:!!ok});console.log((ok?'PASS ':'FAIL ')+name+(detail&&!ok?' – '+detail:''));};
const item=(resId,voucher,state,source,price=99000,payment=null)=>({key:'p-'+resId,resIds:[resId],voucher,state,rooms:1,from:'2027-07-01',to:'2027-07-03',price,currency:'HUF',house:'Deluxe',unit:'11',optionExpiration:null,created:'2026-11-20',source,payment});
const ITEMS=[item(777,'SC-777','confirmed',{group:'unknown',channel:null}),item(901,'BK-901','confirmed',{group:'external',channel:'Booking.com XML'},99000,{state:'partial',paid:49500,due:49500,payments:1,reasons:[],lastPaymentOn:'2026-11-20'}),
 item(902,'WEB-902','confirmed',{group:'unknown',channel:null}),item(903,'X-903','cancelled',{group:'unknown',channel:null})];
let signedIn=false,expire=false,posts=0,previoDown=false,recordAsked=null,discountPosts=0;
const PLAN={ok:true,pct:20,name:'Kedvezmény 20 % - Szállás',amount:24200,accommodation:121000,vatRate:5,totalBefore:127600,totalAfter:103400};const csrf='a'.repeat(64);
const browser=await chromium.launch(existsSync('/opt/pw-browsers/chromium')?{executablePath:'/opt/pw-browsers/chromium'}:{});const ctx=await browser.newContext({...devices['iPhone 13']});
await ctx.route('**/*',async route=>{
 const u=new URL(route.request().url()),m=route.request().method();
 if(u.origin!==ORIGIN)return route.abort();
 if(u.pathname==='/.netlify/functions/operator-session'){
  if(m==='POST'){const b=JSON.parse(route.request().postData()||'{}');if(b.action==='login')signedIn=true;if(b.action==='logout')signedIn=false;}
  return signedIn?route.fulfill({json:{authenticated:true,tenantId:'sarberki-test',csrfToken:csrf,expiresAt:iso(NOW+3*H)}}):route.fulfill({status:401,json:{error:'AUTH_REQUIRED'}});
 }
 if(u.pathname==='/.netlify/functions/booking-cases'){
  if(m!=='GET'){const b=JSON.parse(route.request().postData()||'{}');
   // Owner 2026-12-04: the „%” button – one confirmed write with the previewed amount (napi kezelő, not the finance page).
   if(b.action==='test-mailbox-discount'&&b.discountConfirmed===true&&b.pct===20&&b.expectedAmount===24200){discountPosts++;return route.fulfill({json:{result:{caseId:b.caseId,revision:1,discount:{...PLAN,status:'added'}}}});}
   posts++;return route.fulfill({status:403,json:{error:'FORBIDDEN'}});}
  if(expire)return route.fulfill({status:401,json:{error:'AUTH_REQUIRED'}});
  const a=u.searchParams.get('action');
  if(a==='daily-list')return route.fulfill({json:{result:ROWS}});
  if(a==='test-mailbox-own-proforma')return route.fulfill({json:{result:{caseId:u.searchParams.get('caseId'),number:'DB-2026-777',total:90750,pdf:Buffer.from('%PDF-1.4 fictional').toString('base64')}}});
  if(a==='test-mailbox-proforma')return route.fulfill({json:{result:{caseId:u.searchParams.get('caseId'),enabled:true,booked:true,list:[{invId:85203133,number:'DB-2026-001',issued:'2026-12-04',total:90750,currencyId:9}]}}});
  if(a==='test-mailbox-discount-preview')return route.fulfill({json:{result:{caseId:u.searchParams.get('caseId'),revision:1,enabled:true,plan:{...PLAN,pct:Number(u.searchParams.get('pct')),ok:u.searchParams.get('pct')==='20'}}}});
  if(a==='test-mailbox-record'){const c=u.searchParams.get('caseId');recordAsked=c;const r=ROWS.find(x=>x.caseId===c);
   return route.fulfill({json:{result:{tenantId:'sarberki-test',caseId:c,revision:1,approval:'approved_internal',channel:'chat',messages:[{text:'Fiktív tesztkérés.',received_at:iso(NOW-5*24*H)}],
    draft:{text:'Fiktív válasz.',hash:'b'.repeat(64)},decisions:[],values:{arrival:'2027-06-10',departure:'2027-06-13',adults:2,unit:'Deluxe'},
    booking:{status:r?.summary?.booking||null,previoReference:r?.summary?.finance?.reference||null,deposit:{amount:90750,receiptDeadlineUtc:r?.summary?.finance?.deadlineUtc||null},previo:{reference:r?.summary?.finance?.reference||null}}}}});}
  if(a==='finance-previo-list')return route.fulfill({json:{result:previoDown?{items:null,reason:'PREVIO_UNAVAILABLE'}:{readAt:iso(NOW),window:{from:'2026-10-26',to:'2027-11-25'},items:ITEMS}}});
  if(a==='test-mailbox-payment-hint'){const c=u.searchParams.get('caseId');
   return route.fulfill({json:{result:{caseId:c,line:c==='tm-'+'c'.repeat(16)?'💰 Previo: foglaló befizetve – 120 000 Ft, utolsó: 2026. 11. 24. (pontos számla–foglalás kötés). Ha egyezik, nyomd meg: „Foglaló beérkezett”.':'💰 Previo: a Previóban nincs rögzített befizetés (nincs kiállított számla).'}}});}
  return route.fulfill({status:403,json:{error:'FORBIDDEN'}});
 }
 let file=join(DIST,decodeURIComponent(u.pathname));if(u.pathname.endsWith('/'))file=join(file,'index.html');
 if(!existsSync(file))return route.fulfill({status:404,body:''});
 return route.fulfill({body:readFileSync(file),contentType:MIME[extname(file)]||'application/octet-stream'});
});
const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(String(e)));
const text=sel=>p.locator(sel).innerText();
const names=async()=>p.locator('#finance-list li strong').allInnerTexts();

await p.goto(ORIGIN+'/napi-kezelo/penzugy.html');await p.waitForTimeout(400);
check('1 signed out: login form visible, no rows',await p.locator('#login').isVisible()&&(await names()).length===0);
await p.fill('#email','teszt@example.test');await p.fill('#password','x');await p.click('#login button[type=submit]');await p.waitForTimeout(700);
check('2 sign-in: login form hidden, signed in',!(await p.locator('#login').isVisible())&&/Bejelentkezve/.test(await text('#session-status')));
const n=await names();
check('3 groups in order (overdue, soon, waiting, received, Previo-only, cancelled); open case left out; V2-777 listed once',n.map(x=>x.split(' · ')[0]).join('|')==='Teszt Lejárt|Teszt Hamarosan|Teszt Várakozó|Teszt Beérkezett|Previo BK-901|Previo WEB-902|Previo X-903',n.join(' / '));
check('4 tile totals (count + amount)',/1 db · 90 750 Ft/.test(await text('[data-group="overdue"] .number'))&&/1 db · 120 000 Ft/.test(await text('[data-group="waiting"] .number')));
const all=await text('#finance-list');
check('5 row facts: deadline passed, hours left, reminder state, received day',/⚠️ Határidő lejárt: .*\(3 órája\)/.test(all)&&/⏳ Határidő: .*\(20 óra múlva\)/.test(all)&&/Emlékeztető: első elküldve/.test(all)&&/✅ Beérkezett: 2026\. 11\. 24\./.test(all));
check('6 exact Previo payment on the matching row only',/Teszt Várakozó[\s\S]*💰 Previo: foglaló befizetve – 120 000 Ft/.test(all)&&(all.match(/foglaló befizetve/g)||[]).length===1);
await p.click('[data-group="overdue"]');await p.waitForTimeout(100);
check('7 filter: Lejárt shows only the overdue row',(await names()).join('|')==='Teszt Lejárt · Deluxe · 2027. 06. 10. – 2027. 06. 13.');
await p.click('[data-group="overdue"]');await p.fill('#search','v2-777');await p.waitForTimeout(100);
check('8 search by Previo number',(await names()).length===1&&(await names())[0].startsWith('Teszt Várakozó'));
await p.fill('#search','');
const href=await p.locator('#case-'+'tm-'+'a'.repeat(16)+' a').getAttribute('href');
check('9 row link opens the case in the daily view (deposit button lives there)',href==='./?case=tm-'+'a'.repeat(16));
const m1=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));
check('10 iPhone width: no horizontal scroll',m1.sw<=m1.cw,JSON.stringify(m1));
if(shots)await p.screenshot({path:join(shots,'penzugy-iphone.png'),fullPage:true});
await p.click('[data-source="external"]');await p.waitForTimeout(100);
check('18 source filter: Rendszeren kívüli → only the Booking.com booking',(await names()).join('|').startsWith('Previo BK-901')&&(await names()).length===1&&/Forrás: Rendszeren kívüli – Booking.com XML/.test(await text('#finance-list')));
await p.click('[data-source="unknown"]');await p.waitForTimeout(100);
check('19 source filter: Ismeretlen eredet → the two partner-less Previo bookings',(await names()).map(x=>x.split(' · ')[0]).join('|')==='Previo WEB-902|Previo X-903');
await p.click('[data-source="own"]');await p.waitForTimeout(100);
check('20 source filter: Saját rendszer → our 4 cases; Previo match shown on our case',(await names()).length===4&&/Forrás: Saját rendszer – chatbot/.test(await text('#finance-list')));
await p.click('[data-source="all"]');await p.waitForTimeout(100);
const prow=await text('#case-p-901');
check('21 Previo-only row: exact payment state (partial, due), no deposit button link',/💰 Részfizetés – 49 500 Ft, hátralék: 49 500 Ft/.test(prow)&&(await p.locator('#case-p-901 a').count())===0&&/1 db/.test(await text('[data-group="cancelled"] .number'))&&/2 db/.test(await text('[data-group="nopay"] .number')));
if(shots)await p.screenshot({path:join(shots,'penzugy-iphone-previo.png'),fullPage:true});
previoDown=true;await p.click('#reload');await p.waitForTimeout(500);
check('22 Previo unreadable: our cases stay, the note says the list is NOT complete',(await names()).length===4&&/NEM teljes lista/.test(await text('#previo-status')));
previoDown=false;
check('11 finance page sent no write request',posts===0,'posts='+posts);
await p.goto(ORIGIN+'/napi-kezelo/penzugy.html?case=tm-'+'b'.repeat(16));await p.waitForTimeout(700);
check('12 Pushover deep link: the case is highlighted, session kept',await p.locator('#case-tm-'+'b'.repeat(16)).evaluate(e=>e.classList.contains('fin-linked'))&&!(await p.locator('#login').isVisible()));
await p.click('nav[aria-label="Felületek"] a:has-text("Napi")');await p.waitForLoadState();
check('13 nav → daily view',p.url()===ORIGIN+'/napi-kezelo/'&&/Napi kezelő/.test(await text('h1')));
await p.click('nav[aria-label="Felületek"] a:has-text("Chatbot")');await p.waitForLoadState();
check('14 nav → chatbot',p.url()===ORIGIN+'/sarberki-chatbot-project/');
await p.click('nav[aria-label="Felületek"] a:has-text("Pénzügy")');await p.waitForLoadState();await p.waitForTimeout(600);
check('15 nav → finance; still signed in, list reloaded',p.url()===ORIGIN+'/napi-kezelo/penzugy.html'&&(await names()).length===7);
expire=true;await p.click('#reload');await p.waitForTimeout(500);
check('16 expired session: list cleared, sign-in asked again',(await names()).length===0&&/bejelentkezés szükséges/i.test(await text('#session-status')));
// Owner 2026-12-03: finance row → daily view opens THAT case and brings it into view (no searching).
expire=false;await p.goto(ORIGIN+'/napi-kezelo/penzugy.html');await p.waitForTimeout(700);
await p.click('#case-tm-'+'c'.repeat(16)+' a');await p.waitForLoadState();await p.waitForTimeout(1200);
const inView=await p.locator('#case-detail').evaluate(e=>{const r=e.getBoundingClientRect();return !e.hidden&&r.top<innerHeight&&r.bottom>0;}).catch(()=>false);
check('23 finance link → daily view opens that case and shows it',p.url().endsWith('/napi-kezelo/?case=tm-'+'c'.repeat(16))&&recordAsked==='tm-'+'c'.repeat(16)&&inView,
 JSON.stringify({url:p.url(),recordAsked,inView,status:await text('#detail-status').catch(()=>'')}));
// Owner 2026-12-04: the „%” button on that case – preview, confirm, one write; the finance checks above stay write-free.
const wrapShown=await p.locator('#discount-wrap').isVisible();
await p.click('#discount-preview');await p.waitForTimeout(400);
const prevText=await text('#discount-summary');
const goBefore=await p.locator('#discount-go').isDisabled();
await p.check('#discount-confirm');await p.click('#discount-go');await p.waitForTimeout(500);
check('24 „%” button: preview shows the Previo line and totals, write only after the tick, result shown',wrapShown&&/Kedvezmény 20 % - Szállás” −24 200 Ft \(ÁFA 5 %\)/.test(prevText)&&/127 600 Ft → 103 400 Ft/.test(prevText)&&goBefore&&discountPosts===1&&/✅ Felvitve/.test(await text('#discount-summary')),
 JSON.stringify({wrapShown,prevText,goBefore,discountPosts}));
// Owner 2026-12-04: the díjbekérő issued in Previo – found for this case, attach only after the tick (read-only here).
const pfShown=await p.locator('#proforma-wrap').isVisible();
await p.click('#proforma-find');await p.waitForTimeout(400);
const pfText=await text('#proforma-summary'),pfEnabled=!(await p.locator('#proforma-attach').isDisabled());
check('25 díjbekérő: Previo document found (number, date, total), attach box enabled, nothing written',pfShown&&/Díjbekérő: DB-2026-001, kelte: 2026\. 12\. 04\., összeg: 90 750 Ft/.test(pfText)&&pfEnabled&&discountPosts===1,
 JSON.stringify({pfShown,pfText,pfEnabled}));
await p.click('#proforma-own');await p.waitForTimeout(400);
const ownText=await text('#proforma-summary'),ownLink=await p.locator('#proforma-open').isVisible(),ownHref=await p.locator('#proforma-open').getAttribute('href');
check('26 own díjbekérő: built for the case, PDF link to open, attach box enabled, nothing written',/Díjbekérő: DB-2026-777, fizetendő: 90 750 Ft/.test(ownText)&&ownLink&&/^blob:/.test(ownHref||'')&&!(await p.locator('#proforma-attach').isDisabled())&&discountPosts===1,
 JSON.stringify({ownText,ownLink,ownHref}));
check('17 no page errors',errors.length===0,errors.join(' | '));
await browser.close();
const failed=results.filter(r=>!r.ok).length;console.log(`\n${results.length-failed}/${results.length} PASS`);process.exit(failed?1:0);
