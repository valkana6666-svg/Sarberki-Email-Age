// Owner 2026-11-26 (PERM-20261126-VOICE-OPTION, #9 7185629371): the phone assistant (ElevenLabs TEST agent) takes a
// booking with ONE contact detail, the e-mail address. Flow: checked offer → „Szeretné lefoglalni?” → yes → e-mail
// (read back once, spelling only when misheard) → this tool. Here, on the server: the stay is replayed from the
// caller's own words (never the model's summary), the free cabin and the price are re-checked, the request is saved
// through the existing intake path (channel „phone”, one case per call) and a 48-hour Previo TEST option is
// pre-filled (same writer and locks as the chat). The agent may say „rögzítettük” ONLY when this returns ok:true.
// The rest of the guest data (name, phone, address) the staff ask by e-mail and fill in Previo by hand.
import {createHash,createHmac} from 'node:crypto';
import {voiceFacts,ACCEPT,speakable} from './voice-turn.mjs';
import {isTubTurn,tubTexts,parseTubRequest,tubNoteLines,tubReply,tubPricePer24h,callTubState} from './voice-tub.mjs';
import {hotTubWished} from '../sarberki-chatbot-project/chat-view.mjs';
import {completeReturningContact,discountOfferText} from './server-returning-offer.mjs';
import {normalizeSpoken,huNumberWords} from './voice-normalize.mjs';
import {DATES_MISMATCH_TEXT} from './server-chat-prefill.mjs';

export const VOICE_INTAKE_SWITCH='test-only';
export const EMAIL_RE=/^[^\s@<>"(),;:]{1,64}@[^\s@<>"(),;:]{1,190}\.[A-Za-z]{2,}$/;
// Placeholder contact name for the Previo option (the caller is not asked for a name on the phone; owner 2026-11-26).
export const PHONE_CONTACT_NAME='Telefonos foglalás';

// Spoken e-mail → address: „kovacs pont anna kukac gmail pont com” → kovacs.anna@gmail.com (HU/DE/EN/SI words).
const W=(list,to)=>[new RegExp('(?<![\\p{L}\\p{N}])(?:'+list.join('|')+')(?![\\p{L}\\p{N}])','giu'),to];
const SPOKEN=[
 W(['kukac','kukacjel','at\\s*sign','at','ät','et','afna','afno'],'@'),
 W(['pont','dot','punkt','pika','period'],'.'),
 W(['kötőjel','kotojel','mínusz','minusz','minus','dash','hyphen','bindestrich','vezaj','pomišljaj'],'-'),
 W(['alulvonás','alulvonas','aláhúzás','alahuzas','underscore','unterstrich','podčrtaj','podcrtaj'],'_'),
];
// Spoken digits („hat hat hat hat”, „hat-hat-hat-hat”) and whole numbers („hatezer-hatszáz-hatvanhat”) → digits, and
// syllable pauses („Val-ka-na”) joined (owner's phone call 2026-11-27: the address came as „Val-ka-na, hat-hat-hat-hat”).
// A real hyphen in an address is said „kötőjel / dash”; a written „-” between spoken parts is a pause.
const DIGIT_WORDS=new Map([['nulla',0],['egy',1],['kettő',2],['két',2],['három',3],['négy',4],['öt',5],['hat',6],['hét',7],['nyolc',8],['kilenc',9],
 ['null',0],['eins',1],['zwei',2],['drei',3],['vier',4],['fünf',5],['sechs',6],['sieben',7],['acht',8],['neun',9],
 ['zero',0],['oh',0],['one',1],['two',2],['three',3],['four',4],['five',5],['six',6],['seven',7],['eight',8],['nine',9],
 ['nič',0],['ena',1],['dva',2],['tri',3],['štiri',4],['pet',5],['šest',6],['sedem',7],['osem',8],['devet',9]]);
let HU_NUMBERS=null;
const huNumber=w=>{if(!HU_NUMBERS){HU_NUMBERS=new Map();for(let n=10;n<10000;n++)HU_NUMBERS.set(huNumberWords(n).replace(/-/g,''),n);}return HU_NUMBERS.get(w);};
function spokenToken(chunk){
 const parts=chunk.split('-').filter(Boolean);
 const joined=parts.join('');
 if(DIGIT_WORDS.has(joined))return String(DIGIT_WORDS.get(joined));
 if(huNumber(joined)!==undefined)return String(huNumber(joined));
 // „teszt-hat-hat” (tricky test 2026-11-27): letters and digit words in one chunk – each digit word becomes its digit.
 return parts.map(p=>DIGIT_WORDS.has(p)?String(DIGIT_WORDS.get(p)):p).join('');
}
// Owner's call 2026-12-15: „valkana hat hat hat hat” was heard as „valkanál6666” and read back as a word – it sounded
// right. Letter names (HU) and single letters let the caller SPELL the part before the @ („vé, a, el, ká, a…”).
const LETTER_NAMES=new Map(Object.entries({a:'a',á:'a',b:'b',bé:'b',be:'b',c:'c',cé:'c',ce:'c',d:'d',dé:'d',de:'d',e:'e',é:'e',f:'f',ef:'f',g:'g',gé:'g',ge:'g',
 h:'h',há:'h',ha:'h',i:'i',í:'i',j:'j',jé:'j',je:'j',k:'k',ká:'k',ka:'k',l:'l',el:'l',m:'m',em:'m',n:'n',en:'n',o:'o',ó:'o',ö:'o',ő:'o',p:'p',pé:'p',pe:'p',
 q:'q',kú:'q',ku:'q',r:'r',er:'r',s:'s',es:'s',t:'t',té:'t',te:'t',u:'u',ú:'u',ü:'u',ű:'u',v:'v',vé:'v',ve:'v',w:'w',duplavé:'w',duplave:'w',x:'x',iksz:'x',
 y:'y',ipszilon:'y',ypszilon:'y',z:'z',zé:'z',ze:'z'}));
const REPEAT_WORDS=new Map([['kétszer',2],['háromszor',3],['négyszer',4],['ötször',5],['hatszor',6]]);
const SYMBOL_WORDS=new Map([['pont','.'],['dot','.'],['punkt','.'],['pika','.'],['kötőjel','-'],['kotojel','-'],['dash','-'],['alulvonás','_'],['alulvonas','_'],['underscore','_']]);
const AT_SPLIT=/@|(?<![\p{L}\p{N}])(?:kukac|kukacjel|at|ät|afna)(?![\p{L}\p{N}])/iu;
function spelledLocal(local){
 const raw=local.split(/[\s,;-]+/).filter(Boolean),tokens=[];
 // Spoken helpers (owner 2026-12-15: the system must put a spelled address together): „kis/nagy a” = a, „dupla vé”
 // = w, „dupla el” = l l, „négyszer hat” / „négy hatos” = 6 6 6 6, „hatos” = 6.
 for(let i=0;i<raw.length;i++){
  const w=raw[i],nx=raw[i+1];
  if(/^(kis|nagy|kisbetűs|nagybetűs|betű|szám|számjegy|és)$/.test(w))continue;
  if((w==='dupla'||w==='kettős')&&nx){if(/^v[ée]$/.test(nx)){tokens.push('w');i++;}else{tokens.push(nx,nx);i++;}continue;}
  const times=REPEAT_WORDS.get(w)??(DIGIT_WORDS.has(w)&&nx&&/(os|es|ös|as)$/.test(nx)&&DIGIT_WORDS.has(nx.replace(/(os|es|ös|as)$/,''))?DIGIT_WORDS.get(w):null);
  if(times&&nx){const v=nx.replace(/(os|es|ös|as)$/,'');const t=DIGIT_WORDS.has(nx)||LETTER_NAMES.has(nx)?nx:DIGIT_WORDS.has(v)?v:null;
   if(t){for(let k=0;k<times;k++)tokens.push(t);i++;continue;}}
  const v=w.replace(/(os|es|ös|as)$/,'');if(!DIGIT_WORDS.has(w)&&!LETTER_NAMES.has(w)&&w!==v&&DIGIT_WORDS.has(v)){tokens.push(v);continue;}
  tokens.push(w);
 }
 if(raw.length<3)return null;
 let letters=0;const out=[];
 for(const w of tokens){
  if(LETTER_NAMES.has(w)){out.push(LETTER_NAMES.get(w));letters++;continue;}
  if(DIGIT_WORDS.has(w)){out.push(String(DIGIT_WORDS.get(w)));continue;}
  if(/^\d+$/.test(w)){out.push(w);continue;}
  if(SYMBOL_WORDS.has(w)){out.push(SYMBOL_WORDS.get(w));continue;}
  return null;
 }
 return letters>=2?out.join(''):null;
}
// True when the part before the @ was NOT spelled and carries accented letters: an address has none, so the speech
// recogniser misheard it (owner 2026-12-15: then the caller is asked to spell it).
export function spokenEmailNeedsSpelling(text){
 const t=String(text??'').normalize('NFC').trim().toLowerCase(),m=AT_SPLIT.exec(t);if(!m)return false;
 const local=t.slice(0,m.index);
 return !spelledLocal(local)&&/[áéíóöőúüű]/u.test(local);
}
export function normalizeSpokenEmail(text){
 let t=String(text??'').normalize('NFC').trim().toLowerCase();
 if(t.length>200)return null;
 {const m=AT_SPLIT.exec(t),sp=m?spelledLocal(t.slice(0,m.index)):null;if(sp)t=sp+' '+t.slice(m.index);}
 if(!t.includes('@'))t=t.replace(/[,;!?]/g,' ').split(/\s+/).filter(Boolean).map(c=>/[.]$/.test(c)?spokenToken(c.slice(0,-1)):spokenToken(c)).join(' ');
 for(const [re,to] of SPOKEN)t=t.replace(re,' '+to+' ');
 t=t.replace(/\s+/g,'').replace(/^[.,;:]+|[.,;:!?]+$/gu,'');
 // Owner's call 2026-11-27: the speech recogniser wrote „sárberkitó kukac gmail.com” – an address has no accents
 // (Gmail and most providers do not allow them): á→a, ó/ö/ő→o, ú/ü/ű→u… Anything still not plain ASCII is not guessed.
 t=t.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 return EMAIL_RE.test(t)&&/^[\x21-\x7e]+$/.test(t)&&(t.match(/@/g)||[]).length===1?t:null;
}
// The saved address said back once at the end („… a kovacs pont anna kukac gmail pont com címre”).
const SAY_CHARS={hu:{'@':'kukac','.':'pont','-':'kötőjel','_':'alulvonás'},de:{'@':'at','.':'Punkt','-':'Bindestrich','_':'Unterstrich'},
 en:{'@':'at','.':'dot','-':'dash','_':'underscore'},si:{'@':'afna','.':'pika','-':'vezaj','_':'podčrtaj'}};
// Digits one by one (owner's call 2026-11-26: „66666” read as „hatvanhatezer-hatszázhatvanhat” could not be checked).
const DIGITS={hu:['nulla','egy','kettő','három','négy','öt','hat','hét','nyolc','kilenc'],de:['null','eins','zwei','drei','vier','fünf','sechs','sieben','acht','neun'],
 en:['zero','one','two','three','four','five','six','seven','eight','nine'],si:['nič','ena','dva','tri','štiri','pet','šest','sedem','osem','devet']};
// Read-back of the saved address (owner 2026-12-15): the part before the @ letter by letter (HU letter names, „vé, a,
// el, ká…”), digits one by one; the domain as words („gmail pont com”), so a wrong letter is heard.
const HU_LETTERS={a:'a',b:'bé',c:'cé',d:'dé',e:'e',f:'ef',g:'gé',h:'há',i:'i',j:'jé',k:'ká',l:'el',m:'em',n:'en',o:'o',p:'pé',q:'kú',r:'er',s:'es',t:'té',u:'u',v:'vé',w:'duplavé',x:'iksz',y:'ipszilon',z:'zé'};
export function spellEmail(email,lang='hu'){
 const at=String(email).lastIndexOf('@');if(at<1)return speakEmail(email,lang);
 const m=SAY_CHARS[lang]||SAY_CHARS.hu,d=DIGITS[lang]||DIGITS.hu;
 const cap=w=>w.charAt(0).toLocaleUpperCase(lang==='hu'?'hu-HU':'en')+w.slice(1);
 // Owner 2026-12-24: first the whole address in one go, then spelled – and spelled nicely: one letter per short sentence
 // („Vé. A. El. Ká.”), so the voice pauses after each one instead of running „vé, a, el, ká, a, en, a” together.
 const local=[...String(email).slice(0,at)].map(c=>cap(/\d/.test(c)?d[c]:m[c]||(lang==='hu'?HU_LETTERS[c.toLowerCase()]||c:c.toUpperCase()))).join('. ');
 return speakEmail(email,lang)+'. '+(SPELLED[lang]||SPELLED.hu)+': '+local+'. '+cap(speakEmail(String(email).slice(at),lang));
}
const SPELLED={hu:'Betűzve',de:'Buchstabiert',en:'Spelled',si:'Črkovano'};
// Owner 2026-12-24: „betűzd ki még egyszer”, „mondd még egyszer”, „nem értettem” after the read-back → spell it again,
// never go on (never save) on such words.
export const SPELL_AGAIN=/betűz\p{L}*|betuz\p{L}*|(?<!\p{L})t[űu]zz?d?\s+(?:el|ki|be)(?!\p{L})|még\s*egyszer|meg\s+egyszer|(?<!\p{L})újra(?!\p{L})|ismét\p{L}*|ismétel\p{L}*|nem\s+(?:értettem|ertettem|hallottam|jól\s+hallottam|érthető)|lassabban|spell|again|repeat|slower|did\s*n.?t\s+(?:get|catch|hear)|buchstabier\p{L}*|nochmal|noch\s+(?:ein)?mal|wiederhol\p{L}*|langsamer|nicht\s+verstanden|črkuj\p{L}*|crkuj\p{L}*|ponovi\p{L}*|še\s+enkrat|počasneje|nisem\s+razumel\p{L}*/iu;
const CLEAR_YES=/^\s*(?:igen|igen,?\s+(?:jó|jól|rendben|rögzít|foglal)\p{L}*|yes|ja|da)(?!\p{L})(?![^.!?]*(?:betűz|még\s*egyszer|ismétel|spell|again|repeat|buchstabier|nochmal|črkuj|ponovi))/iu;
export const asksToSpellAgain=t=>SPELL_AGAIN.test(String(t||''))&&!CLEAR_YES.test(String(t||''));
export function speakEmail(email,lang='hu'){
 const m=SAY_CHARS[lang]||SAY_CHARS.hu,d=DIGITS[lang]||DIGITS.hu;
 return String(email).replace(/[@._-]/g,c=>' '+m[c]+' ').replace(/\d/g,c=>' '+d[c]+' ').replace(/\s+/g,' ').trim();
}
// The caller's name as said (letters, spaces, dot, apostrophe, hyphen); anything else is dropped (the staff ask again).
export function spokenName(value){
 const t=String(value??'').normalize('NFC').replace(/\s+/g,' ').trim();
 return /^[\p{L}][\p{L} .'-]{1,78}$/u.test(t)&&/\p{L}{2}/u.test(t)?t:null;
}

// The stay is what the caller said UP TO the booking decision; the e-mail dictation and the „yes” after it are not
// replayed (an address like „anna2027@…” must not become a date or a guest count).
const mailLike=u=>/@|(?<!\p{L})(?:kukac|at|afna)(?!\p{L})[\s\S]*(?<!\p{L})(?:pont|dot|punkt|pika)(?!\p{L})/iu.test(u);
export function stayUtterances(utterances){
 const list=utterances.map(String);
 let last=-1;list.forEach((u,i)=>{if(ACCEPT.test(normalizeSpoken(u)))last=i;});
 return (last>=0?list.slice(0,last+1):list).filter(u=>!mailLike(u));
}

// The stay up to the booking decision; when the booking wish came in the very first sentence („szeretnék foglalni … május
// 25-től 30-ig”) the guests follow it, so an incomplete cut falls back to every non-tub, non-address sentence (call 12-06 13:25).
function stayFacts(utterances,stay,opts){
 const cut=voiceFacts(stay.length?stay:utterances,opts);
 if(cut.facts)return cut;
 const all=utterances.filter((u,i)=>!isTubTurn(utterances,i)).map(String).filter(u=>!mailLike(u));
 return all.length?voiceFacts(all,opts):cut;
}

const REPLY={
 option:{hu:(m)=>`Köszönöm, a foglalási igényét rögzítettük, és a faházat negyvennyolc órára előzetesen lefoglaltuk Önnek. Munkatársunk a ${m} címre küldi a visszaigazolást és a foglaló befizetésének részleteit.`,
  de:(m)=>`Vielen Dank, Ihre Buchungsanfrage ist erfasst und das Haus ist für 48 Stunden vorläufig für Sie reserviert. Unser Team sendet die Bestätigung und die Details zur Anzahlung an ${m}.`,
  en:(m)=>`Thank you, your booking request is saved and the cabin is provisionally held for you for 48 hours. Our team will send the confirmation and the deposit details to ${m}.`,
  si:(m)=>`Hvala, vaše povpraševanje je zabeleženo in hiška je za vas začasno rezervirana za 48 ur. Naša ekipa bo potrditev in podrobnosti predplačila poslala na ${m}.`},
 // Owner 2026-12-15: the CALLER checks the letter (no „our team confirms”); if anything differs, they contact the staff.
 optionMail:{hu:(m)=>`Létrehoztuk Önnek a negyvennyolc órás előzetes foglalást, és most küldtünk egy visszaigazoló e-mailt a ${m} címre. Kérem, ezt Önnek kell ellenőriznie: nézze át benne a dátumot, a létszámot, a faház típusát és az árat. Ha minden rendben van, nem kell válaszolnia. Ha valami nem egyezik, például a dátum, kérjük, keresse meg munkatársunkat.`,
  de:(m)=>`Wir haben für Sie eine vorläufige Buchung für 48 Stunden angelegt und soeben eine Bestätigung an ${m} gesendet. Bitte prüfen Sie diese selbst: das Datum, die Personenzahl, den Haustyp und den Preis. Wenn alles stimmt, müssen Sie nicht antworten. Wenn etwas nicht stimmt, zum Beispiel das Datum, wenden Sie sich bitte an unser Team.`,
  en:(m)=>`We have created a 48-hour provisional booking for you and have just sent a confirmation e-mail to ${m}. Please check it yourself: the dates, the number of guests, the cabin type and the price. If everything is correct, there is no need to reply. If anything is different, for example the dates, please contact our team.`,
  si:(m)=>`Za vas smo ustvarili 48-urno začasno rezervacijo in vam pravkar poslali potrditveno sporočilo na ${m}. Prosimo, da ga sami preverite: datum, število oseb, tip hiške in ceno. Če je vse v redu, vam ni treba odgovoriti. Če kaj ni v redu, na primer datum, se obrnite na našo ekipo.`},
 saved:{hu:(m)=>`Köszönöm, a foglalási igényét rögzítettük. Munkatársunk a ${m} címre küldi a visszaigazolást és a foglaló befizetésének részleteit.`,
  de:(m)=>`Vielen Dank, Ihre Buchungsanfrage ist erfasst. Unser Team sendet die Bestätigung und die Details zur Anzahlung an ${m}.`,
  en:(m)=>`Thank you, your booking request is saved. Our team will send the confirmation and the deposit details to ${m}.`,
  si:(m)=>`Hvala, vaše povpraševanje je zabeleženo. Naša ekipa bo potrditev in podrobnosti predplačila poslala na ${m}.`},
 email:{hu:'Elnézést, az e-mail-címet nem értettem pontosan. Kérem, betűzze el lassan.',de:'Entschuldigung, die E-Mail-Adresse habe ich nicht genau verstanden. Bitte buchstabieren Sie sie langsam.',
  en:"Sorry, I didn't catch the e-mail address exactly. Please spell it slowly.",si:'Oprostite, e-poštnega naslova nisem natančno razumel. Prosim, počasi ga črkujte.'},
 consent:{hu:'Rögzíthetem a foglalási igényt ezzel az e-mail-címmel?',de:'Darf ich die Buchungsanfrage mit dieser E-Mail-Adresse erfassen?',
  en:'May I save the booking request with this e-mail address?',si:'Ali lahko povpraševanje zabeležim s tem e-poštnim naslovom?'},
 stay:{hu:'Elnézést, a foglaláshoz nem minden adat egyértelmű. Kérem, mondja meg még egyszer az érkezés és a távozás napját, a létszámot és a háztípust.',
  de:'Entschuldigung, für die Buchung ist nicht alles eindeutig. Bitte nennen Sie noch einmal An- und Abreise, Personenzahl und Haustyp.',
  en:'Sorry, not every detail is clear for the booking. Please tell me again the arrival and departure dates, the number of guests and the cabin type.',
  si:'Oprostite, za rezervacijo ni vse jasno. Prosim, še enkrat povejte datum prihoda in odhoda, število oseb in tip hiške.'},
 full:{hu:'Sajnos ez a faház a kért időszakra időközben már nem szabad, így a foglalást nem tudom rögzíteni. Szívesen megnézek más időpontot vagy háztípust.',
  de:'Leider ist dieses Haus für den Zeitraum inzwischen nicht mehr frei, daher kann ich die Buchung nicht erfassen. Gerne prüfe ich einen anderen Termin oder Haustyp.',
  en:'Unfortunately this cabin is no longer free for those dates, so I cannot save the booking. I can gladly check another date or cabin type.',
  si:'Žal ta hiška za ta termin ni več prosta, zato rezervacije ne morem zabeležiti. Z veseljem preverim drug termin ali tip hiške.'},
 failed:{hu:'Elnézést, a foglalási igényt most nem sikerült rögzítenem. Kérem, írja meg az igényét e-mailben, vagy hívjon minket később.',
  de:'Entschuldigung, die Buchungsanfrage konnte ich gerade nicht erfassen. Bitte senden Sie sie per E-Mail oder rufen Sie später an.',
  en:"Sorry, I couldn't save the booking request right now. Please send it by e-mail or call us again later.",
  si:'Oprostite, povpraševanja trenutno nisem mogel zabeležiti. Prosim, pošljite ga po e-pošti ali nas pokličite kasneje.'},
};
const say=(k,lang,...a)=>{const v=REPLY[k][lang]||REPLY[k].hu;return typeof v==='function'?v(...a):v;};

// One call = one request: the ElevenLabs conversation id, or (if the provider sends none) a hash of the stay + address.
export function voiceExternalId(conversationId,utterances,email){
 const id=String(conversationId??'').trim();
 if(/^[A-Za-z0-9_-]{6,100}$/.test(id))return 'voice_'+id;
 return 'voice_h'+createHash('sha256').update(JSON.stringify([utterances,email])).digest('hex').slice(0,32);
}

// Owner 2026-11-27: the hot tub lines of a call – every tub request said (days, guests, hour) or, for a stay asked
// „with a hot tub” without days, one „days to agree” line – in the live Previo note form.
export function stayTubLines(utterances,facts){
 if(!facts)return [];
 const stay={arrival:facts.arrival,departure:facts.departure,guests:(facts.adults||0)+(facts.children||0)||null};
 // Owner 2026-12-06: one tub wish per call, the latest days said (the same state the caller heard read back).
 const st=callTubState(utterances,stay,normalizeSpoken);
 if(!st.wished)return [];
 return tubNoteLines({days:st.days,persons:st.persons,hour:st.hour,per24h:st.per24h});
}
// After the booking is saved (owner 2026-11-27): a hot tub request goes into the same case's Previo option note.
export async function voiceAddTub({utterances,questions=null,email,conversationId,language='auto',clock=()=>new Date(),noteFn,notifyFn=null}){
 const stay=stayUtterances(utterances.filter((u,i)=>!isTubTurn(utterances,i)));
 const {facts,language:lang}=stayFacts(utterances,stay,{language,clock,questions});
 const last=tubTexts(utterances).at(-1);
 const address=normalizeSpokenEmail(email);
 const stayG={arrival:facts?.arrival,departure:facts?.departure,guests:facts?(facts.adults||0)+(facts.children||0)||null:null};
 const req=facts&&last?parseTubRequest(normalizeSpoken(last),stayG):null;
 if(!req||!address)return {ok:false,status:'TUB_UNCLEAR',reply:say('failed',lang)};
 const externalId=voiceExternalId(conversationId,stay,address),caseId='tm-'+createHash('sha256').update('phone:'+externalId,'utf8').digest('hex').slice(0,24);
 const lines=tubNoteLines(req);let r=null;
 try{r=await noteFn({caseId,arrival:facts.arrival,departure:facts.departure,lines});}catch{r=null;}
 if(notifyFn){try{await notifyFn(r?'Dézsaigény a telefonos foglaláshoz – a Previo-opció megjegyzésébe beírva.':'Dézsaigény a telefonos foglaláshoz – a Previóba NEM sikerült beírni, rögzítsd kézzel.',caseId);}catch{}}
 const base=tubReply(req,lang);
 // Owner's call 2026-11-27: „30000 forint” was read badly – spoken words („harmincezer forint”) as in every other reply.
 const say=x=>speakable(x,450,lang);
 return r?{ok:true,status:'TUB_NOTED',caseId,reply:say(base)}:{ok:false,status:'TUB_NOT_SAVED',reply:say(base+' '+({hu:'Munkatársunk a foglalásához rögzíti.',de:'Unser Team trägt ihn bei Ihrer Buchung ein.',en:'Our team will add it to your booking.',si:'Naša ekipa jo bo dodala k rezervaciji.'}[lang]||''))};
}
// Pure orchestration (all I/O injected): returns {ok, reply, status, caseId?, option?}. ok:true only after a saved case.
// The caller's number from the phone line (ElevenLabs system__caller_id on a real phone call; owner 2026-11-26: „a
// telefonszámot nem kell elkérni”). A web/app test call or a hidden number gives none – then only the e-mail.
// Owner 2026-12-02: at most 3 phone booking requests per caller number per hour (the database counts the requests by
// this suffix). Keyed one-way fingerprint of the caller number; the number itself is never stored. A hidden number
// gets one shared fingerprint (it counts as one caller).
export function callerFingerprint(callerId,hmacKeyHex){
 if(!/^[a-f0-9]{64}$/.test(hmacKeyHex||''))return null;
 const p=callerPhone(callerId);
 return createHmac('sha256',Buffer.from(hmacKeyHex,'hex')).update('phone-caller:'+(p?digits(p):'hidden')).digest('hex').slice(0,16);
}
export function limitedExternalId(externalId,fp){return /^[a-f0-9]{16}$/.test(fp||'')?externalId+'.c'+fp:externalId;}
export function callerPhone(value){
 const t=String(value??'').trim();
 return /^\+?[0-9]{6,15}$/.test(t.replace(/[ ()\/-]/g,''))&&/^\+?[0-9][0-9 ()\/-]{5,22}$/.test(t)?t:null;
}
// Owner 2026-11-26: the TEST phone line answers bookings only for the owner's own test callers. The numbers are kept
// in the TEST host's VOICE_CALLER_ALLOWLIST (comma-separated), never in the repository. A call without a caller number
// (the ElevenLabs app/web test) stays allowed; an unknown number gets the „test line” reply and nothing is saved.
const digits=v=>{let d=String(v??'').replace(/[^0-9+]/g,'');if(d.startsWith('+'))d=d.slice(1);else if(d.startsWith('00'))d=d.slice(2);else if(d.startsWith('06'))d='36'+d.slice(2);return d;};
export function callerAllowed(env,callerId){
 const list=String(env?.VOICE_CALLER_ALLOWLIST??'').split(',').map(digits).filter(x=>x.length>=8);
 if(!list.length)return true;
 const phone=callerPhone(callerId);
 return !phone||list.includes(digits(phone));
}
export const TEST_LINE={hu:'Ez a Sárberki Horgásztó tesztvonala, itt most nem tudunk foglalást felvenni. Kérjük, hívja a horgásztó szokásos telefonszámát, vagy írjon nekünk e-mailben. Köszönjük, viszonthallásra!',
 de:'Dies ist die Testleitung des Sárberki Angelsees, hier können wir keine Buchung aufnehmen. Bitte rufen Sie die übliche Nummer an oder schreiben Sie uns eine E-Mail. Danke, auf Wiederhören!',
 en:'This is the Sárberki fishing lake test line; we cannot take bookings here. Please call our usual number or send us an e-mail. Thank you, goodbye!',
 si:'To je testna linija ribnika Sárberki, tukaj ne moremo sprejeti rezervacije. Prosimo, pokličite običajno številko ali nam pišite po e-pošti. Hvala, nasvidenje!'};
// Read-back BEFORE saving (owner's call 2026-11-27: the model spelled every letter „v a l k a n a … g m a i l”, the
// caller could not follow): the server says the name and the address the way a person reads them – words as words,
// digits one by one – and asks once. Nothing is saved.
// Owner 2026-11-28 (calls of 11-27): „Tóth Péter, az e-mail-cím: …” sounded as if the NAME were the e-mail address (the
// comma and colon are not heard). Two separate sentences: „A név: …. Az e-mail-cím: ….”
// Owner 2026-12-15: an accented address was misheard – the caller spells the part before the @.
const SPELL_ASK={hu:'Elnézést, az e-mail-címet nem hallottam biztosan. Kérem, betűzze el a kukac előtti részt, például így: vé, a, el, ká, a; utána mondja: kukac gmail pont com.',
 de:'Entschuldigung, die E-Mail-Adresse habe ich nicht sicher verstanden. Bitte buchstabieren Sie den Teil vor dem At-Zeichen, danach zum Beispiel: at gmail Punkt com.',
 en:"Sorry, I didn't catch the e-mail address for sure. Please spell the part before the at sign, then say for example: at gmail dot com.",
 si:'Oprostite, e-poštnega naslova nisem zanesljivo razumel. Prosim, črkujte del pred afno, nato povejte na primer: afna gmail pika com.'};
const CONFIRM={hu:(n,m)=>`${n?'A név: '+n+'. ':''}Az e-mail-cím: ${m}. Jól értettem, és rögzíthetem a foglalási igényt ezekkel az adatokkal?`,
 de:(n,m)=>`${n?'Der Name: '+n+'. ':''}Die E-Mail-Adresse: ${m}. Habe ich das richtig verstanden, und darf ich die Buchungsanfrage so erfassen?`,
 en:(n,m)=>`${n?'The name: '+n+'. ':''}The e-mail address: ${m}. Did I get that right, and may I save the booking request with these details?`,
 si:(n,m)=>`${n?'Ime: '+n+'. ':''}E-poštni naslov: ${m}. Sem prav razumel in lahko povpraševanje zabeležim s temi podatki?`};
// ChatGPT / owner 2026-11-27 (#9 7216063195): the contact number for the request and the Previo option. A valid line
// number is used as it is – not asked, not read back. Asked only when the line gives none (hidden / missing / invalid)
// or the guest wants another number; a number the guest says is read back digit by digit. Caller ID is not an
// identity proof or a permission – only a contact detail.
const PHONE_DECLINED=/^(?:nincs|nem\s+adom|nem\s+szeretném|no|none|nein|kein\p{L}*|ne|nimam|brez)\b/iu;
export function spokenPhone(value){
 const raw=String(value??'').trim();if(!raw||PHONE_DECLINED.test(raw))return null;
 // Spoken digits and Hungarian number words („plusz harminchat húsz…”, „nulla hat harminc…”) → digits, word by word.
 const t=raw.toLowerCase().replace(/(?<!\p{L})(?:plusz|plus)(?!\p{L})/giu,' + ').split(/[\s,.;:]+/).filter(Boolean).map(w=>{
  if(/^\+?\d[\d\/()-]*$/.test(w))return w;
  const x=w.replace(/-/g,'');if(DIGIT_WORDS.has(x))return String(DIGIT_WORDS.get(x));
  const n=huNumber(x);return n!==undefined?String(n):w==='+'?'+':'?';}).join('');
 if(/\?/.test(t))return null;   // a word that is not a number: never guess
 let d=t.replace(/[^0-9+]/g,'');
 if(d.startsWith('00'))d='+'+d.slice(2);else if(d.startsWith('06'))d='+36'+d.slice(2);
 return /^\+?[0-9]{8,15}$/.test(d)?d:null;
}
const SAY_PHONE={hu:'a telefonszám',de:'die Telefonnummer',en:'the phone number',si:'telefonska številka'};
export function speakPhone(phone,lang='hu'){
 const d=DIGITS[lang]||DIGITS.hu;
 return String(phone).replace(/\+/g,({hu:'plusz ',de:'plus ',en:'plus ',si:'plus '}[lang]||'plusz ')).replace(/\d/g,c=>' '+d[c]+' ').replace(/\s+/g,' ').trim();
}
const ASK_PHONE={hu:'Kérem, mondja meg azt a telefonszámot is, amelyen elérhetjük, lassan és tagoltan.',de:'Bitte nennen Sie mir auch eine Telefonnummer, unter der wir Sie erreichen, langsam und deutlich.',
 en:'Please also tell me a phone number we can reach you on, slowly and clearly.',si:'Prosim, povejte mi še telefonsko številko, na kateri vas dosežemo, počasi in razločno.'};
const PHONE_BAD={hu:'Elnézést, a telefonszámot nem értettem pontosan. Kérem, mondja meg újra, számjegyenként.',de:'Entschuldigung, die Telefonnummer habe ich nicht genau verstanden. Bitte nennen Sie sie noch einmal, Ziffer für Ziffer.',
 en:"Sorry, I didn't catch the phone number. Please say it again, digit by digit.",si:'Oprostite, telefonske številke nisem natančno razumel. Prosim, povejte jo še enkrat, številko za številko.'};
// The number the request and the Previo option get: the one the guest gave (asked or another), else the line's number.
export function contactPhone({phone,callerId}){
 const given=spokenPhone(phone),line=callerPhone(callerId);
 return given?{phone:given,source:'guest',line}:line?{phone:line,source:'line',line}:{phone:null,source:null,line:null};
}
export function voiceConfirm({email,name,language='hu',callerId=null,phone=null}){
 const lang=CONFIRM[language]?language:'hu',address=normalizeSpokenEmail(email);
 if(!address)return {ok:false,status:'EMAIL_INVALID',reply:say('email',lang)};
 if(spokenEmailNeedsSpelling(email))return {ok:false,status:'EMAIL_SPELL',reply:SPELL_ASK[lang]};
 const said=String(phone??'').trim(),c=contactPhone({phone,callerId});
 // A number was said but is not a number: ask again (never save a garbled one).
 if(said&&!PHONE_DECLINED.test(said)&&!c.phone)return {ok:false,status:'PHONE_INVALID',reply:PHONE_BAD[lang]};
 // No line number and none said yet: ask once (a „no” means: e-mail only).
 if(!c.phone&&!said)return {ok:false,status:'PHONE_NEEDED',email:address,callerNumber:false,reply:ASK_PHONE[lang]};
 const tail=c.source==='guest'?`, ${SAY_PHONE[lang]}: ${speakPhone(c.phone,lang)}`:'';
 // callerNumber: whether the line's caller number reached us (true/false only – the number itself is never echoed).
 return {ok:false,status:'CONFIRM',email:address,callerNumber:!!c.line,phoneSource:c.source,reply:CONFIRM[lang](spokenName(name),spellEmail(address,lang)+tail)};
}
export async function voiceBookingPreview({utterances,questions=null,email,name,phone,callerId,language,clock,offerFn}){
 const confirmation=voiceConfirm({email,name,phone,callerId,language});
 if(confirmation.status!=='CONFIRM'||!offerFn)return confirmation;
 const guest={name:spokenName(name),email:confirmation.email,phone:contactPhone({phone,callerId}).phone};
 if(!completeReturningContact(guest))return confirmation;
 const stay=stayUtterances(utterances.filter((u,i)=>!isTubTurn(utterances,i)));
 const {facts,language:lang}=stayFacts(utterances,stay,{language,clock,questions});
 if(!facts)return confirmation;
 let offer;try{offer=await offerFn({facts,language:lang,guest});}catch{return confirmation;}
 return offer?.status==='AVAILABLE'?voicePriceConfirmation(confirmation,offer,lang):confirmation;
}

function voicePriceConfirmation(confirmation,offer,language){
 const discount=discountOfferText({language,...offer});
 if(!discount)return confirmation;
 return {...confirmation,status:'CONFIRM_PRICE',acceptedTotal:offer.total,
  reply:speakable(discount,450,language)+' '+confirmation.reply};
}

export async function voiceRequest({utterances,questions=null,email,name=null,phone:spokenNumber=null,consent,conversationId,callerId=null,language='auto',clock=()=>new Date(),
 offerFn,createFn,prefillFn=null,notifyFn=null,checkMailFn=null,acceptedTotal}){
 const stay=stayUtterances(utterances.filter((u,i)=>!isTubTurn(utterances,i)));
 const {facts,language:lang}=stayFacts(utterances,stay,{language,clock,questions});
 const address=normalizeSpokenEmail(email);
 if(!address)return {ok:false,status:'EMAIL_INVALID',reply:say('email',lang)};
 if(spokenEmailNeedsSpelling(email))return {ok:false,status:'EMAIL_SPELL',reply:SPELL_ASK[lang]||SPELL_ASK.hu};
 if(consent!==true)return {ok:false,status:'CONSENT_REQUIRED',reply:say('consent',lang)};
 // Owner 2026-12-24: „betűzd ki még egyszer” is not a yes – read the details back again (spelled), save nothing.
 if(asksToSpellAgain(utterances.at(-1))){const again=voiceConfirm({email,name,phone:spokenNumber,callerId,language:lang});if(again.status==='CONFIRM')return {...again,status:'SPELL_AGAIN'};return again;}
 if(!facts)return {ok:false,status:'FACTS_INCOMPLETE',reply:say('stay',lang)};
 const c=contactPhone({phone:spokenNumber,callerId}),phone=c.phone,guest=spokenName(name);
 let offer=null;try{offer=await offerFn({facts,language:lang,guest:{name:guest,email:address,phone}});}catch{offer=null;}
 if(offer?.status==='UNAVAILABLE')return {ok:false,status:'NOT_FREE',reply:say('full',lang)};
 if(offer?.status!=='AVAILABLE'||!Number.isSafeInteger(offer.total))return {ok:false,status:'CHECK_FAILED',reply:say('failed',lang)};
 if((offer.returningDiscountPct||acceptedTotal!==undefined)&&acceptedTotal!==offer.total){
  const confirmation=voiceConfirm({email,name,phone:spokenNumber,callerId,language:lang});
  const discounted=voicePriceConfirmation(confirmation,offer,lang);
  const price={hu:'A jelenlegi végösszeg',de:'Der aktuelle Gesamtpreis',en:'The current total',si:'Trenutni skupni znesek'}[lang];
  return discounted.status==='CONFIRM_PRICE'?discounted:{...confirmation,status:'CONFIRM_PRICE',acceptedTotal:offer.total,
   reply:speakable(price+' '+String(offer.total)+' forint.',450,lang)+' '+confirmation.reply};
 }
 const tubLines=stayTubLines(utterances,facts);
 const externalId=voiceExternalId(conversationId,stay,address);
 const summary='✅ A hívó telefonon elfogadta az ajánlatot és kérte a foglalást. A rendszer újraellenőrzött ára: '+String(offer.total).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' Ft.\n'+
  (c.source==='guest'?'A hívó által megadott telefonszám (visszaolvasva, megerősítve): '+phone+(c.line&&c.line!==phone?' · a hívás a(z) '+c.line+' számról jött':'')+'. A többi adatot e-mailben kérd el, és töltsd ki a Previóban.\n\n'
   :phone?'A hívó száma a telefonvonalról: '+phone+'. Telefonon csak a nevet és az e-mail-címet kértük el: a többi adatot e-mailben kérd el, és töltsd ki a Previóban.\n\n'
   :'Telefonon csak a nevet és az e-mail-címet kértük el (a hívószám nem érkezett meg): a telefonszámot és a többi adatot e-mailben kérd el, és töltsd ki a Previóban.\n\n')+
  (offer.pricing?.decision?.status==='possible'||offer.pricing?.decision?.status==='unknown'?'A törzsvendég-kedvezményhez kezelői ellenőrzés szükséges.\n\n':'')+
  (tubLines.length?'Dézsaigény (telefonon, a Previo-megjegyzésbe is beírva):\n'+tubLines.map(l=>'– '+l).join('\n')+'\n\n':'')+
  'A hívó mondatai (kezelői összefoglaló):\n'+stay.map(t=>'– '+String(t).trim().replace(/\s+/g,' ').slice(0,500)).join('\n');
 let created;
 // Owner 2026-12-02: a repeated tool call of the same call is already recorded (409) – carry on with that case (the
 // Previo option is idempotent per case, so the same option is found, never a second one).
 try{created=await createFn({externalId,facts:{...facts,email:address,...(phone?{phone}:{}),...(guest?{name:guest}:{}),language:lang},summary});}
 catch(error){created=error?.code==='ALREADY_RECORDED'?{caseId:'tm-'+createHash('sha256').update('phone:'+externalId,'utf8').digest('hex').slice(0,24),repeated:true}:null;}
 if(!created?.caseId)return {ok:false,status:'SAVE_FAILED',reply:say('failed',lang)};
 let option={status:'off'};
 if(prefillFn){try{option=await prefillFn({caseId:created.caseId,facts,email:address,phone:phone||'',name:guest,pricing:offer.pricing,...(tubLines.length?{mainNote:tubLines.join(' | ')}:{})});}catch{option={status:'failed'};}}
 const opt=option?.status==='created';
 // Owner 2026-12-15: the check letter only for a NEW case whose option is written (and read back with the accepted dates).
 let mail='off';
 if(opt&&!created.repeated&&checkMailFn){try{mail=await checkMailFn({to:address,caseId:created.caseId,language:lang,name:guest,facts,total:offer.total,hotTub:tubLines.length>0});}catch{mail='failed';}}
 if(notifyFn&&!created.repeated){try{await notifyFn(option?.reason==='PREVIO_DATES_MISMATCH'?DATES_MISMATCH_TEXT:opt?'Csak e-mail-cím; a Previo-tesztben 48 órás opcióként előre kitöltve ('+option.unit+'. egység) – ellenőrizd, a többi adatot kérd el e-mailben.':'Csak e-mail-cím – a Previo-opció nem jött létre, kezeld a napi kezelőben.',created.caseId);}catch{}}
 return {ok:true,status:opt?'OPTION_CREATED':'REQUEST_SAVED',caseId:created.caseId,option:opt?{unit:option.unit}:null,callerNumber:!!c.line,phoneSource:c.source,
  checkMail:mail,reply:say(opt?(mail==='sent'?'optionMail':'option'):'saved',lang,speakEmail(address,lang))};
}
