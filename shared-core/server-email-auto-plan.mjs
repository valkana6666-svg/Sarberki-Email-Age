// Server-only (excluded from dist by the server- prefix).
// Owner 2026-12-07 (PERM-20261207-EMAIL-AUTO, „Igen, engedélyezem a fenti szűk körben.”; ChatGPT #9 7492867385): the
// automatic e-mail TEST chain. ONLY the owner's own address writing to the test mailbox, in the same Gmail thread,
// fictional data, Previo 73521 TEST. This module decides, for one Gmail thread, whether and what to answer; it reads
// and sends nothing itself (the scheduled function does, see docs/EMAIL-AUTO-TERV.md). It reuses the existing engine:
// the letters are read by the Gmail path's own extractor (extractServerMessage, follow-ups keep the known details), the
// offer comes from the chat's offer builder, acceptance uses the shared ACCEPT pattern. The final confirmation stays human.
import {ACCEPT} from './voice-turn.mjs';
import {callTubState,tubDayList} from './voice-tub.mjs';
import {extractServerMessage} from './server-message-extraction.mjs';
import {automatedMailReason} from './automated-mail-filter.mjs';
import {senderAddress} from '../gmail-policy.mjs';

export const EMAIL_AUTO_SWITCH='test-only';
export const AUTO_GUEST='valkana6666@gmail.com';
export const AUTO_HEADER='X-Sarberki-Auto',OFFER_HEADER='X-Sarberki-Offer',STAGE_HEADER='X-Sarberki-Stage';
export const MAX_AUTO_REPLIES=8;
const address=v=>senderAddress(v);
const header=(m,name)=>{const h=(m?.payload?.headers||[]).find(x=>String(x.name).toLowerCase()===name.toLowerCase());return h?String(h.value):'';};

// One Gmail thread (format=full) → its messages in order, with the fields the decision needs.
export function threadMessages(thread,{bodyOf}){
 return (thread?.messages||[]).slice().sort((a,b)=>Number(a.internalDate)-Number(b.internalDate)).map(m=>({
  id:m.id,threadId:m.threadId,at:new Date(Number(m.internalDate)||0).toISOString(),from:address(header(m,'From')),to:header(m,'To'),cc:header(m,'Cc'),bcc:header(m,'Bcc'),subject:header(m,'Subject'),
  rfcId:header(m,'Message-ID'),references:header(m,'References'),auth:header(m,'Authentication-Results')+' '+header(m,'ARC-Authentication-Results'),
  autoFor:header(m,AUTO_HEADER).trim(),offer:Number(header(m,OFFER_HEADER))||null,stage:header(m,STAGE_HEADER).trim(),
  headers:Object.fromEntries((m.payload?.headers||[]).map(h=>[String(h.name).toLowerCase(),h.value])),
  text:(()=>{try{return String(bodyOf(m.payload)||'');}catch{return '';}})()}));
}

// Whether the thread needs an automatic answer now. Every refusal is a fixed code (nothing is sent).
export function guardThread(msgs,{account}){
 if(!Array.isArray(msgs)||!msgs.length)return {ok:false,reason:'EMPTY_THREAD'};
 const last=msgs.at(-1),ours=msgs.filter(m=>m.from===account);
 if(last.from===account)return {ok:false,reason:'LAST_IS_OURS'};
 if(last.from!==AUTO_GUEST)return {ok:false,reason:'SENDER_NOT_ALLOWED'};
 // Every guest message of the thread must be from the allowed address (no third party joined the thread).
 if(msgs.some(m=>m.from!==account&&m.from!==AUTO_GUEST))return {ok:false,reason:'FOREIGN_SENDER_IN_THREAD'};
 const to=String(last.to).split(',').map(address).filter(Boolean);
 if(to.length!==1||to[0]!==account)return {ok:false,reason:'RECIPIENT_NOT_ALLOWED'};
 if(last.cc.trim()||last.bcc.trim())return {ok:false,reason:'CC_NOT_ALLOWED'};
 if(automatedMailReason(last.headers,{ownAddresses:[account],blockOwnSender:true}))return {ok:false,reason:'AUTOMATED_MESSAGE'};
 // Sender forgery: Google's own check of the incoming mail must show a passing gmail.com signature.
 if(!/dkim=pass[^;]*header\.(?:i=@?|d=)gmail\.com/i.test(last.auth))return {ok:false,reason:'SENDER_NOT_AUTHENTICATED'};
 if(ours.some(m=>m.autoFor===last.id))return {ok:false,reason:'ALREADY_ANSWERED'};
 // After the acceptance letter the thread belongs to the staff (final confirmation is human): no more automatic answers.
 if(ours.some(m=>m.stage==='held'))return {ok:false,reason:'HANDED_OVER'};
 if(ours.filter(m=>m.autoFor).length>=MAX_AUTO_REPLIES)return {ok:false,reason:'LOOP_LIMIT'};
 if(!last.text.trim())return {ok:false,reason:'EMPTY_TEXT'};
 return {ok:true,last};
}

// The guest's own words of a message: the quoted earlier letter („… ezt írta:”, „On … wrote:”, „>” lines) is dropped.
export function ownWords(text){
 const lines=String(text||'').replace(/\r/g,'').split('\n'),out=[];
 for(const l of lines){
  if(/^\s*>/.test(l))break;
  if(/(?:ezt írta|írta|wrote|schrieb|je napisal\p{L}*)\s*:\s*$/iu.test(l))break;
  if(/^-{2,}\s*(?:Original Message|Eredeti üzenet|Ursprüngliche Nachricht)/i.test(l))break;
  out.push(l);
 }
 return out.join('\n').trim();
}
// The chat engine reads short turns: a letter is cut into sentences of at most 1000 characters.
function turns(text){
 // Lines, not sentences: „vom 20. bis 23. Mai” must stay together. A longer line is cut at a sentence end before 1000.
 return ownWords(text).split(/\n+/).map(s=>s.trim()).filter(Boolean).flatMap(s=>s.match(/[\s\S]{1,1000}(?=\s|$)|[\s\S]{1,1000}/g)||[]).map(s=>s.trim()).filter(Boolean);
}

const T={
 hu:{hi:'Tisztelt Vendégünk!',accept:'Ha az ajánlat megfelel, kérjük, válaszoljon erre a levélre ezzel a szóval: „Elfogadom”. Ekkor 48 órás foglalási opciót hozunk létre Önnek, és munkatársunk személyesen felveszi Önnel a kapcsolatot.',
  changed:'Az ár vagy a szabad hely az ajánlat óta megváltozott. A friss ajánlat:',held:t=>`Köszönjük az elfogadást! 48 órás foglalási opciót hoztunk létre Önnek (${t} Ft). Munkatársunk személyesen fel fogja venni Önnel a kapcsolatot a foglalás véglegesítéséhez.`,
  failed:'Köszönjük, az elfogadását megkaptuk. Munkatársunk személyesen fel fogja venni Önnel a kapcsolatot a foglalás ügyében.',bye:'Üdvözlettel:\nSárberki Horgásztó'},
 de:{hi:'Sehr geehrter Gast,',accept:'Wenn Ihnen das Angebot passt, antworten Sie bitte auf diese E-Mail mit dem Wort „Annehmen”. Dann legen wir für Sie eine 48-stündige Buchungsoption an, und unser Team meldet sich persönlich bei Ihnen.',
  changed:'Preis oder Verfügbarkeit haben sich seit dem Angebot geändert. Das aktuelle Angebot:',held:t=>`Vielen Dank für Ihre Zusage! Wir haben für Sie eine 48-stündige Buchungsoption angelegt (${t} Ft). Unser Team wird sich persönlich bei Ihnen melden, um die Buchung abzuschließen.`,
  failed:'Vielen Dank, Ihre Zusage ist eingegangen. Unser Team wird sich wegen der Buchung persönlich bei Ihnen melden.',bye:'Mit freundlichen Grüßen\nSárberki Angelsee'},
 en:{hi:'Dear Guest,',accept:'If the offer suits you, please reply to this e-mail with the word “Accept”. We will then create a 48-hour booking option for you, and a member of our team will contact you personally.',
  changed:'The price or availability has changed since the offer. The current offer:',held:t=>`Thank you for accepting! We have created a 48-hour booking option for you (${t} HUF). A member of our team will contact you personally to finalise the booking.`,
  failed:'Thank you, we have received your acceptance. A member of our team will contact you personally about the booking.',bye:'Kind regards,\nSárberki Fishing Lake'},
 si:{hi:'Spoštovani gost,',accept:'Če vam ponudba ustreza, odgovorite na to sporočilo z besedo »Sprejmem«. Za vas bomo ustvarili 48-urno rezervacijsko opcijo, naš sodelavec pa vas bo osebno kontaktiral.',
  changed:'Cena ali razpoložljivost se je od ponudbe spremenila. Aktualna ponudba:',held:t=>`Hvala za sprejem ponudbe! Za vas smo ustvarili 48-urno rezervacijsko opcijo (${t} HUF). Naš sodelavec vas bo osebno kontaktiral glede dokončanja rezervacije.`,
  failed:'Hvala, vaš sprejem smo prejeli. Naš sodelavec vas bo glede rezervacije osebno kontaktiral.',bye:'Lep pozdrav,\nRibnik Sárberki'}};
// #9 7703009151 (200-case run): the natural sentences „I accept the offer.”, „Ich nehme das Angebot an.”, „Sprejemam ponudbo.”
// were re-offered instead of accepted. A negation still wins (DECLINE below).
const SPRACHE_ACCEPT=/^\s*(?:elfogadom|annehmen|accept|sprejmem)\b|(?<!\p{L})(?:(?:i|we)\s+(?:hereby\s+)?accept|(?:ich|wir)\s+nehmen?\s+(?:das|ihr|dieses|Ihr)\s+angebot\s+an|sprejema(?:m|mo)|sprejmemo)(?!\p{L})/iu;
// „nem felel meg”, „nem megfelelő”, „doch nicht”, „not accept”, „ne sprejmem” – never an acceptance.
const DECLINE=/(?<!\p{L})(?:nem|ne|nicht|kein\p{L}*|not|don'?t|no)(?!\p{L})/iu;
const huf=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
// Owner 2026-12-08: every automatic letter (except the final one after acceptance) asks for the Reply button, so the
// next letter stays in this thread – a separate new letter is a new case that the system cannot link.
export const REPLY_HINT={
 hu:'Az egyszerűbb ügyintézés érdekében kérjük, válaszát a „Válasz” gombbal, ebben a levélváltásban küldje el, így rendszerünk az előző üzenetekhez tudja kapcsolni.',
 de:'Für eine einfache Bearbeitung antworten Sie bitte über die Schaltfläche „Antworten“ in diesem E-Mail-Verlauf, damit unser System Ihre Nachricht den bisherigen zuordnen kann.',
 en:'To keep things simple, please send your reply using the “Reply” button in this e-mail conversation, so that our system can link it to the previous messages.',
 si:'Za enostavnejšo obravnavo nam prosimo odgovorite z gumbom »Odgovori« v tem sporočilu, da lahko naš sistem vaš odgovor poveže s prejšnjimi sporočili.'};
const letter=(lang,body,hint=true)=>[T[lang].hi,'',body.trim(),'',...(hint?[REPLY_HINT[lang],'']:[]),T[lang].bye].join('\n');

// Decide the answer for a guarded thread. offerFn({facts,language}) = the chat's buildChatOffer with fresh Previo TEST
// capacity and price; draftFn({texts,language}) = the e-mail draft engine's letter for an incomplete request.
// Returns {kind:'ask'|'offer'|'reoffer'|'accept'|'wait'|'info'|'skip', text, offerTotal?, facts?, offer?}.
// infoFn({text,language}) = the approved-facts assistant for a letter with no booking detail at all (null = no answer).
export const INFO_WINDOW_MS=30*60*1000;
// After an information answer (owner 2026-12-08: „maximum kérdezze meg, hogy szeretne foglalni”).
const BOOK_INVITE={
 hu:'Ha szeretne foglalni, írja meg az érkezés és a távozás napját, hány felnőtt és hány gyermek érkezik (a gyermekek életkorával), valamint a választott háztípust, és elküldjük az ajánlatunkat.',
 de:'Wenn Sie buchen möchten, schreiben Sie uns bitte das An- und Abreisedatum, die Anzahl der Erwachsenen und Kinder (mit Alter) sowie den gewünschten Haustyp – wir senden Ihnen dann unser Angebot.',
 en:'If you would like to book, please send us your arrival and departure dates, the number of adults and children (with their ages) and the accommodation type you prefer, and we will send you our offer.',
 si:'Če želite rezervirati, nam prosim sporočite datum prihoda in odhoda, število odraslih in otrok (s starostjo) ter želeno vrsto nastanitve, in poslali vam bomo ponudbo.'};
// Owner 2026-12-08 („kértem dézsát, de nem válaszolt”): a hot tub wish in the guest's letters (the same reading as on the
// phone) is confirmed in the offer with the days, guests and price, paid on site; after acceptance it goes into the
// option's Previo note. No wish → the offer's general line stays.
const fmt=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const TUB_LINE={
 hu:(t,days)=>days?`A dézsát is felírtuk: ${days}, ${t.persons} főre, 24 óránként ${fmt(t.per24h)} Ft, összesen ${fmt(t.total)} Ft; a díjat a helyszínen kell rendezni, a pontos időpontot munkatársunk egyezteti.`
  :`A dézsát is felírtuk: ${t.persons} főre 24 óránként ${fmt(t.per24h)} Ft, a díjat a helyszínen kell rendezni. Kérjük, írja meg, melyik napokra kéri.`,
 de:(t,days)=>days?`Den Badezuber haben wir auch notiert: ${days}, für ${t.persons} Personen, ${fmt(t.per24h)} Ft pro 24 Stunden, zusammen ${fmt(t.total)} Ft; die Gebühr wird vor Ort bezahlt, die genaue Uhrzeit stimmt unser Team mit Ihnen ab.`
  :`Den Badezuber haben wir auch notiert: für ${t.persons} Personen ${fmt(t.per24h)} Ft pro 24 Stunden, vor Ort zu bezahlen. Bitte schreiben Sie uns, für welche Tage Sie ihn möchten.`,
 en:(t,days)=>days?`We have also noted the hot tub: ${days}, for ${t.persons} guests, ${fmt(t.per24h)} HUF per 24 hours, ${fmt(t.total)} HUF in total; it is paid on site, and our team will agree the exact time with you.`
  :`We have also noted the hot tub: for ${t.persons} guests ${fmt(t.per24h)} HUF per 24 hours, paid on site. Please let us know which days you would like it.`,
 si:(t,days)=>days?`Zabeležili smo tudi masažno kad: ${days}, za ${t.persons} oseb, ${fmt(t.per24h)} HUF na 24 ur, skupaj ${fmt(t.total)} HUF; plača se na kraju samem, točen čas uskladi naš sodelavec.`
  :`Zabeležili smo tudi masažno kad: za ${t.persons} oseb ${fmt(t.per24h)} HUF na 24 ur, plačilo na kraju samem. Prosimo, sporočite nam, za katere dni jo želite.`};
const GENERAL_EXTRA=/A dézsát és más szolgáltatást külön egyeztetjük\. ?/;
export function threadTub(msgs,account,facts){
 if(!facts?.arrival||!facts?.departure)return null;
 const words=msgs.filter(m=>m.from!==account).map(m=>ownWords(m.text||'')).filter(Boolean);
 const st=callTubState(words,{arrival:facts.arrival,departure:facts.departure,guests:(facts.adults||0)+(facts.children||0)||null});
 return st.wished?{days:st.days,persons:st.persons,hour:st.hour,per24h:st.per24h,total:st.total}:null;
}
export function tubLine(tub,lang){
 const l=TUB_LINE[lang]?lang:'hu';
 if(!(tub.days.length&&tub.total))return TUB_LINE[l](tub,null);
 // HU letters: „május 22., 23., 24. és 25.” (one month name per month).
 const HU_MON=['január','február','március','április','május','június','július','augusztus','szeptember','október','november','december'];
 const days=l!=='hu'?tubDayList(tub.days,l):(()=>{const parts=[];let prev=null;for(const d of tub.days){const m=+d.slice(5,7)-1,n=+d.slice(8)+'.';parts.push(m===prev?n:HU_MON[m]+' '+n);prev=m;}
  return parts.length>1?parts.slice(0,-1).join(', ')+' és '+parts.at(-1):parts[0];})();
 return TUB_LINE[l](tub,days);
}
function withTub(plan,tub){
 if(!tub)return plan;
 if(plan.kind==='accept')return {...plan,tub};
 if(!['offer','reoffer'].includes(plan.kind)||typeof plan.text!=='string')return plan;
 const line=tubLine(tub,plan.lang),acc=T[plan.lang]?.accept;
 let text=GENERAL_EXTRA.test(plan.text)?plan.text.replace(GENERAL_EXTRA,line+'\n'):acc&&plan.text.includes(acc)?plan.text.replace(acc,line+'\n\n'+acc):plan.text;
 return {...plan,tub,text};
}
export async function planReply(input){
 const plan=await basePlan(input);
 let tub=null;try{tub=threadTub(input.msgs,input.account,plan.facts);}catch{tub=null;}
 return finishPlan(input,withTub(plan,tub));
}
async function finishPlan(input,plan){
 // A booking letter that also asks something (owner 2026-12-08: „…és lehet kutyát vinni?”): only the question
 // sentences go to the approved-facts assistant; its answer stands before the booking part. No answer → letter unchanged.
 if(!['ask','offer','reoffer'].includes(plan.kind)||typeof input.infoFn!=='function'||typeof plan.text!=='string')return plan;
 const last=input.msgs.at(-1),questions=questionSentences(ownWords(last?.text||''));
 if(!questions)return plan;
 let answer=null;try{answer=await input.infoFn({text:questions,language:plan.lang});}catch{answer=null;}
 return typeof answer==='string'&&answer.trim()?{...plan,text:withAnswer(plan.text,plan.lang,answer.trim())}:plan;
}
export function questionSentences(text){
 return String(text||'').split(/\n+|(?<=[.!?])\s+/).map(x=>x.trim()).filter(x=>/\?$/.test(x)).join(' ').slice(0,1000);
}
function withAnswer(text,lang,answer){
 const hi=T[lang]?.hi,lines=text.split('\n');
 return hi&&lines[0]===hi?[hi,'',answer,...lines.slice(1)].join('\n'):answer+'\n\n'+text;
}
async function basePlan({msgs,account,offerFn,draftFn,infoFn=null,clock=()=>new Date()}){
 const guestMsgs=msgs.filter(m=>m.from!==account),last=msgs.at(-1);
 const lastTurns=turns(last.text);
 const values=threadValues(guestMsgs),facts=chatFacts(values),language=values.language;
 const lang=T[language]?language:'hu';
 const lastOffer=[...msgs].reverse().find(m=>m.from===account&&m.offer);
 const offeredAfter=lastOffer&&msgs.indexOf(lastOffer)<msgs.indexOf(last);
 const accepted=offeredAfter&&lastTurns.some(t=>ACCEPT.test(t)||SPRACHE_ACCEPT.test(t))&&!lastTurns.some(t=>DECLINE.test(t));
 // No booking detail in the whole thread (owner 2026-12-08): a question about the houses, fishing, cabins and the like
// is answered from the approved facts only; anything else (off-topic, unanswerable, assistant off) gets NO automatic
// reply – a human reads it. Only a fresh letter is asked about, so an unanswered one is not re-sent to the model forever.
 if(!facts){
  const fresh=Date.parse(last.at||'')>clock().getTime()-INFO_WINDOW_MS;
  const text=ownWords(last.text);
  let answer=null;
  if(fresh&&text&&typeof infoFn==='function'){try{answer=await infoFn({text,language:lang});}catch{answer=null;}}
  return typeof answer==='string'&&answer.trim()?{kind:'info',lang,facts,text:letter(lang,answer.trim()+'\n\n'+BOOK_INVITE[lang])}:{kind:'skip',lang,facts,text:null};
 }
 const offer=await offerFn({facts,language:lang});
 // A complete request whose fresh capacity/price read failed: nothing is sent, the next run checks again.
 if(offer?.status==='MISSING'&&offer.reason==='UNKNOWN')return {kind:'wait',lang,facts,text:null};
 if(accepted){
  if(offer?.status==='AVAILABLE'&&offer.total===lastOffer.offer)return {kind:'accept',lang,facts,offer,text:null};
  if(offer?.status==='AVAILABLE')return {kind:'reoffer',lang,facts,offerTotal:offer.total,text:letter(lang,T[lang].changed+'\n\n'+offer.text+'\n\n'+T[lang].accept+(hasName(facts)?'':'\n'+NAME_ASK[lang]))};
 }
 if(offer?.status==='AVAILABLE')return {kind:'offer',lang,facts,offerTotal:offer.total,text:letter(lang,offer.text+'\n\n'+T[lang].accept+(hasName(facts)?'':'\n'+NAME_ASK[lang]))};
 // Unavailable (with alternatives) or incomplete: the offer builder's own text, else the e-mail engine's letter.
 if(offer?.status==='UNAVAILABLE'&&offer.text)return {kind:'ask',lang,facts,text:letter(lang,offer.text)};
 // Several houses / too many guests for the type: the offer builder's own sentence (the team arranges it).
 if(offer?.status==='MISSING'&&!MISSING_ITEMS.includes(offer.reason)&&offer.text)return {kind:'ask',lang,facts,text:letter(lang,offer.text)};
 const draft=await draftFn({facts,values,texts:guestMsgs.map(m=>ownWords(m.text)),language:lang});
 return {kind:'ask',lang,facts,text:typeof draft==='string'&&draft.trim()?draft:letter(lang,offer?.text||'')};
}

// Incomplete request: ONE letter that asks only for what is still missing (dates, adults, children's ages, house type).
const MISSING_ITEMS=['DATES','ADULTS','CHILD_AGES','CABIN'];
const ASK={
 hu:{intro:'Köszönjük érdeklődését! Az ajánlathoz kérjük, írja meg még:',NAME:'az Ön nevét (a foglaláshoz)',DATES:'az érkezés és a távozás napját',ADULTS:'hány felnőtt érkezik',CHILD_AGES:'a gyermekek életkorát',CABIN:'melyik háztípust választja (VIP, Deluxe, Családi, Különálló 2 fős vagy Osztott apartman)'},
 de:{intro:'Vielen Dank für Ihre Anfrage! Für das Angebot schreiben Sie uns bitte noch:',NAME:'Ihren Namen (für die Buchung)',DATES:'das An- und Abreisedatum',ADULTS:'wie viele Erwachsene kommen',CHILD_AGES:'das Alter der Kinder',CABIN:'welchen Haustyp Sie wählen (VIP, Deluxe, Familienhaus, separates Haus für 2 oder geteiltes Apartment)'},
 en:{intro:'Thank you for your enquiry! For the offer, please let us know:',NAME:'your name (for the booking)',DATES:'your arrival and departure dates',ADULTS:'how many adults are coming',CHILD_AGES:'the ages of the children',CABIN:'which accommodation you choose (VIP, Deluxe, Family, separate cabin for 2 or shared-house apartment)'},
 si:{intro:'Hvala za vaše povpraševanje! Za ponudbo nam prosim sporočite še:',NAME:'vaše ime (za rezervacijo)',DATES:'datum prihoda in odhoda',ADULTS:'koliko odraslih pride',CHILD_AGES:'starost otrok',CABIN:'katero nastanitev izberete (VIP, Deluxe, družinska hiška, samostojna hiška za 2 ali apartma v deljeni hiši)'}};
// The thread's guest letters read one after the other by the Gmail path's extractor; a later letter's details win,
// a follow-up keeps the known ones (the extractor's own follow-up rules).
export function threadValues(guestMsgs){
 let merged={};
 for(const m of guestMsgs){
  const text=ownWords(m.text);if(!text)continue;
  const v=extractServerMessage({text,received_at:m.at||new Date().toISOString()},{previous:merged});
  merged={...merged,...v};
 }
 return merged;
}
const CABIN_KEY={'VIP':'vip','Családi':'family','Deluxe':'deluxe','Különálló 2 fős':'small','Osztott':'split','Osztott A':'splitA','Osztott B':'splitB','Osztott C':'splitC'};
// The extractor's values → the chat offer builder's facts (null while there is no stay at all).
export function chatFacts(v){
 const ages=String(v.child_ages||'').split(',').map(x=>x.trim()).filter(Boolean).map(Number);
 const int=x=>x===undefined||x===''?undefined:Number(x);
 const f={...(v.arrival&&v.departure?{arrival:v.arrival,departure:v.departure}:{}),...(int(v.adults)!==undefined?{adults:int(v.adults)}:{}),
  ...(int(v.children)!==undefined?{children:Math.max(int(v.children),ages.length)}:ages.length?{children:ages.length}:{}),...(ages.length?{childAges:ages}:{}),
  ...(CABIN_KEY[v.unit]?{cabin:CABIN_KEY[v.unit]}:{}),...(int(v.units_requested)!==undefined?{units:int(v.units_requested)}:{}),...(v.name?{name:v.name}:{}),...(v.phone?{phone:v.phone}:{})};
 return Object.keys(f).length?f:null;
}
export function missingItems(facts){
 const f=facts||{},out=[];
 const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
 if(!day(f.arrival)||!day(f.departure)||f.departure<=f.arrival)out.push('DATES');
 if(!Number.isInteger(f.adults)||f.adults<1)out.push('ADULTS');
 const ages=Array.isArray(f.childAges)?f.childAges:[];
 if(Number.isInteger(f.children)&&f.children>0&&ages.length!==f.children)out.push('CHILD_AGES');
 if(typeof f.cabin!=='string'||!f.cabin)out.push('CABIN');
 return out;
}
// Owner 2026-12-08: the name is asked too when the letters do not give it (a signature such as „Üdv, Nagy Péter” counts).
// It never blocks the offer: with everything else known the offer goes out with NAME_ASK at its end.
export const hasName=facts=>typeof facts?.name==='string'&&facts.name.trim().length>1;
export const NAME_ASK={
 hu:'A foglaláshoz kérjük, írja meg a nevét is.',
 de:'Für die Buchung schreiben Sie uns bitte auch Ihren Namen.',
 en:'For the booking, please also let us know your name.',
 si:'Za rezervacijo nam prosim sporočite tudi vaše ime.'};
export function missingLetter(facts,lang){
 const l=ASK[lang]?lang:'hu',base=missingItems(facts);
 if(!base.length)return '';
 const items=[...base,...(hasName(facts)?[]:['NAME'])];
 return letter(l,ASK[l].intro+'\n'+items.map(k=>'– '+ASK[l][k]).join('\n'));
}
// After the option was written (or not): the guest's confirmation letter.
export function heldText(lang,{created,total,tub=null}){
 const l=T[lang]?lang:'hu';return letter(l,created?T[l].held(huf(total))+(tub?'\n\n'+tubLine(tub,l):''):T[l].failed,false);
}
