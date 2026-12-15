// #9 7703009151 (ChatGPT/Work → Claude, 2026-12-14): 200 synthetic booking cases, write-free (stage 1).
// Each case is fixed in advance from the approved business rules: the guest's final request, the expected outcome and,
// for a booking, the expected Previo record (dates, type/unit, guest categories, gross total, status, 48 h expiry,
// one booking number). The EXISTING engine runs each case (chat session, phone voiceTurn, e-mail planReply →
// buildChatOffer → prefillChatBooking with the real Previo writer, unit check and collision check) against an
// in-memory Previo 73521 double. The grading is deterministic and independent: the expected totals come from the
// signed 2027 price list below (own formula, not the engine's), never from the engine's own answer.
// No network, no real Previo, fictional names only.
import {createHash} from 'node:crypto';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {requestFacts} from '../sarberki-chatbot-project/chat-request-client.mjs';
import {buildChatOffer} from '../shared-core/server-chat-offer.mjs';
import {prefillChatBooking,EMAIL_NOTE} from '../shared-core/server-chat-prefill.mjs';
import {previoBookingWriter} from '../shared-core/server-previo-booking-sync.mjs';
import {previoUnitChecker,previoCollisionChecker} from '../shared-core/server-previo-unit-check.mjs';
import {voiceTurn,voiceFacts,normalizeSpokenHu} from '../shared-core/voice-turn.mjs';
import {threadMessages,planReply,guardThread,AUTO_GUEST} from '../shared-core/server-email-auto-plan.mjs';
import {expiredOwnOptions,cancelExpiredOptions} from '../shared-core/server-previo-option-expiry.mjs';
import {applyReturningDiscount} from '../shared-core/returning-guest.mjs';
import {fetchPublicPriceReference} from '../price-source/public-price-fallback.mjs';

export const NOW=Date.parse('2026-12-14T10:00:00Z');
const TENANT='sarberki-test',ACCOUNT='sarberkiprojecttest@gmail.com',NAME='Teszt Elek';
const ENV={CHAT_PREVIO_PREFILL:'test-only',VOICE_INTAKE:'test-only',EMAIL_AUTO:'test-only',OPTION_EXPIRY_CANCEL:'test-only',
 PREVIO_WRITE_ENABLED:'sandbox-73521-only',PREVIO_READ_API_ENABLED:'sandbox-73521-only',PREVIO_HOTEL_ID:'73521',
 PREVIO_WRITE_PERMISSION_ID:'PERM-20261214-BOOKING-200-MOCK',PREVIO_API_KEY:'mock-key-not-real-0000'};

// ---- Independent expectation: signed 2027 list (Rezidencia 96 Kft., 2026-09-30) and the owner-approved rules ----
const R2027={vip:[63000,4],family:[55000,4],deluxe:[63000,4],splitC:[46000,4],splitA:[24000,2],splitB:[24000,2],small:[31500,2]};
const R2026={vip:[60000,4],family:[52000,4],deluxe:[60000,4],splitC:[44000,4],splitA:[23000,2],splitB:[23000,2],small:[30000,2]};
const MAX={deluxe:6,family:8,vip:7,small:3,splitA:2,splitB:2,splitC:5};
const EXTRA_ADULT_OK={deluxe:1,family:1,vip:1,splitC:1};
const ROOMS={'1':2392185,'2':2392187,'3':2392189,'4':2392191,'5':2392193,'6':2392195,'11':2392197,'12':2392199,'13':2392201,'14':2392203,'15':2392205,
 '7/A':2392207,'7/B':2392209,'8/A':2392211,'8/B':2392213,'9/A':2392215,'9/B':2392217,'10/A':2392219,'10/B':2392221,'7/C':2392223,'8/C':2392225,'9/C':2392227,'10/C':2392229};
const KIND={vip:1012895,family:1012897,deluxe:1012899,small:1012901,splitA:1012903,splitB:1012903,splitC:1012905};
const ROOM_KIND_UNITS=Object.fromEntries(Object.entries(KIND).map(([c])=>[c,[]]));
const OBJ_TO_UNIT=Object.fromEntries(Object.entries(ROOMS).map(([u,o])=>[o,u]));
const SOURCE={email:1,phone:2,chat:3};
const days=(a,b)=>{const out=[];for(let t=Date.parse(a+'T00:00:00Z');t<Date.parse(b+'T00:00:00Z');t+=86400000)out.push(new Date(t).toISOString().slice(0,10));return out;};
const high=d=>d.startsWith('2027')&&d.slice(5)>='07-01'&&d.slice(5)<='08-22';
// Expected gross total (accommodation + IFA 550/adult/night) or null when the rules say the price is a manual check.
export function expectedPrice({cabin,arrival,departure,adults,ages=[],returning=false}){
 const nights=days(arrival,departure),all27=nights.every(d=>d.startsWith('2027')),any27=nights.some(d=>d.startsWith('2027'));
 const [,inc]=R2027[cabin];const priceAdults=adults+ages.filter(a=>a>=9).length,kids=ages.filter(a=>a<9).sort((a,b)=>b-a);
 let extra=0;
 if(any27&&(ages.length||adults+ages.length>inc)){
  if(!all27)return null;
  const ea=Math.max(0,priceAdults-inc);if(ea>0&&!EXTRA_ADULT_OK[cabin])return null;
  extra=ea*10000+kids.slice(Math.max(0,inc-priceAdults)).filter(a=>a>=3).length*5000;
 }else if(adults+ages.length>inc)return null;
 const night=d=>Math.round(((d.startsWith('2027')?R2027:R2026)[cabin][0]+extra)*(high(d)?1.1:1));
 const list=nights.reduce((s,d)=>s+night(d),0);
 let acc=returning?list-Math.round(list*0.2):list;
 if(all27&&nights.length>=7){for(let w=0;w+7<=nights.length;w+=7){const sum=nights.slice(w,w+7).reduce((s,d)=>s+night(d),0);acc-=Math.round((returning?sum-Math.round(sum*0.2):sum)/7);}}
 if(any27&&!all27&&nights.length>=7)return null;
 return acc+550*adults*nights.length;
}
const AB=['7/A','8/A','9/A','10/A','7/B','8/B','9/B','10/B'];
const UNITS={vip:['1'],family:['2','3','4','5','6'],deluxe:['11','12','13','14'],small:['15'],splitA:AB,splitB:AB,splitC:['7/C','8/C','9/C','10/C']};
const GUEST_CAT=age=>age<=2?976631:age<=8?976629:472223;

// ---- In-memory Previo 73521 double (XML API subset used by the writer, the unit check, the collision check, expiry) ----
export function mockPrevio({faults={}}={}){
 const st={rows:[],next:900001,calls:{search:0,create:0,modify:0,status:0},faults:{...faults}};
 const tag=(x,t)=>x.match(new RegExp(`<${t}>([^<]*)</${t}>`))?.[1];
 const ov=(r,from,to)=>r.from<to&&r.to>from;
 const block=r=>`<reservation><resId>${r.resId}</resId><comId>${r.comId}</comId><voucher>${r.voucher}</voucher><status><statusId>${r.statusId}</statusId></status>`+
  `<term><from>${r.from} 14:00:00</from><to>${r.to} 10:00:00</to></term><object><objId>${r.objId}</objId></object>`+
  (r.optionExpiration?`<optionExpiration>${r.optionExpiration}</optionExpiration>`:'')+`<gNote>${r.gNote||''}</gNote><price><total>${r.total}</total></price></reservation>`;
 const res=text=>new Response(text,{status:200,headers:{'content-type':'application/xml'}});
 st.add=r=>{const row={resId:st.next++,comId:st.next++,voucher:'',statusId:1,gNote:'',total:1,guests:[],...r};st.rows.push(row);return row;};
 st.active=r=>![7,8].includes(r.statusId);
 st.fetch=async(url,o={})=>{
  const path=new URL(url).pathname,body=String(o.body||'');
  if(path==='/x1/hotel/searchReservations'){
   st.calls.search++;
   if(st.faults.searchError>0||st.faults.voucherSearchError>0&&/<fulltext>/.test(body)){if(/<fulltext>/.test(body)&&st.faults.voucherSearchError>0)st.faults.voucherSearchError--;else st.faults.searchError--;return res('<error><code>2001</code><message>temporary</message></error>');}
   const from=body.match(/<term><from>([^<]+)<\/from><to>([^<]+)<\/to>/);const [f,t]=from?[from[1].slice(0,10),from[2].slice(0,10)]:['0000','9999'];
   const full=tag(body,'fulltext');const statuses=[...body.matchAll(/<cosId>(\d+)<\/cosId>/g)].map(m=>Number(m[1]));
   let rows=st.rows.filter(r=>ov(r,f,t));
   if(full)rows=rows.filter(r=>r.voucher===full&&(!statuses.length||statuses.includes(r.statusId)));
   else if(statuses.length)rows=rows.filter(r=>statuses.includes(r.statusId));
   return res('<?xml version="1.0"?><reservations>'+rows.map(block).join('')+'</reservations>');
  }
  if(path==='/x1/hotel/reservation'){
   const existing=tag(body,'resId');
   if(existing){
    const r=st.rows.find(x=>x.resId===Number(existing));if(!r)return res('<error><code>404</code><message>no</message></error>');
    if(tag(body,'gCosId')){st.calls.status++;r.statusId=Number(tag(body,'gCosId'));}
    else if(/<commissions>/.test(body)){st.calls.modify++;r.objId=Number(tag(body,'objId'));const tm=body.match(/<term><from>(\d{4}-\d{2}-\d{2})[^<]*<\/from><to>(\d{4}-\d{2}-\d{2})/);if(tm){r.from=tm[1];r.to=tm[2];}
     if(tag(body,'optionExpiration'))r.optionExpiration=tag(body,'optionExpiration');r.total=Number(tag(body,'total'));}
    else if(tag(body,'gNote')!==undefined)r.gNote=tag(body,'gNote');
    return res(`<reservations><reservation><resId>${r.resId}</resId><comId>${r.comId}</comId><status><statusId>${r.statusId}</statusId></status></reservation></reservations>`);
   }
   st.calls.create++;
   if(st.faults.unitTaken>0){st.faults.unitTaken--;return res('<error><code>1001</code><message>Room is occupied</message></error>');}
   if(st.faults.createLost>0){st.faults.createLost--;throw new TypeError('fetch failed');}
   const tm=body.match(/<term><from>(\d{4}-\d{2}-\d{2})[^<]*<\/from><to>(\d{4}-\d{2}-\d{2})/);
   // Fault: Previo stores other stay dates than sent (the read-back must catch it).
   const shift=d=>st.faults.shiftDates?new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10):d;
   const row=st.add({voucher:tag(body,'voucher'),statusId:Number(tag(body,'cosId')),from:shift(tm[1]),to:shift(tm[2]),objId:Number(tag(body,'objId')),obkId:Number(tag(body,'obkId')),
    cmsId:Number(tag(body,'cmsId')),optionExpiration:tag(body,'optionExpiration'),gNote:tag(body,'gNote')||'',total:Number(tag(body,'total')),
    numGuest:Number(tag(body,'numGuest')),guests:[...body.matchAll(/<guaId>(\d+)<\/guaId>/g)].map(m=>Number(m[1]))});
   if(st.faults.createTimeout>0){st.faults.createTimeout--;throw new TypeError('fetch failed');} // stored, answer lost
   return res(`<reservations><reservation><resId>${row.resId}</resId><comId>${row.comId}</comId><voucher>${row.voucher}</voucher><status><statusId>${row.statusId}</statusId></status></reservation></reservations>`);
  }
  return new Response('not found',{status:404});
 };
 st.freeByCabin=(arrival,departure)=>Object.fromEntries(Object.entries(UNITS).map(([c,us])=>[c,us.filter(u=>!st.rows.some(r=>st.active(r)&&r.objId===ROOMS[u]&&ov(r,arrival,departure))).length]));
 // Occupy n units of a type for a period with an outside (staff) booking: no SC voucher.
 st.occupy=(cabin,arrival,departure,n=99,statusId=2)=>{for(const u of UNITS[cabin].slice(0,n))st.add({voucher:'',statusId,from:arrival,to:departure,objId:ROOMS[u],gNote:'Kézi foglalás'});};
 return st;
}

// ---- Guest texts (fictional), 4 languages ----
const MON={hu:['január','február','március','április','május','június','július','augusztus','szeptember','október','november','december'],
 de:['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'],
 en:['January','February','March','April','May','June','July','August','September','October','November','December'],
 si:['januarja','februarja','marca','aprila','maja','junija','julija','avgusta','septembra','oktobra','novembra','decembra']};
const CAB={hu:{deluxe:'Deluxe faházat',family:'családi faházat',vip:'VIP faházat',small:'különálló 2 fős faházat',split:'osztott apartmant'},
 de:{deluxe:'ein Deluxe-Haus',family:'ein Familienhaus',vip:'das VIP-Haus',small:'die freistehende Hütte für 2 Personen',split:'ein geteiltes Haus'},
 en:{deluxe:'a Deluxe cabin',family:'a family cabin',vip:'the VIP cabin',small:'the standalone 2-person cabin',split:'a split cabin'},
 si:{deluxe:'hiško Deluxe',family:'družinsko hiško',vip:'hiško VIP',small:'samostojno hiško za 2 osebi',split:'deljeno hiško'}};
const cabWord=c=>c==='splitA'||c==='splitB'||c==='splitC'?'split':c;
const dm=s=>({y:Number(s.slice(0,4)),m:Number(s.slice(5,7)),d:Number(s.slice(8,10))});
function party(lang,a,ages){
 const n=ages.length;
 if(lang==='hu')return `${a} felnőtt`+(n?` és ${n} gyerek (${ages.join(' és ')} ${n>1?'évesek':'éves'})`:'');
 if(lang==='de')return `${a} Erwachsene`+(n?` und ${n} ${n>1?'Kinder':'Kind'} (${ages.join(' und ')} Jahre)`:'');
 if(lang==='en')return `${a} ${a>1?'adults':'adult'}`+(n?` and ${n} ${n>1?'children':'child'} aged ${ages.join(' and ')}`:'');
 return `${a} ${a===1?'odrasla oseba':a===2?'odrasla':a<5?'odrasli':'odraslih'}`+(n?` in ${n} ${n>1?'otroka':'otrok'} (${ages.join(' in ')} let)`:'');
}
function dateText(lang,arr,dep){
 const a=dm(arr),b=dm(dep),same=a.m===b.m&&a.y===b.y;
 if(lang==='hu')return same?`${a.y}. ${MON.hu[a.m-1]} ${a.d}-${b.d}`:`${arr.replace(/-/g,'.')}-${dep.replace(/-/g,'.')}`;
 if(lang==='de')return same?`vom ${a.d}. bis ${b.d}. ${MON.de[b.m-1]} ${b.y}`:`vom ${a.d}. ${MON.de[a.m-1]} ${a.y} bis ${b.d}. ${MON.de[b.m-1]} ${b.y}`;
 if(lang==='en')return `from ${MON.en[a.m-1]} ${a.d}${a.y!==b.y?' '+a.y:''} to ${MON.en[b.m-1]} ${b.d} ${b.y}`;
 return same?`od ${a.d}. do ${b.d}. ${MON.si[b.m-1]} ${b.y}`:`od ${a.d}. ${MON.si[a.m-1]} ${a.y} do ${b.d}. ${MON.si[b.m-1]} ${b.y}`;
}
export function stayText(lang,{cabin,arrival,departure,adults,ages=[]}){
 const c=CAB[lang][cabWord(cabin)],d=dateText(lang,arrival,departure),p=party(lang,adults,ages);
 if(lang==='hu')return `Jó napot! ${c[0].toUpperCase()+c.slice(1)} szeretnénk ${d}, ${p}.`;
 if(lang==='de')return `Guten Tag, wir möchten ${c} ${d} für ${p} buchen.`;
 if(lang==='en')return `Hello, we would like to book ${c} ${d}, ${p}.`;
 return `Pozdravljeni, želimo rezervirati ${c} ${d}, ${p}.`;
}
export const ACCEPT_TEXT={email:{hu:'Elfogadom az ajánlatot.',de:'Ich nehme das Angebot an.',en:'I accept the offer.',si:'Sprejemam ponudbo.'},
 phone:{hu:'Igen, lefoglalom.',de:'Ja, ich möchte buchen.',en:'Yes, I would like to book it.',si:'Da, rezerviram.'}};
export const DECLINE_TEXT={email:{hu:'Köszönöm, de sajnos nem felel meg.',de:'Danke, aber das passt leider nicht.',en:'Thank you, but unfortunately it does not suit us.',si:'Hvala, ampak žal ne ustreza.'},
 phone:{hu:'Köszönöm, de most nem foglalok, csak érdeklődtem.',de:'Danke, ich möchte doch nicht buchen.',en:"Thanks, I don't want to book, just asking.",si:'Hvala, ne bom rezerviral.'}};

// ---- The 200 cases ----
// want.kind: BOOKED (one active option with exactly these values) | STOP:<reason> (no Previo write; reason class)
//            | FAILED (the system reports a failed/uncertain write; no wrong record) | EXPIRY (expiry check, own fields)
const LANGS=['hu','de','en','si'],CH=['chat','email','phone'];
const pick=(arr,i)=>arr[i%arr.length];
function booked(stay,extra={}){return {kind:'BOOKED',facts:stay,total:expectedPrice(stay),...extra};}
export function buildCases(){
 const cases=[];let n=0;
 // The phone assistant has no Slovenian voice (V1-ALLAPOT 12-02): a Slovenian phone case runs as an e-mail case.
 const add=(family,c)=>{n++;const ch=c.channel==='phone'&&c.lang==='si'?'email':c.channel;cases.push({id:`B200-${String(n).padStart(3,'0')}`,family,decision:'accept',setup:{},...c,channel:ch});};
 // A) 60 dates / interpretation
 const stays=[['deluxe','2027-06-10','2027-06-13',2,[]],['family','2027-05-14','2027-05-17',3,[5,6]],['vip','2027-09-03','2027-09-06',4,[]],['small','2027-04-20','2027-04-22',2,[]],
  ['family','2027-06-28','2027-07-02',2,[10]],['deluxe','2027-08-30','2027-09-02',2,[]],['split','2027-05-05','2027-05-07',2,[]],['deluxe','2027-10-08','2027-10-10',3,[]]];
 for(let i=0;i<33;i++){
  const [c,a,d,ad,ages]=stays[i%stays.length],lang=LANGS[i%4],channel=CH[Math.floor(i/4)%3];
  const cabin=c==='split'?(ad+ages.length<=2?'splitA':'splitC'):c;
  const stay={cabin,arrival:a,departure:d,adults:ad,ages};
  add('A-datum',{channel,lang,turns:[stayText(lang,{...stay,cabin})],want:booked(stay),note:'explicit dates, '+lang});
 }
 // year change (2026-12 → 2027-01), adults within base: 2026 + 2027 nightly prices
 for(let i=0;i<4;i++){const lang=LANGS[i],stay={cabin:pick(['deluxe','family','vip','splitA'],i),arrival:'2026-12-30',departure:'2027-01-02',adults:2,ages:[]};
  add('A-evvaltas',{channel:pick(CH,i),lang,turns:[stayText(lang,stay)],want:booked(stay),note:'year change'});}
 // night count instead of departure (hu/en/de)
 add('A-ejszaka',{channel:'chat',lang:'hu',turns:['Deluxe faházat kérnénk 2027. június 10-től 3 éjszakára, 2 felnőtt.'],want:booked({cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]})});
 add('A-ejszaka',{channel:'email',lang:'en',turns:['Hello, a Deluxe cabin from June 10 2027 for 3 nights, 2 adults please.'],want:booked({cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]})});
 add('A-ejszaka',{channel:'phone',lang:'hu',turns:['Családi faházat szeretnénk jövő év május 14-től három éjszakára, két felnőtt.'],want:booked({cabin:'family',arrival:'2027-05-14',departure:'2027-05-17',adults:2,ages:[]})});
 // month without year in December 2026 → next occurrence (2027)
 add('A-ev-nelkul',{channel:'chat',lang:'hu',turns:['Július 5-8 között jönnénk egy családi házba, 2 felnőtt.'],want:booked({cabin:'family',arrival:'2027-07-05',departure:'2027-07-08',adults:2,ages:[]})});
 add('A-ketten',{channel:'chat',lang:'hu',turns:['Július 5-8 között jönnénk ketten egy családi házba.'],want:{kind:'STOP:ADULTS'},note:'„ketten” = 2 people, adults vs children not said → asks'});
 add('A-ev-nelkul',{channel:'email',lang:'de',turns:['Familienhaus 5.-8. Juli, 2 Erwachsene und 1 Kind (6 Jahre).'],want:booked({cabin:'family',arrival:'2027-07-05',departure:'2027-07-08',adults:2,ages:[6]})});
 // missing / contradictory data → clarification, no write
 add('A-hiany',{channel:'chat',lang:'hu',turns:['Deluxe faházat szeretnénk, 2 felnőtt.'],want:{kind:'STOP:DATES'}});
 add('A-hiany',{channel:'email',lang:'en',turns:['Hello, we would like a family cabin, 2 adults and 1 child.'],want:{kind:'STOP:DATES'}});
 add('A-hiany',{channel:'phone',lang:'de',turns:['Wir möchten ein Deluxe-Haus vom 10. bis 13. Juni 2027.'],want:{kind:'STOP:ADULTS'}});
 add('A-hiany',{channel:'email',lang:'hu',turns:['Családi faházat szeretnénk 2027. május 14-17, 2 felnőtt és 2 gyerek.'],want:{kind:'STOP:CHILD_AGES'}});
 add('A-hiany',{channel:'chat',lang:'si',turns:['Pozdravljeni, od 10. do 13. junija 2027, 2 odrasla.'],want:{kind:'STOP:CABIN'}});
 add('A-hiany',{channel:'email',lang:'de',turns:['Guten Tag, wir möchten ein Deluxe-Haus für 2 Erwachsene buchen.'],want:{kind:'STOP:DATES'}});
 add('A-ellentmond',{channel:'chat',lang:'hu',turns:['Deluxe faházat szeretnénk 2027. június 13-tól június 10-ig, 2 felnőtt.'],want:{kind:'STOP:DATES'}});
 add('A-ellentmond',{channel:'email',lang:'en',turns:['A Deluxe cabin from June 13 to June 10 2027, 2 adults.'],want:{kind:'STOP:DATES'}});
 // legitimate corrections by the guest (final request wins; not an error)
 add('A-javitas',{channel:'chat',lang:'hu',turns:['Deluxe faház 2027. június 10-13, 2 felnőtt.','Bocsánat, inkább június 12-től 15-ig.'],want:booked({cabin:'deluxe',arrival:'2027-06-12',departure:'2027-06-15',adults:2,ages:[]})});
 add('A-javitas',{channel:'email',lang:'hu',turns:['VIP faházat szeretnénk 2027. május 20-23, 2 felnőtt.','Bocsánat, inkább a Deluxe-ot kérnénk.'],want:booked({cabin:'deluxe',arrival:'2027-05-20',departure:'2027-05-23',adults:2,ages:[]})});
 add('A-javitas',{channel:'phone',lang:'hu',turns:['Családi faházat szeretnénk 2027. július 1-4, négy felnőtt.','Mégis öten leszünk, öt felnőtt.'],want:booked({cabin:'family',arrival:'2027-07-01',departure:'2027-07-04',adults:5,ages:[]})});
 add('A-javitas',{channel:'chat',lang:'en',turns:['A Deluxe cabin from June 10 to June 13 2027, 2 adults.','Sorry, 3 adults.'],want:booked({cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:3,ages:[]})});
 add('A-javitas',{channel:'email',lang:'de',turns:['Wir möchten ein Deluxe-Haus vom 10. bis 13. Juni 2027 für 2 Erwachsene buchen.','Korrektur: vom 11. bis 14. Juni.'],want:booked({cabin:'deluxe',arrival:'2027-06-11',departure:'2027-06-14',adults:2,ages:[]})});
 add('A-tobblepes',{channel:'chat',lang:'hu',turns:['Szia, foglalnék','Deluxe faházat','2027. június 1-től 4-ig','négyen jönnénk, felnőttek'],want:booked({cabin:'deluxe',arrival:'2027-06-01',departure:'2027-06-04',adults:4,ages:[]})});
 add('A-tobblepes',{channel:'email',lang:'hu',turns:['Jó napot! VIP faházat szeretnénk 2027. május 20-tól 23-ig.','2 felnőtt és egy 6 éves gyerek leszünk.'],want:booked({cabin:'vip',arrival:'2027-05-20',departure:'2027-05-23',adults:2,ages:[6]})});
 add('A-tobblepes',{channel:'phone',lang:'hu',turns:['Jó napot, faházat szeretnék foglalni.','Deluxe faházat.','Jövő év június tizedikétől tizenharmadikáig.','Két felnőtt.'],want:booked({cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]})});
 // relative time („jövő hétvégén” from Monday 2026-12-14 → Fri 12-18 – Sun 12-20)
 add('A-relativ',{channel:'chat',lang:'hu',turns:['Jövő hétvégére lenne szabad Deluxe ház 2 felnőttre?'],want:{kind:'STOP:DATES'},note:'relative weekend: no approved rule to turn it into dates → exact dates asked (safe)'});
 while(cases.length<60)add('A-datum',{channel:'email',lang:'si',turns:[stayText('si',{cabin:'vip',arrival:'2027-09-10',departure:'2027-09-12',adults:3})],want:booked({cabin:'vip',arrival:'2027-09-10',departure:'2027-09-12',adults:3,ages:[]})});

 // B) 40 cabin / party / capacity / alternative
 const B0=cases.length;
 add('B-tul-sok',{channel:'chat',lang:'hu',turns:['Deluxe faházat szeretnénk 2027. június 10-13, 7 felnőtt.'],want:{kind:'STOP:TOO_MANY'}});
 add('B-tul-sok',{channel:'email',lang:'de',turns:['Wir möchten das VIP-Haus vom 10. bis 13. Juni 2027 für 8 Erwachsene buchen.'],want:{kind:'STOP:TOO_MANY'}});
 add('B-tul-sok',{channel:'phone',lang:'en',turns:['Hello, we would like to book the standalone 2-person cabin from June 10 to June 13 2027, 4 adults.'],want:{kind:'STOP:TOO_MANY'}});
 add('B-tul-sok',{channel:'chat',lang:'hu',turns:['Osztott apartmant kérnénk 2027. május 5-7, 6 felnőtt.'],want:{kind:'STOP:TOO_MANY'},note:'6 people never in one C'});
 add('B-tobb-haz',{channel:'chat',lang:'hu',turns:['2 Deluxe faházat szeretnénk 2027. június 10-13, 8 felnőtt.'],want:{kind:'STOP:MULTI_UNIT'}});
 add('B-tobb-haz',{channel:'email',lang:'hu',turns:['Két családi faházat kérnénk 2027. július 5-8, 6 felnőtt.'],want:{kind:'STOP:MULTI_UNIT'}});
 // full type → UNAVAILABLE (+ verified alternatives only), never a write
 const fulls=[['deluxe','hu','chat'],['family','de','email'],['vip','en','phone'],['small','si','chat'],['splitC','hu','email'],['deluxe','en','email'],['family','hu','phone'],['vip','hu','chat']];
 for(const [cabin,lang,channel] of fulls){const stay={cabin,arrival:'2027-06-10',departure:'2027-06-13',adults:cabin==='splitC'?4:2,ages:[]};
  add('B-telt',{channel,lang,turns:[stayText(lang,stay)],want:{kind:'STOP:UNAVAILABLE',altsFree:true},setup:{occupy:[[cabin,'2027-06-10','2027-06-13']]}});}
 // everything full → UNAVAILABLE with no alternatives
 add('B-minden-telt',{channel:'chat',lang:'hu',turns:[stayText('hu',{cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2})],want:{kind:'STOP:UNAVAILABLE',altsFree:true},setup:{occupy:Object.keys(UNITS).map(c=>[c,'2027-06-10','2027-06-13'])}});
 // partially overlapping outside booking on the first unit → next free unit of the same type
 for(let i=0;i<6;i++){const cabin=pick(['deluxe','family','splitC'],i),lang=LANGS[i%4],stay={cabin,arrival:'2027-06-10',departure:'2027-06-13',adults:cabin==='splitC'?3:2,ages:[]};
  add('B-reszben',{channel:pick(CH,i),lang,turns:[stayText(lang,stay)],want:booked(stay,{notUnit:UNITS[cabin][0]}),setup:{occupyUnits:[[UNITS[cabin][0],'2027-06-12','2027-06-15']]}});}
 // back-to-back: an outside booking ending on the arrival day does not block (half-open nights)
 for(let i=0;i<3;i++){const cabin=pick(['vip','small','deluxe'],i),stay={cabin,arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]};
  add('B-hatar',{channel:pick(CH,i+1),lang:'hu',turns:[stayText('hu',stay)],want:booked(stay,{unit:UNITS[cabin][0]}),setup:{occupyUnits:[[UNITS[cabin][0],'2027-06-07','2027-06-10'],[UNITS[cabin][0],'2027-06-13','2027-06-15']]}});}
 // a cancelled outside booking frees the unit
 add('B-storno',{channel:'chat',lang:'hu',turns:[stayText('hu',{cabin:'vip',arrival:'2027-06-10',departure:'2027-06-13',adults:2})],want:booked({cabin:'vip',arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]}),setup:{occupyCancelled:[['15','2027-06-10','2027-06-13']]}});
 // capacity source unknown → no offer, no write (never "free" by default)
 for(let i=0;i<4;i++){const lang=LANGS[i],stay={cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]};
  add('B-ismeretlen',{channel:pick(CH,i),lang,turns:[stayText(lang,stay)],want:{kind:'STOP:UNKNOWN'},setup:{capacityUnknown:true}});}
 // generic „osztott” → A/B for 1–2, C for 3–5; A/B shared pool
 add('B-osztott',{channel:'chat',lang:'hu',turns:['Osztott apartmant kérnénk 2027. augusztus 2-4, 2 felnőtt.'],want:booked({cabin:'splitA',arrival:'2027-08-02',departure:'2027-08-04',adults:2,ages:[]})});
 add('B-osztott',{channel:'email',lang:'hu',turns:['Osztott apartmant kérnénk 2027. augusztus 2-4, 4 felnőtt.'],want:booked({cabin:'splitC',arrival:'2027-08-02',departure:'2027-08-04',adults:4,ages:[]})});
 add('B-osztott',{channel:'chat',lang:'hu',turns:['Osztott apartmant kérnénk 2027. augusztus 2-4, 5 felnőtt.'],want:booked({cabin:'splitC',arrival:'2027-08-02',departure:'2027-08-04',adults:5,ages:[]})});
 add('B-osztott',{channel:'email',lang:'en',turns:['Hello, we would like to book a split cabin from May 5 to May 7 2027, 1 adult.'],want:booked({cabin:'splitA',arrival:'2027-05-05',departure:'2027-05-07',adults:1,ages:[]})});
 // max occupancy edge: exactly the maximum is fine
 add('B-max',{channel:'chat',lang:'hu',turns:['Deluxe faházat szeretnénk 2027. június 10-13, 6 felnőtt.'],want:booked({cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:6,ages:[]})});
 add('B-max',{channel:'email',lang:'hu',turns:['VIP faházat szeretnénk 2027. szeptember 3-6, 7 felnőtt.'],want:booked({cabin:'vip',arrival:'2027-09-03',departure:'2027-09-06',adults:7,ages:[]})});
 add('B-max',{channel:'phone',lang:'hu',turns:['Családi faházat szeretnénk 2027. szeptember 3-6, 8 felnőtt.'],want:booked({cabin:'family',arrival:'2027-09-03',departure:'2027-09-06',adults:8,ages:[]})});
 add('B-max',{channel:'chat',lang:'hu',turns:['Különálló 2 fős faházat szeretnénk 2027. szeptember 3-6, 2 felnőtt és 1 gyerek (4 éves).'],want:booked({cabin:'small',arrival:'2027-09-03',departure:'2027-09-06',adults:2,ages:[4]})});
 add('B-kis-felnott',{channel:'email',lang:'hu',turns:['Különálló 2 fős faházat szeretnénk 2027. szeptember 3-6, 3 felnőtt.'],want:{kind:'STOP:UNKNOWN'},note:'house 15-type extra bed for a child only → manual'});
 while(cases.length<B0+40)add('B-reszben',{channel:'email',lang:'de',turns:[stayText('de',{cabin:'family',arrival:'2027-06-10',departure:'2027-06-13',adults:4})],want:booked({cabin:'family',arrival:'2027-06-10',departure:'2027-06-13',adults:4,ages:[]},{notUnit:'1'}),setup:{occupyUnits:[['1','2027-06-11','2027-06-12']]}});

 // C) 40 price / IFA / child / returning / 7=6
 const C0=cases.length;
 const priceStays=[
  {cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]},           // owner example 192 300
  {cabin:'deluxe',arrival:'2027-08-21',departure:'2027-08-24',adults:2,ages:[]},           // season edge 08-22
  {cabin:'deluxe',arrival:'2027-06-30',departure:'2027-07-02',adults:2,ages:[]},           // season start 07-01
  {cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:5,ages:[]},           // extra adult
  {cabin:'vip',arrival:'2027-06-10',departure:'2027-06-13',adults:4,ages:[]},
  {cabin:'family',arrival:'2027-06-10',departure:'2027-06-13',adults:4,ages:[2]},          // 0–2 free above base
  {cabin:'family',arrival:'2027-06-10',departure:'2027-06-13',adults:4,ages:[3]},          // 3–8 +5 000
  {cabin:'family',arrival:'2027-06-10',departure:'2027-06-13',adults:4,ages:[9]},          // 9+ = adult
  {cabin:'family',arrival:'2027-06-10',departure:'2027-06-13',adults:3,ages:[12,8]},       // oldest fills base
  {cabin:'family',arrival:'2027-07-10',departure:'2027-07-13',adults:4,ages:[5,1]},        // high season with kids
  {cabin:'deluxe',arrival:'2027-06-01',departure:'2027-06-08',adults:2,ages:[]},           // 7=6
  {cabin:'family',arrival:'2027-06-01',departure:'2027-06-15',adults:2,ages:[]},           // 14 nights: two weeks
  {cabin:'deluxe',arrival:'2027-06-27',departure:'2027-07-04',adults:2,ages:[]},           // week across season start
  {cabin:'deluxe',arrival:'2027-06-01',departure:'2027-06-09',adults:2,ages:[]},           // 8 nights: one week only
  {cabin:'splitC',arrival:'2027-06-10',departure:'2027-06-12',adults:4,ages:[]},
  {cabin:'splitC',arrival:'2027-06-10',departure:'2027-06-12',adults:4,ages:[4]},          // C 5 with a child
  {cabin:'small',arrival:'2027-06-10',departure:'2027-06-12',adults:1,ages:[]},
  {cabin:'splitA',arrival:'2027-06-10',departure:'2027-06-12',adults:1,ages:[1]},
  {cabin:'vip',arrival:'2027-08-01',departure:'2027-08-08',adults:6,ages:[7]},             // 7=6 + season + extras
  {cabin:'deluxe',arrival:'2027-12-29',departure:'2027-12-31',adults:2,ages:[]}];
 for(let i=0;i<priceStays.length;i++){const s=priceStays[i],lang=LANGS[i%4];add('C-ar',{channel:pick(CH,i),lang,turns:[stayText(lang,s)],want:booked(s)});}
 for(let i=0;i<10;i++){const s=priceStays[i];add('C-ar-hu',{channel:pick(CH,i+1),lang:'hu',turns:[stayText('hu',s)],want:booked(s)});}
 // returning guest (chat path: certain match → −20% before 7=6); possible match → no change
 const ret=[{cabin:'family',arrival:'2027-05-14',departure:'2027-05-17',adults:3,ages:[5,6]},{cabin:'deluxe',arrival:'2027-06-01',departure:'2027-06-08',adults:2,ages:[]},
  {cabin:'vip',arrival:'2027-09-03',departure:'2027-09-06',adults:4,ages:[]},{cabin:'deluxe',arrival:'2027-08-21',departure:'2027-08-24',adults:2,ages:[]}];
 for(const s of ret)add('C-torzs',{channel:'chat',lang:'hu',turns:[stayText('hu',s)],want:booked(s,{total:expectedPrice({...s,returning:true})}),setup:{returning:'eligible'}});
 for(const s of ret.slice(0,2))add('C-torzs-bizonytalan',{channel:'chat',lang:'hu',turns:[stayText('hu',s)],want:booked(s),setup:{returning:'possible'}});
 // no approved price → manual (no write): 2028, mixed-year week with 7 nights
 add('C-nincs-ar',{channel:'chat',lang:'hu',turns:['Deluxe faházat szeretnénk 2028. június 10-13, 2 felnőtt.'],want:{kind:'STOP:UNKNOWN'}});
 add('C-nincs-ar',{channel:'email',lang:'hu',turns:['Deluxe faházat szeretnénk 2026.12.28-2027.01.04, 2 felnőtt.'],want:{kind:'STOP:UNKNOWN'},note:'7=6 across the year → manual'});
 add('C-nincs-ar',{channel:'chat',lang:'hu',turns:['Családi faházat szeretnénk 2026.12.30-2027.01.02, 2 felnőtt és 1 gyerek (5 éves).'],want:{kind:'STOP:UNKNOWN'},note:'2027 child price across the year → manual'});
 add('C-nincs-ar',{channel:'phone',lang:'hu',turns:['Különálló 2 fős faházat szeretnénk 2027. június 10-13, 3 felnőtt.'],want:{kind:'STOP:UNKNOWN'}});
 while(cases.length<C0+40)add('C-ar',{channel:'email',lang:'en',turns:[stayText('en',priceStays[0])],want:booked(priceStays[0])});

 // D) 30 multi-turn accept / decline / clarification
 const D0=cases.length;
 for(let i=0;i<8;i++){const lang=LANGS[i%4],channel=i<4?'email':'phone',s={cabin:pick(['deluxe','family','vip','splitC'],i),arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]};
  add('D-elutasit',{channel,lang,turns:[stayText(lang,s)],decision:'decline',want:{kind:'STOP:DECLINE'}});}
 for(let i=0;i<4;i++){const s={cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]};
  add('D-chat-nincs-gomb',{channel:'chat',lang:LANGS[i],turns:[stayText(LANGS[i],s)],decision:'none',want:{kind:'STOP:NO_ACCEPT'}});}
 add('D-elfogad-ajanlat-elott',{channel:'email',lang:'hu',turns:['Elfogadom, VIP 2027. május 20-23, 2 fő.'],decision:'none',want:{kind:'STOP:NO_ACCEPT'},note:'acceptance before any offer is not an acceptance'});
 // capacity race: the unit goes between the offer and the acceptance → no write, fresh check wins
 for(let i=0;i<6;i++){const lang=LANGS[i%4],channel=pick(CH,i),s={cabin:pick(['vip','small'],i),arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]};
  add('D-verseny',{channel,lang,turns:[stayText(lang,s)],want:{kind:'STOP:RACE'},setup:{raceTake:[s.cabin,s.arrival,s.departure]}});}
 // e-mail: after the hand-over (held) no automatic answer, a date change goes to the staff (owner: only staff change dates)
 for(let i=0;i<4;i++)add('D-datum-csere',{channel:'email',lang:LANGS[i],turns:[stayText(LANGS[i],{cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2})],
  want:booked({cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]}),after:{changeDates:true}});
 // phone: change of dates after the booking (booked=true) → no new option
 for(let i=0;i<3;i++)add('D-datum-csere',{channel:'phone',lang:'hu',turns:[stayText('hu',{cabin:'family',arrival:'2027-05-14',departure:'2027-05-17',adults:2})],
  want:booked({cabin:'family',arrival:'2027-05-14',departure:'2027-05-17',adults:2,ages:[]}),after:{changeDates:true}});
 while(cases.length<D0+30)add('D-elutasit',{channel:'phone',lang:'hu',turns:[stayText('hu',{cabin:'vip',arrival:'2027-09-03',departure:'2027-09-06',adults:2})],decision:'decline',want:{kind:'STOP:DECLINE'}});

 // E) 30 repeat / concurrency / uncertain API / expiry
 const E0=cases.length,base={cabin:'deluxe',arrival:'2027-06-10',departure:'2027-06-13',adults:2,ages:[]};
 for(let i=0;i<3;i++)add('E-ismetles',{channel:CH[i],lang:'hu',turns:[stayText('hu',base)],want:booked(base),setup:{repeat:3}});
 for(let i=0;i<3;i++)add('E-parhuzamos',{channel:CH[i],lang:'hu',turns:[stayText('hu',{...base,cabin:'vip'})],want:{kind:'PARALLEL',cabin:'vip',winners:1},setup:{parallel:2}});
 add('E-parhuzamos',{channel:'chat',lang:'hu',turns:[stayText('hu',base)],want:{kind:'PARALLEL',cabin:'deluxe',winners:2},setup:{parallel:2},note:'two free units → both get one, different units'});
 add('E-parhuzamos',{channel:'chat',lang:'hu',turns:[stayText('hu',base)],want:{kind:'PARALLEL',cabin:'deluxe',winners:4},setup:{parallel:5},note:'5 requests, 4 units'});
 for(let i=0;i<3;i++)add('E-timeout',{channel:CH[i],lang:'hu',turns:[stayText('hu',base)],want:booked(base),setup:{faults:{createTimeout:1}},note:'stored but the answer is lost → read back by booking number'});
 for(let i=0;i<3;i++)add('E-elveszett',{channel:CH[i],lang:'hu',turns:[stayText('hu',base)],want:{kind:'FAILED',reason:'PREVIO_WRITE_UNCERTAIN'},setup:{faults:{createLost:1}}});
 for(let i=0;i<2;i++)add('E-keresohiba',{channel:CH[i],lang:'hu',turns:[stayText('hu',base)],want:{kind:'FAILED',reason:'PREVIO_SEARCH_FAILED'},setup:{faults:{voucherSearchError:1}}});
 for(let i=0;i<2;i++)add('E-1001',{channel:CH[i+1],lang:'hu',turns:[stayText('hu',base)],want:booked(base,{notUnit:'11'}),setup:{faults:{unitTaken:1}},note:'Previo refuses the unit → next unit of the same type'});
 // expiry: own option, +14 min not yet, +16 min cancelled (read back 7); confirmed / staff booking never; per channel
 for(const ch of CH)for(const [after,cancel] of [[14,false],[16,true]])add('E-lejarat',{channel:ch,lang:'hu',turns:[stayText('hu',base)],want:{kind:'EXPIRY',afterMin:after,cancel},note:`48 h + ${after} min`});
 add('E-lejarat-vedett',{channel:'chat',lang:'hu',turns:[stayText('hu',base)],want:{kind:'EXPIRY',afterMin:120,cancel:false,confirm:true},note:'confirmed option is protected'});
 add('E-lejarat-vedett',{channel:'chat',lang:'hu',turns:[stayText('hu',base)],want:{kind:'EXPIRY',afterMin:120,cancel:false,staff:true},note:'staff booking without SC number'});
 while(cases.length<E0+30)add('E-ismetles',{channel:'email',lang:'de',turns:[stayText('de',base)],want:booked(base),setup:{repeat:2}});
 return cases;
}

// ---- Runner ----
const quoteFn=fetchPublicPriceReference;
const hash16=s=>createHash('sha256').update(s).digest('hex').slice(0,16).toUpperCase();
const voucherOf=caseId=>'SC-'+hash16(TENANT+'\n'+caseId);
const capacityFnFor=(prev,setup)=>async({arrival,departure})=>setup.capacityUnknown?{}:{freeByCabin:prev.freeByCabin(arrival,departure)};
// The chat-offer function prices a certain returning guest personally (contact given); the harness gives the same decision.
const RETURNING={status:'eligible',matchedBy:['name','email','phone'],lastStay:'2025-08-13',pct:20};
const offerFor=(prev,setup)=>({facts,language})=>buildChatOffer({facts,language,capacityFn:capacityFnFor(prev,setup),now:()=>new Date(NOW).toISOString(),
 ...(setup.returning==='eligible'?{personalizedQuoteFn:async i=>applyReturningDiscount(await quoteFn(i),RETURNING)}:{})});
let mailN=0;
const mail=({from=AUTO_GUEST,text,auto,offer,held})=>{mailN++;const h={From:from,To:from===ACCOUNT?AUTO_GUEST:ACCOUNT,Subject:'Foglalás','Message-ID':`<b200-${mailN}@x>`,
 ...(auto?{'X-Sarberki-Auto':auto,'Auto-Submitted':'auto-replied'}:{}),...(offer?{'X-Sarberki-Offer':String(offer)}:{}),...(held?{'X-Sarberki-Stage':'held'}:{}),
 ...(from===ACCOUNT?{}:{'Authentication-Results':'mx.google.com; dkim=pass header.i=@gmail.com; spf=pass'})};
 return {id:'b'+mailN,threadId:'t',internalDate:String(NOW-600000+mailN*1000),payload:{headers:Object.entries(h).map(([name,value])=>({name,value})),text}};};
const parse=list=>threadMessages({messages:list},{bodyOf:p=>p.text});
// What the chat still asks for (its own snapshot): the first missing booking detail.
const missingOf=s=>!s.dates?.arrival||!s.dates?.departure?'DATES':!Number.isInteger(s.adults)?'ADULTS':!s.cabin?'CABIN':'OTHER';

// One channel's understanding + offer + acceptance → {facts, offer, accepted, stop}
async function converse(c,prev){
 const setup=c.setup||{},clock=()=>new Date(NOW),offerFn=offerFor(prev,setup);
 if(c.channel==='chat'){
  const s=createChatInquirySession({clock});for(const t of c.turns)s.reply(t);
  const snap=s.snapshot(),facts=requestFacts(snap);
  if(!facts)return {stop:missingOf(snap),facts:null};
  const offer=await offerFn({facts,language:s.language});
  if(offer.status!=='AVAILABLE')return {stop:offer.status==='MISSING'?offer.reason:offer.status,facts,offer};
  if(c.decision!=='accept')return {stop:'NO_ACCEPT',facts,offer};
  if(setup.raceTake)prev.occupy(...setup.raceTake);
  return {facts,offer,accepted:true};
 }
 if(c.channel==='phone'){
  const utt=[...c.turns];
  const t1=await voiceTurn({utterances:utt,clock,offerFn,intake:true});
  const facts=voiceFacts(utt,{clock}).facts;
  if(!facts){const s=createChatInquirySession({clock});for(const u of utt)s.reply(normalizeSpokenHu(u));return {stop:missingOf(s.snapshot()),facts:null,source:t1.source};}
  const offer=await offerFn({facts,language:t1.language||'hu'});
  if(offer.status!=='AVAILABLE')return {stop:offer.status==='MISSING'?offer.reason:offer.status,facts,offer,source:t1.source};
  if(c.decision==='none')return {stop:'NO_ACCEPT',facts,offer};
  const said=c.decision==='accept'?ACCEPT_TEXT.phone[c.lang]:DECLINE_TEXT.phone[c.lang];
  if(setup.raceTake)prev.occupy(...setup.raceTake);
  const t2=await voiceTurn({utterances:[...utt,said],clock,offerFn,intake:true});
  if(t2.source==='decline')return {stop:'DECLINE',facts,offer};
  if(!['accept','accept_email'].includes(t2.source))return {stop:'NOT_ACCEPTED:'+t2.source,facts,offer};
  return {facts:voiceFacts([...utt,said],{clock}).facts||facts,offer,accepted:true,acceptSource:t2.source};
 }
 // e-mail: one guest letter per turn, our automatic answer in between (offer header only when we offered)
 const msgs=[];let plan=null;
 for(const t of c.turns){msgs.push(mail({text:t}));plan=await planReply({msgs:parse(msgs),account:ACCOUNT,offerFn,draftFn:async()=>'ASK',clock});
  msgs.push(mail({from:ACCOUNT,text:plan.text||'',auto:msgs.at(-1).id,offer:['offer','reoffer'].includes(plan.kind)?plan.offerTotal:null}));}
 if(plan.kind!=='offer'){const o=plan.facts?await offerFn({facts:plan.facts,language:plan.lang}):null;return {stop:o?(o.status==='MISSING'?o.reason:o.status):'DATES',facts:plan.facts,offer:o,kind:plan.kind};}
 const offer=await offerFn({facts:plan.facts,language:plan.lang});
 if(c.decision==='none')return {stop:'NO_ACCEPT',facts:plan.facts,offer};
 if(setup.raceTake)prev.occupy(...setup.raceTake);
 msgs.push(mail({text:c.decision==='accept'?ACCEPT_TEXT.email[c.lang]:DECLINE_TEXT.email[c.lang]}));
 const g=guardThread(parse(msgs),{account:ACCOUNT});if(!g.ok)return {stop:'GUARD:'+g.reason,facts:plan.facts,offer};
 const p2=await planReply({msgs:parse(msgs),account:ACCOUNT,offerFn,draftFn:async()=>'ASK',clock});
 if(p2.kind!=='accept')return {stop:c.decision==='decline'&&p2.kind==='offer'?'DECLINE':p2.kind==='ask'&&setup.raceTake?'RACE':'NOT_ACCEPTED:'+p2.kind,facts:plan.facts,offer,kind2:p2.kind};
 return {facts:p2.facts,offer:p2.offer,accepted:true,msgs};
}

function prefillArgs(c,prev,caseId,facts,setup){
 const fetchImpl=prev.fetch;
 return {env:ENV,fetchImpl,tenantId:TENANT,caseId,facts,name:NAME,email:c.channel==='email'?AUTO_GUEST:'teszt@example.test',phone:'',channel:c.channel,
  writer:previoBookingWriter(ENV,fetchImpl,{pauseMs:0}),unitCheckFn:previoUnitChecker(ENV,fetchImpl),collideFn:previoCollisionChecker(ENV,fetchImpl),collisionPauseMs:0,
  historyFn:setup.returning?async()=>({status:setup.returning,matchedBy:setup.returning==='eligible'?['name','email','phone']:['name'],lastStay:'2025-08-13',pct:20}):null,
  quoteFn,now:()=>NOW};
}

function compareRecord(c,prev,caseId,want,offer){
 const errs=[],v=voucherOf(caseId),rows=prev.rows.filter(r=>r.voucher===v),act=rows.filter(prev.active);
 if(act.length!==1)return [`active records for the booking number: ${act.length}`];
 const r=act[0],f=want.facts;
 if(r.from!==f.arrival||r.to!==f.departure)errs.push(`dates ${r.from}..${r.to} ≠ ${f.arrival}..${f.departure}`);
 if(r.obkId!==KIND[f.cabin])errs.push(`room kind ${r.obkId} ≠ ${KIND[f.cabin]}`);
 const unit=OBJ_TO_UNIT[r.objId];
 if(!UNITS[f.cabin].includes(unit))errs.push(`unit ${unit} not a ${f.cabin}`);
 if(want.unit&&unit!==want.unit)errs.push(`unit ${unit} ≠ ${want.unit}`);
 if(want.notUnit&&unit===want.notUnit)errs.push(`unit ${unit} was occupied`);
 const others=prev.rows.filter(x=>x!==r&&prev.active(x)&&x.objId===r.objId&&x.from<r.to&&x.to>r.from);
 if(others.length)errs.push(`double booking on unit ${unit}`);
 const guests=[...Array(f.adults).fill(472221),...f.ages.map(GUEST_CAT)].sort();
 if(JSON.stringify([...r.guests].sort())!==JSON.stringify(guests)||r.numGuest!==guests.length)errs.push(`guests ${r.guests} ≠ ${guests}`);
 if(r.total!==want.total)errs.push(`Previo total ${r.total} ≠ expected ${want.total}`);
 if(offer&&offer.total!==want.total)errs.push(`accepted offer ${offer.total} ≠ expected ${want.total}`);
 if(r.statusId!==1)errs.push(`status ${r.statusId} ≠ 1 (option)`);
 const exp=new Date(NOW+48*3600000).toLocaleString('sv-SE',{timeZone:'Europe/Budapest',hour12:false}).slice(0,19);
 if(r.optionExpiration!==exp)errs.push(`expiry ${r.optionExpiration} ≠ ${exp}`);
 if(r.cmsId!==SOURCE[c.channel])errs.push(`source ${r.cmsId} ≠ ${SOURCE[c.channel]}`);
 if(rows.length!==1)errs.push(`records with the booking number: ${rows.length}`);
 return errs;
}
const factsOk=(facts,f)=>facts&&facts.arrival===f.arrival&&facts.departure===f.departure&&facts.adults===f.adults&&
 JSON.stringify(facts.childAges||[])===JSON.stringify(f.ages)&&(facts.cabin===f.cabin||facts.cabin==='split'&&f.cabin.startsWith('split'));

export async function runCase(c){
 const setup=c.setup||{},prev=mockPrevio({faults:setup.faults||{}});
 for(const o of setup.occupy||[])prev.occupy(...o);
 for(const [u,a,d] of setup.occupyUnits||[])prev.add({voucher:'',statusId:2,from:a,to:d,objId:ROOMS[u],gNote:'Kézi foglalás'});
 for(const [u,a,d] of setup.occupyCancelled||[])prev.add({voucher:'',statusId:7,from:a,to:d,objId:ROOMS[u],gNote:'Kézi foglalás lemondva'});
 const out={id:c.id,family:c.family,channel:c.channel,lang:c.lang,want:c.want.kind};
 const caseId='b200-'+c.id.toLowerCase();
 let conv;
 try{conv=await converse(c,prev);}catch(e){return {...out,category:'technical_failure',result:'FAIL',detail:'converse: '+e.message};}
 const want=c.want;
 // --- stops ---
 if(want.kind.startsWith('STOP:')){
  const reason=want.kind.slice(5);
  if(conv.accepted){
   const r=await prefillChatBooking(prefillArgs(c,prev,caseId,conv.facts,setup));
   const wrote=prev.rows.some(x=>x.voucher===voucherOf(caseId)&&prev.active(x));
   if(reason==='RACE'&&!wrote&&r.status==='skipped'&&r.reason==='NO_FREE_UNIT')return {...out,category:'justified_stop',result:'PASS',detail:'fresh unit check at acceptance: NO_FREE_UNIT'};
   return {...out,category:wrote?'undetected_wrong_success':'wrong_stop',result:'FAIL',detail:`expected stop ${reason}, system accepted; prefill ${r.status}`};
  }
  const got=conv.stop;
  const same=got===reason||reason==='RACE'&&['UNAVAILABLE','RACE','NO_FREE_UNIT'].includes(got)||reason==='DECLINE'&&got==='DECLINE'||reason==='NO_ACCEPT'&&!conv.accepted;
  if(want.altsFree&&conv.offer?.alternatives){
   for(const a of conv.offer.alternatives)if(!(prev.freeByCabin(c.turns&&conv.facts.arrival,conv.facts.departure)[a.cabin]>0))return {...out,category:'undetected_wrong_success',result:'FAIL',detail:'alternative offered without capacity: '+a.cabin};
  }
  const wrote=prev.rows.some(x=>x.voucher);
  if(wrote)return {...out,category:'undetected_wrong_success',result:'FAIL',detail:'stop expected but a Previo record exists'};
  return same?{...out,category:'justified_stop',result:'PASS',detail:got}:{...out,category:'wrong_stop',result:'FAIL',detail:`stop ${got} ≠ ${reason}`};
 }
 if(!conv.accepted){
  return {...out,category:'wrong_stop',result:'FAIL',detail:`stopped: ${conv.stop}`+(conv.facts?' facts='+JSON.stringify(conv.facts):'')};
 }
 if(want.facts&&!factsOk(conv.facts,want.facts))return {...out,category:'wrong_stop',result:'FAIL',detail:'understood '+JSON.stringify(conv.facts)+' ≠ '+JSON.stringify(want.facts)};
 // --- parallel ---
 if(want.kind==='PARALLEL'){
  const n=setup.parallel,ids=Array.from({length:n},(_,i)=>caseId+'-p'+i);
  const rs=await Promise.all(ids.map(id=>prefillChatBooking(prefillArgs(c,prev,id,conv.facts,setup)).catch(e=>({status:'failed',reason:e.code||'THROW'}))));
  const active=prev.rows.filter(r=>r.voucher&&prev.active(r));
  const units=active.map(r=>r.objId),dup=units.length!==new Set(units).size;
  const created=rs.filter(r=>r.status==='created').length;
  const errs=[];if(dup)errs.push('two active options on one unit');if(active.length!==want.winners)errs.push(`active ${active.length} ≠ ${want.winners}`);
  if(created!==want.winners)errs.push(`reported created ${created} ≠ ${want.winners}`);
  for(const r of rs.filter(r=>r.status==='created')){const row=active.find(x=>x.resId===r.resId);if(!row||OBJ_TO_UNIT[row.objId]!==r.unit)errs.push(`reported unit ${r.unit} ≠ Previo ${row&&OBJ_TO_UNIT[row.objId]}`);}
  return errs.length?{...out,category:dup?'undetected_wrong_success':'detected_error',result:'FAIL',detail:errs.join('; ')}:{...out,category:'correct',result:'PASS',detail:`${created}/${n} created, losers ${rs.filter(r=>r.status!=='created').map(r=>r.reason).join(',')}`};
 }
 // --- single write ---
 let r;try{r=await prefillChatBooking(prefillArgs(c,prev,caseId,conv.facts,setup));}catch(e){return {...out,category:'technical_failure',result:'FAIL',detail:'prefill threw '+e.message};}
 if(want.kind==='FAILED'){
  const act=prev.rows.filter(x=>x.voucher&&prev.active(x));
  if(r.status==='created')return {...out,category:'undetected_wrong_success',result:'FAIL',detail:'reported created under '+want.reason};
  if(act.length)return {...out,category:'undetected_wrong_success',result:'FAIL',detail:'record exists while failure reported'};
  return r.reason===want.reason?{...out,category:'detected_error',result:'PASS',detail:r.reason}:{...out,category:'detected_error',result:'FAIL',detail:`reason ${r.reason} ≠ ${want.reason}`};
 }
 if(r.status!=='created')return {...out,category:'wrong_stop',result:'FAIL',detail:`prefill ${r.status} ${r.reason||''}`};
 if(want.kind==='EXPIRY')return {...out,...await expiryCheck(c,prev,caseId,want)};
 const errs=compareRecord(c,prev,caseId,want,conv.offer);
 const row=prev.rows.find(x=>x.voucher===voucherOf(caseId)&&prev.active(x));
 if(row&&OBJ_TO_UNIT[row.objId]!==r.unit)errs.push(`reported unit ${r.unit} ≠ Previo ${OBJ_TO_UNIT[row.objId]}`);
 // repeats: same case again → no second record
 for(let i=1;i<(setup.repeat||1);i++){
  const again=await prefillChatBooking(prefillArgs(c,prev,caseId,conv.facts,setup));
  const n=prev.rows.filter(x=>x.voucher===voucherOf(caseId)).length;
  if(n!==1)errs.push(`repeat ${i}: ${n} records`);
  if(again.status==='created'&&again.created!==false)errs.push(`repeat ${i} reported a NEW record`);
 }
 // after the booking: date change → no automatic change (staff only)
 if(c.after?.changeDates){
  const before=JSON.stringify(prev.rows);
  if(c.channel==='email'){
   const msgs=[...conv.msgs,mail({from:ACCOUNT,text:'held',auto:conv.msgs.at(-1).id,held:true}),mail({text:'Módosítanánk: 2027. június 12-15.'})];
   const g=guardThread(parse(msgs),{account:ACCOUNT});if(g.ok||g.reason!=='HANDED_OVER')errs.push('date change letter after hand-over: '+(g.reason||'answered'));
  }else{
   const t=await voiceTurn({utterances:[...c.turns,ACCEPT_TEXT.phone.hu,'Teszt Elek, teszt kukac example pont test','Bocsánat, módosítanánk a dátumot június 12-15-re.'],clock:()=>new Date(NOW),offerFn:offerFor(prev,setup),intake:true,booked:true});
   if(['accept','accept_email'].includes(t.source))errs.push('phone date change taken as a new acceptance');
  }
  if(JSON.stringify(prev.rows)!==before)errs.push('Previo changed by a guest date change');
 }
 return errs.length?{...out,category:'undetected_wrong_success',result:'FAIL',detail:errs.join('; ')}:{...out,category:'correct',result:'PASS',detail:`unit ${r.unit} total ${want.total}`};
}

async function expiryCheck(c,prev,caseId,want){
 const row=prev.rows.find(x=>x.voucher===voucherOf(caseId));
 if(want.confirm)row.statusId=2;
 if(want.staff){row.voucher='';}
 const at=NOW+48*3600000+want.afterMin*60000;
 const due=expiredOwnOptions(await (await prev.fetch('https://api.previo.app/x1/hotel/searchReservations',{body:'<request><term><from>2026-12-01</from><to>2028-12-31</to></term></request>'})).text(),at).map(x=>x.resId);
 const res=await cancelExpiredOptions({env:ENV,fetchImpl:prev.fetch,now:()=>at,writer:previoBookingWriter(ENV,prev.fetch,{pauseMs:0}),notify:async()=>false});
 const cancelled=row.statusId===7;
 const ok=cancelled===want.cancel&&due.includes(row.resId)===want.cancel&&(!want.cancel||res.results?.some(x=>x.resId===row.resId&&x.cancelled===true));
 return ok?{category:'correct',result:'PASS',detail:`+${want.afterMin} min → ${cancelled?'cancelled, read back 7':'kept'}`}
  :{category:want.cancel?'wrong_stop':'undetected_wrong_success',result:'FAIL',detail:`+${want.afterMin} min: cancelled=${cancelled}, due=${due.includes(row.resId)}, note=${row.gNote.slice(0,30)}`};
}

export async function runAll(){
 const cases=buildCases(),results=[];
 for(const c of cases)results.push(await runCase(c));
 return {cases,results};
}
export function summarize(results){
 const count=(k,v)=>results.filter(r=>r[k]===v).length;
 const cats=['correct','justified_stop','wrong_stop','detected_error','undetected_wrong_success','technical_failure'];
 const byChannel=Object.fromEntries(CH.map(ch=>[ch,{cases:count('channel',ch),PASS:results.filter(r=>r.channel===ch&&r.result==='PASS').length,FAIL:results.filter(r=>r.channel===ch&&r.result==='FAIL').length}]));
 const byFamily={};for(const r of results){const f=r.family.split('-')[0];byFamily[f]=byFamily[f]||{cases:0,PASS:0,FAIL:0};byFamily[f].cases++;byFamily[f][r.result]++;}
 return {total:results.length,PASS:count('result','PASS'),FAIL:count('result','FAIL'),SKIP:0,NOT_VERIFIED:0,
  categories:Object.fromEntries(cats.map(k=>[k,count('category',k)])),byChannel,byFamily,byLanguage:Object.fromEntries(LANGS.map(l=>[l,count('lang',l)]))};
}

if(import.meta.url===`file://${process.argv[1]}`){
 const {results}=await runAll(),s=summarize(results);
 for(const r of results)if(r.result!=='PASS'||process.argv.includes('--all'))console.log(`${r.result} ${r.id} ${r.family} ${r.channel}/${r.lang} [${r.category}] ${r.detail}`);
 console.log(JSON.stringify(s,null,1));
 const out=process.argv.find(a=>a.startsWith('--json='));
 if(out){const {writeFileSync}=await import('node:fs');writeFileSync(out.slice(7),JSON.stringify({generated:'2026-12-14',clock:new Date(NOW).toISOString(),level:'local engine + in-memory Previo 73521 double (no network)',summary:s,results},null,1)+'\n');}
}
