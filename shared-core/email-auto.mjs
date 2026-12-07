// Owner 2026-12-07 (PERM-20261207-EMAIL-AUTO, „Igen, engedélyezem a fenti szűk körben.”; ChatGPT #9 7492867385): the
// automatic e-mail TEST chain. ONLY the owner's own address writing to the test mailbox, in the same Gmail thread,
// fictional data, Previo 73521 TEST. This module decides, for one Gmail thread, whether and what to answer; it reads
// and sends nothing itself (the scheduled function does, see docs/EMAIL-AUTO-TERV.md). It reuses the existing engine:
// facts from the shared chat session (voiceFacts), the missing-data letter from the e-mail draft engine, the offer
// from the chat's offer builder, the acceptance words of the shared ACCEPT pattern. The final confirmation stays human.
import {voiceFacts,ACCEPT} from './voice-turn.mjs';
import {automatedMailReason} from './automated-mail-filter.mjs';
import {senderAddress} from '../gmail-policy.mjs';

export const EMAIL_AUTO_SWITCH='test-only';
export const AUTO_GUEST='valkana6666@gmail.com';
export const AUTO_HEADER='X-Sarberki-Auto',OFFER_HEADER='X-Sarberki-Offer';
export const MAX_AUTO_REPLIES=8;
const address=v=>senderAddress(v);
const header=(m,name)=>{const h=(m?.payload?.headers||[]).find(x=>String(x.name).toLowerCase()===name.toLowerCase());return h?String(h.value):'';};

// One Gmail thread (format=full) → its messages in order, with the fields the decision needs.
export function threadMessages(thread,{bodyOf}){
 return (thread?.messages||[]).slice().sort((a,b)=>Number(a.internalDate)-Number(b.internalDate)).map(m=>({
  id:m.id,threadId:m.threadId,from:address(header(m,'From')),to:header(m,'To'),cc:header(m,'Cc'),bcc:header(m,'Bcc'),subject:header(m,'Subject'),
  rfcId:header(m,'Message-ID'),references:header(m,'References'),auth:header(m,'Authentication-Results')+' '+header(m,'ARC-Authentication-Results'),
  autoFor:header(m,AUTO_HEADER).trim(),offer:Number(header(m,OFFER_HEADER))||null,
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
 hu:{hi:'Tisztelt Vendégünk!',accept:'Ha az ajánlat megfelel, kérjük, válaszoljon erre a levélre ezzel a szóval: „Elfogadom”. Ekkor 48 órára lefoglaljuk Önnek a házat, és munkatársunk e-mailben visszaigazolja a foglalást.',
  changed:'Az ár vagy a szabad hely az ajánlat óta megváltozott. A friss ajánlat:',held:t=>`Köszönjük, rögzítettük a foglalási igényét: a házat 48 órára lefoglaltuk Önnek (${t} Ft). Munkatársunk hamarosan e-mailben visszaigazolja a foglalást és a foglaló részleteit.`,
  failed:'Köszönjük, az elfogadását megkaptuk. A foglalást munkatársunk ellenőrzi, és hamarosan e-mailben válaszol.',bye:'Üdvözlettel:\nSárberki Horgásztó'},
 de:{hi:'Sehr geehrter Gast,',accept:'Wenn Ihnen das Angebot passt, antworten Sie bitte auf diese E-Mail mit dem Wort „Annehmen”. Dann reservieren wir das Haus 48 Stunden für Sie, und unser Team bestätigt die Buchung per E-Mail.',
  changed:'Preis oder Verfügbarkeit haben sich seit dem Angebot geändert. Das aktuelle Angebot:',held:t=>`Vielen Dank, wir haben Ihre Buchungsanfrage aufgenommen: das Haus ist 48 Stunden für Sie reserviert (${t} Ft). Unser Team bestätigt die Buchung und die Anzahlung in Kürze per E-Mail.`,
  failed:'Vielen Dank, Ihre Annahme ist eingegangen. Unser Team prüft die Buchung und antwortet in Kürze per E-Mail.',bye:'Mit freundlichen Grüßen\nSárberki Angelsee'},
 en:{hi:'Dear Guest,',accept:'If the offer suits you, please reply to this e-mail with the word “Accept”. We will then hold the cabin for you for 48 hours, and our team will confirm the booking by e-mail.',
  changed:'The price or availability has changed since the offer. The current offer:',held:t=>`Thank you, we have recorded your booking request: the cabin is held for you for 48 hours (${t} HUF). Our team will soon confirm the booking and the deposit details by e-mail.`,
  failed:'Thank you, we have received your acceptance. Our team will check the booking and reply by e-mail soon.',bye:'Kind regards,\nSárberki Fishing Lake'},
 si:{hi:'Spoštovani gost,',accept:'Če vam ponudba ustreza, odgovorite na to sporočilo z besedo »Sprejmem«. Hiško vam bomo zadržali 48 ur, naša ekipa pa bo rezervacijo potrdila po e-pošti.',
  changed:'Cena ali razpoložljivost se je od ponudbe spremenila. Aktualna ponudba:',held:t=>`Hvala, vaše povpraševanje smo zabeležili: hiško vam zadržimo 48 ur (${t} HUF). Naša ekipa bo kmalu po e-pošti potrdila rezervacijo in podrobnosti predplačila.`,
  failed:'Hvala, vaš sprejem smo prejeli. Rezervacijo bo preverila naša ekipa in kmalu odgovorila po e-pošti.',bye:'Lep pozdrav,\nRibnik Sárberki'}};
const SPRACHE_ACCEPT=/^\s*(?:elfogadom|annehmen|accept|sprejmem)\b/iu;
// „nem felel meg”, „nem megfelelő”, „doch nicht”, „not accept”, „ne sprejmem” – never an acceptance.
const DECLINE=/(?<!\p{L})(?:nem|ne|nicht|kein\p{L}*|not|don'?t|no)(?!\p{L})/iu;
const huf=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const letter=(lang,body)=>[T[lang].hi,'',body.trim(),'',T[lang].bye].join('\n');

// Decide the answer for a guarded thread. offerFn({facts,language}) = the chat's buildChatOffer with fresh Previo TEST
// capacity and price; draftFn({texts,language}) = the e-mail draft engine's letter for an incomplete request.
// Returns {kind:'ask'|'offer'|'reoffer'|'accept', text, offerTotal?, facts?, offer?}.
export async function planReply({msgs,account,offerFn,draftFn,clock=()=>new Date()}){
 const guestMsgs=msgs.filter(m=>m.from!==account),last=msgs.at(-1);
 const allTurns=guestMsgs.flatMap(m=>turns(m.text)),lastTurns=turns(last.text);
 const {facts,language}=voiceFacts(allTurns.length?allTurns:[' '],{clock});
 const lang=T[language]?language:'hu';
 const lastOffer=[...msgs].reverse().find(m=>m.from===account&&m.offer);
 const offeredAfter=lastOffer&&msgs.indexOf(lastOffer)<msgs.indexOf(last);
 const accepted=offeredAfter&&lastTurns.some(t=>ACCEPT.test(t)||SPRACHE_ACCEPT.test(t))&&!lastTurns.some(t=>DECLINE.test(t));
 const offer=facts?await offerFn({facts,language:lang}):null;
 if(accepted){
  if(offer?.status==='AVAILABLE'&&offer.total===lastOffer.offer)return {kind:'accept',lang,facts,offer,text:null};
  if(offer?.status==='AVAILABLE')return {kind:'reoffer',lang,facts,offerTotal:offer.total,text:letter(lang,T[lang].changed+'\n\n'+offer.text+'\n\n'+T[lang].accept)};
 }
 if(offer?.status==='AVAILABLE')return {kind:'offer',lang,facts,offerTotal:offer.total,text:letter(lang,offer.text+'\n\n'+T[lang].accept)};
 // Unavailable (with alternatives) or incomplete: the offer builder's own text, else the e-mail engine's letter.
 if(offer?.status==='UNAVAILABLE'&&offer.text)return {kind:'ask',lang,facts,text:letter(lang,offer.text)};
 const draft=await draftFn({texts:guestMsgs.map(m=>ownWords(m.text)),language:lang});
 return {kind:'ask',lang,facts,text:typeof draft==='string'&&draft.trim()?draft:letter(lang,offer?.text||'')};
}
// After the option was written (or not): the guest's confirmation letter.
export function heldText(lang,{created,total}){
 const l=T[lang]?lang:'hu';return letter(l,created?T[l].held(huf(total)):T[l].failed);
}
