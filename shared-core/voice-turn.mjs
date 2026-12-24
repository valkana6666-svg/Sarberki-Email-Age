// Owner 2026-11-25 (#9 7170471506, „Kösd rá”): the phone channel (Retell custom function) answered by OUR shared engine.
// The provider only does speech, the call and the tool call; every reply comes from the same chat engine
// (createChatInquirySession), the same checked offer (buildChatOffer, Previo TEST read-only) and the same fact-bound
// assist as the chatbot – no second decision engine. Stateless: each call replays the caller's utterances of the call
// (from the provider's transcript or the tool arguments), so nothing is stored. No write, request, e-mail or booking.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {createChatInquirySession,shortTurnKind,assistWanted} from '../sarberki-chatbot-project/chat-session.mjs';
import {requestFacts} from '../sarberki-chatbot-project/chat-request-client.mjs';
import {hotTubWished,withoutPhoneQuestion} from '../sarberki-chatbot-project/chat-view.mjs';
import {normalizeSpoken,speakNumbersHu} from './voice-normalize.mjs';
import {callTranscript} from './voice-transcript.mjs';
import {PLACEHOLDER} from './inquiry-channel-adapters.mjs';
import {depositPolicyForBooking} from '../sarberki-core.mjs';
import {cabinPriceInfo,nightlyPriceForPersons} from '../business/sarberki/cabin-price-info.mjs';
import {cabinQuestionAnswer} from '../business/sarberki/cabin-question.mjs';
import {allCabinsFollowUp} from '../business/sarberki/cabin-descriptions.mjs';
import {normalizeSpokenEmail,speakEmail,spellEmail,spokenEmailNeedsSpelling,asksToSpellAgain} from './voice-request.mjs';
import {isStaffRequest,staffAnswer} from './staff-transfer.mjs';
import {staffRequestKind,cancelText,requestedShift,bookingNameFromText,phoneContactText} from './cancellation-request.mjs';
import {callTubState,tubDays,tubPricePer24h,isTubTurn,isTubRequest,tubTexts,parseTubRequest,tubReply,outsideDays,tubDayList,namedDays} from './voice-tub.mjs';
import {chatbotReply} from '../chatbot-v1.mjs';
import {fishingQuestion} from '../fishing-rules.mjs';
import {guestFact,guestFactAnswers} from '../business/sarberki/guest-facts.mjs';
const cabinPriceQuestion=t=>chatbotReply({message:t}).intent==='price';
const NIGHT_PRICE_Q=/mennyi|mennyibe|(?<!\p{L})ár(?:a|at)?(?!\p{L})|kerül|how\s+much|price|cost|kostet|preis|koliko|cena|stane/iu;

const PHONE_THANKS={hu:'Szívesen! Van még valamiben segíthetek?',de:'Gern geschehen! Kann ich Ihnen noch bei etwas helfen?',en:'You are welcome! Can I help you with anything else?',si:'Ni za kaj! Vam lahko še s čim pomagam?'};
const GOODBYE=/viszlát|viszlat|viszhall|viszonthall|viszontlát|viszontlat|good\s*bye|(?<!\p{L})bye(?!\p{L})|wiederhören|wiederhoeren|wiedersehen|tschüss|tschuess|nasvidenje|na\s+svidenje|adijo/iu;
const PHONE_BYE={hu:'Köszönjük a hívását! Viszonthallásra!',de:'Vielen Dank für Ihren Anruf! Auf Wiederhören!',en:'Thank you for calling! Goodbye!',si:'Hvala za klic! Nasvidenje!'};
const MAX_UTTERANCES=40,MAX_LEN=1000;

// The caller's own utterances, oldest first. Retell sends the call with its transcript; a tool may also pass them as
// arguments (args nested or at the root). Agent lines are never replayed as guest text.
// The phone version of the chat's booking answer (same facts; the booking is valid only after the team confirms).
const PHONE_BOOKING={
 hu:'Szívesen, telefonon is tud foglalni. Kérem, mondja meg az érkezés és a távozás napját, hány felnőtt és hány gyerek jön, a gyerekek életkorát, és ha van, a kívánt háztípust. Ellenőrzöm a szabad helyet és az árat; a foglalás munkatársunk külön visszaigazolásával érvényes.',
 de:'Gerne, Sie können auch telefonisch buchen. Bitte nennen Sie An- und Abreisetag, die Zahl der Erwachsenen und der Kinder mit Alter und, falls gewünscht, den Haustyp. Ich prüfe Verfügbarkeit und Preis; die Buchung gilt erst nach Bestätigung durch unser Team.',
 en:'Of course, you can book by phone too. Please tell me your arrival and departure dates, how many adults and children are coming, the children\'s ages and, if you like, the cabin type. I will check availability and the price; the booking is valid once our team confirms it.',
 si:'Seveda, rezervirate lahko tudi po telefonu. Prosim, povejte datum prihoda in odhoda, število odraslih in otrok ter starost otrok in po želji tip hiške. Preverim prosto mesto in ceno; rezervacija velja po potrditvi naše ekipe.'};

export function callerUtterances(body){
 const b=body&&typeof body==='object'?body:{},args=b.args&&typeof b.args==='object'?b.args:b;
 const fromCall=Array.isArray(b.call?.transcript_object)?b.call.transcript_object.filter(x=>x?.role==='user'&&typeof x.content==='string').map(x=>x.content):null;
 const list=fromCall&&fromCall.length?fromCall:Array.isArray(args.caller_messages)?args.caller_messages:typeof args.message==='string'?[args.message]:[];
 const own=list.filter(x=>typeof x==='string').map(x=>x.trim().slice(0,MAX_LEN)).filter(Boolean);
 // Owner's call 2026-12-13: the agent's model once sent a stale list (4 of 10 sentences), so the caller got the answer
 // to an old question. The platform's own history (system__conversation_history) is the source when present; the
 // model's last sentence is added only if the history does not have it yet.
 const heard=fromCall&&fromCall.length?[]:callTranscript(args.conversation_history).filter(l=>l.role==='caller').map(l=>l.text.slice(0,MAX_LEN));
 const key=x=>x.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const merged=heard.length?[...heard,...(own.length&&!heard.some(h=>key(h)===key(own.at(-1)))?[own.at(-1)]:[])]:own;
 return merged.slice(-MAX_UTTERANCES);
}

// Spoken numbers → written forms the engine knows (HU/DE/EN/SI), voice channel only: shared-core/voice-normalize.mjs.
export {normalizeSpokenHu} from './voice-normalize.mjs';

// Spoken form of an engine reply: no letter greeting or section titles, no bullet dashes, short.
const DROP=/^(?:Kind regards,?|Freundliche Grüße,?|Lep pozdrav,?|Üdvözlettel:?|Tisztelt .*!|Kedves .*[!,]|Dear .*,|Guten Tag.*!|Sehr geehrte.*,|Pozdravljeni.*!|Köszönjük érdeklődését\.|Vielen Dank für Ihre Anfrage\.|Thank you for your enquiry\.|Hvala za vaše povpraševanje\.|Szállás|Accommodation|Unterkunft|Nastanitev|Ár és díjak|Price and charges|Preis und Gebühren|Cena in stroški|Foglalási feltételek|Booking terms|Buchungsbedingungen|Pogoji rezervacije|Az ajánlathoz még szükségünk van|Details still needed|Noch benötigte Angaben|Podatki za dopolnitev|Kiegészítő információk|Additional information|Weitere Informationen|Dodatne informacije|Üdvözlettel.*|Best regards.*|Mit freundlichen Grüßen.*|Lep pozdrav.*|Sárberki.*|\(Automati.*\)|\(Samodejn.*\))$/u;
// Spoken dates and prices (owner 2026-11-25): „2027.06.10.” / „10.06.2027” read badly aloud – month names instead;
// „128 200 Ft” → „128200 forint” (one number for the voice).
const MONTHS={hu:['január','február','március','április','május','június','július','augusztus','szeptember','október','november','december'],
 de:['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'],
 en:['January','February','March','April','May','June','July','August','September','October','November','December'],
 si:['januarja','februarja','marca','aprila','maja','junija','julija','avgusta','septembra','oktobra','novembra','decembra']}; // Slovene dates take the genitive („14. septembra 2027”)
const CURRENCY={hu:'forint',de:'Forint',en:'forints',si:'forintov'};
export function speechify(text,lang='hu'){
 const M=MONTHS[lang]||MONTHS.hu;let t=String(text||'');
 t=t.replace(/\b(20\d{2})\.\s?(\d{2})\.\s?(\d{2})(\.?)(?=(\s+\p{Lu})?)/gu,(m,y,mo,d,dot,cap)=>Number(mo)>=1&&Number(mo)<=12?(lang==='hu'?`${y}. ${M[mo-1]} ${Number(d)}.`:(lang==='en'?`${Number(d)} ${M[mo-1]} ${y}`:`${Number(d)}. ${M[mo-1]} ${y}`)+(dot&&cap?'.':'')):m);
 t=t.replace(/\b(\d{2})\.(\d{2})\.(20\d{2})\b/g,(m,d,mo,y)=>Number(mo)>=1&&Number(mo)<=12?(lang==='hu'?`${y}. ${M[mo-1]} ${Number(d)}.`:lang==='en'?`${Number(d)} ${M[mo-1]} ${y}`:`${Number(d)}. ${M[mo-1]} ${y}`):m);
 // Owner's call 2026-11-26: „14:00” was read as „tizennégy óra nulla” – clock times as „14 óra” (minutes only when not 00).
 if(lang==='hu')t=t.replace(/(?<![\d:])([01]?\d|2[0-3]):00(?=\s+ór)/g,(m,h)=>String(Number(h)));
 if(lang==='hu')t=t.replace(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g,(m,h,mm)=>Number(h)+' óra'+(mm==='00'?'':' '+Number(mm)+' perc'));
 t=t.replace(/(\d{1,3}(?:[  .]\d{3})+|\d+)\s?(?:Ft|HUF)\b/g,(m,n)=>n.replace(/[  .]/g,'')+' '+(CURRENCY[lang]||CURRENCY.hu));
 return t;
}
// The booking-status / terms part of a letter is not read on the phone (legal text; the checked offer says it briefly).
const CUT=/\n\s*(?:Foglalás állapota|Booking status|Reservierungsstatus|Status rezervacije|Foglalási feltételek|Booking terms|Buchungsbedingungen|Pogoji rezervacije)\s*\n[\s\S]*$/u;
// On the phone the caller speaks, not writes.
const SAY={hu:[[/7=6 kedvezmény/gu,'kedvezmény: minden hetedik éjszaka ingyenes'],[/\/felnőtt\/éj/gu,' felnőttenként és éjszakánként'],[/\/éj(?!\p{L})/gu,' éjszakánként'],[/\+(?=\S)/gu,'plusz '],[/írja meg/gu,'mondja meg'],[/Írja meg/gu,'Mondja meg'],[/írjon nekünk/gu,'szóljon nekünk'],[/írjon bátran/gu,'kérdezzen bátran']],de:[[/7=6-Angebot/gu,'Angebot, jede siebte Nacht gratis'],[/schreiben Sie uns/gu,'sagen Sie uns']],en:[[/the 7=6 offer/giu,'the offer of every seventh night free'],[/please write/giu,'please tell us']],si:[[/ponudba 7=6/gu,'ponudba vsaka sedma noč brezplačno'],[/napišite/gu,'povejte']]};
// Letter placeholders („the availability is confirmed separately”, „the total price follows”) are noise on the phone
// (owner's ElevenLabs call 2026-11-25): the caller hears only the facts and the question.
const dropPlaceholders=(t,lang)=>{for(const p of [...(PLACEHOLDER[lang]||[]),...(PLACEHOLDER.hu||[])])t=t.split(p).join('');return t;};
// Owner's call 2026-12-08: „5 000/2 500 forint” was read as one jumble – a pair of numbers is said with „illetve”.
const PAIR={hu:', illetve ',de:' bzw. ',en:' and ',si:' oziroma '};
const WEB={hu:'a Sárberki honlapján olvasható',de:'auf der Sárberki-Webseite',en:'on the Sárberki website',si:'na spletni strani Sárberki'};
export function speakable(text,max=700,lang='hu'){
 text=String(text||'').replace(/(\d)\s*\/\s*(?=\d)/g,'$1'+(PAIR[lang]||PAIR.hu));
 // Owner's call 2026-12-10: a web address came out on the phone as „…igen.hu/sarberki-horgaszto-…”. A link is never read
 // out: the caller hears where to find it.
 text=text.replace(/https?:\/\/[^\s)]+?(?=[.,;!?]?(?:\s|$))/g,WEB[lang]||WEB.hu);
 text=speechify(dropPlaceholders(String(text||'').replace(CUT,''),lang),lang);
 for(const [re,to] of SAY[lang]||[])text=text.replace(re,to);
 if(lang==='hu')text=speakNumbersHu(text);
 if(lang==='hu')text=text.replace(/(?<![\d.])1 km-en belül/g,'egy kilométeren belül'); // guest facts: SPAR „1 km-en belül”
 // Owner's call 2026-11-28: the agent stalled on / mangled long number words („háromszázhúszezer-ötszáz” came out as
 // „…ötszaved”) and said them well only the second time. On the phone a long amount is said in its natural groups:
 // „háromszázhúsz ezer ötszáz” – the same number, shorter words for the voice and for the agent's own model. A year
 // before a month („kétezer-huszonhét március”) stays one word: it was always said well.
 if(lang==='hu')text=text.replace(/(?<!\p{L})((?:egy|két|kettő|három|négy|öt|hat|hét|nyolc|kilenc|tíz|tizen|húsz|huszon|harminc|negyven|ötven|hatvan|hetven|nyolcvan|kilencven|száz)*)ezer(?:-((?:egy|két|kettő|három|négy|öt|hat|hét|nyolc|kilenc|tíz|tizen|húsz|huszon|harminc|negyven|ötven|hatvan|hetven|nyolcvan|kilencven|száz)+))?(?![\p{L}-])(?!\s+(?:január|február|március|április|május|június|július|augusztus|szeptember|október|november|december))/gu,(m,a,b)=>[a,'ezer',b].filter(Boolean).join(' '));
 const lines=String(text||'').split('\n').map(l=>l.trim()).filter(l=>l&&!DROP.test(l)).map(l=>l.replace(/^[–-]\s*/,''));
 let out=lines.join(' ').replace(/\s+/g,' ').trim();
 if(out.length>max){
  // Keep the first sentences and the question the caller must answer (a long reply is interrupted on the phone).
  const sentences=out.match(/[^.?!]+[.?!]+(?=\s|$)|[^.?!]+$/g)||[out],question=sentences.find(x=>x.trim().endsWith('?'));
  let keep='';for(const x of sentences){if((keep+x).length>max-(question&&!keep.includes(question)?question.length:0))break;keep+=x;}
  if(question&&!keep.includes(question.trim()))keep=keep.trim()+' '+question.trim();
  out=(keep||out.slice(0,max)).replace(/\s+/g,' ').trim();
 }
 return out;
}

// Provider authentication: our own shared key header (constant time), and – when the provider key is configured –
// the Retell signature "v=<ms>,d=<hex HMAC-SHA256(apiKey, body+ms)>" within 5 minutes (retell-sdk webhook_auth).
export function voiceAuthorized({headers,raw,env,now=Date.now()}){
 const key=env.VOICE_TURN_KEY,got=headers.get('x-sarberki-voice-key')||'';
 if(typeof key!=='string'||key.length<32)return false;
 const a=Buffer.from(got),b=Buffer.from(key);if(a.length!==b.length||!timingSafeEqual(a,b))return false;
 if(typeof env.RETELL_API_KEY==='string'&&env.RETELL_API_KEY.length>=16){
  const m=/^v=(\d+),d=([a-f0-9]{64})$/.exec(headers.get('x-retell-signature')||'');if(!m)return false;
  if(Math.abs(now-Number(m[1]))>5*60000)return false;
  const want=createHmac('sha256',env.RETELL_API_KEY).update(raw+m[1]).digest('hex');
  if(!timingSafeEqual(Buffer.from(want),Buffer.from(m[2])))return false;
 }
 return true;
}

// One phone turn: replay → engine reply → checked offer when the stay is complete → fact-bound assist for a free question.
// Live call 2026-11-25 (call_33a50b16…): after a checked offer, „Normál tóra szeretnék” / „két horgászjegy … négy
// napra” got the offer again, and „Szeretném lefoglalni, megfelel” got the data questions again (the free-question
// model saw only that one sentence). Now: the offer is read only when THIS utterance changed the stay or asks about
// it (price / free / total); a side question goes to the fact-bound model WITH the caller's last words as context; a
// booking acceptance gets an honest fixed reply (this line cannot book yet).
// Owner's call 2026-11-26: „Mennyibe kerül?” right after a fishing-ticket question and „És a rekordtóra mennyibe kerül?”
// got the accommodation offer again. A price word about a side topic (ticket, lake, tub, dog…) – or a short price
// question right after one – is a side question; naming the stay („szállás”, „ház”) always means the stay.
const SIDE_TOPIC=/horgász|horgasz|jegy|rekord|(?<!\p{L})t[óo](?:ra|n|ba|hoz|nál)?(?!\p{L})|normáltó|dézsa|dezsa|kutya|háziállat|parkol|reggeli|étkez|ticket|fishing|lake|hot\s*tub|dog|angel|teich|badezuber|hund|ribol|jezer|kad|pes/iu;
const STAY_WORDS=/szállás|szallas|(?<!\p{L})(?:fa)?ház(?:at|ért|ra)?(?!\p{L})|faház|unterkunft|haus|accommodation|cabin|stay|nastanit|hišk|hisk/iu;
function stayQuestion(utterances,last){
 if(!STAY_ASK.test(last))return false;
 // „Actually, no hot tub. What's the total now?” – taking back the tub and asking the total is about the stay.
 if(/\bno\s+hot\s*tub|without\s+(?:the\s+|a\s+)?hot\s*tub|kein(?:en)?\s+badezuber|ohne\s+badezuber|brez\s+(?:\p{L}+\s+)?kad|mégse\p{L}*[^.?!]{0,20}dézs|dézs\p{L}*[^.?!]{0,20}(?:mégse|nem\s+kell)/iu.test(last))return true;
 if(STAY_WORDS.test(last))return true;
 if(SIDE_TOPIC.test(last))return false;
 const short=String(utterances.at(-1)).trim().split(/\s+/).length<=4;
 return !(short&&utterances.length>1&&SIDE_TOPIC.test(String(utterances.at(-2))));
}
const STAY_ASK=/mennyi|mennyibe|(?<![\p{L}\d-])(?<!\d-)ár(?:a|at)?(?!\p{L})|összesen|osszesen|kerül|kerul|szabad|kiadó|kiado|kost|preis|insgesamt|frei|how\s+much|price|cost|total|available|koliko|cena|stane|skupaj|prost/iu;
// Owner's call 2026-12-06: „Rendben, akkor szeretnék foglalni.” was not a booking wish → the whole stay was asked again.
const ACCEPT=/lefoglal|foglaln[áa]|foglalom|szeretn[ée]\p{L}*\s+(?:most\s+)?(?:le)?foglalni|(?:akar\p{L}*|kívánunk|kívánok)\s+(?:le)?foglalni|foglalni\s+(?:szeretn|akar)|(?:like|want)\s+to\s+(?:book|reserve)|reservieren|elfogad|megfelel|ezt\s+kér|azt\s+kér|book\s+it|we'?ll\s+take|i'?ll\s+take|let'?s\s+book|buchen|nehmen\s+(?:wir|es)|rezerviral|rezervirati|vzamemo/iu;
// Owner's call 2026-12-14: „Köszönöm szépen! Csak információ érdekelt. … Igen, igen! Ööö, nem, nem, nem szeretnék
// foglalni mégsem.” was taken as a booking („örülünk, hogy megfelel”). A spoken no / „just information” is never a yes.
const DECLINE=/(?<!\p{L})(?:nem|ne)\s+(?:\p{L}+\s+){0,2}(?:le)?foglal|mégse\p{L}*\s+(?:\p{L}+\s+){0,2}(?:le)?foglal|csak\s+(?:egy\s+)?(?:információ|infó|érdeklőd|kérdez)|(?:don'?t|do\s+not|won'?t)\s+(?:want\s+to\s+)?(?:book|reserve)|just\s+(?:asking|information|info)|no\s+thanks|doch\s+nicht|nicht\s+(?:buchen|reservieren)|nur\s+(?:eine\s+)?(?:info|information|frage)|ne\s+(?:bom|bomo|želim|zelim)|samo\s+(?:informacij|sprašuj)/iu;
const DECLINE_REPLY={hu:'Rendben, köszönjük az érdeklődést! Ha később foglalna, keressen minket bátran. Viszonthallásra!',
 de:'Alles klar, vielen Dank für Ihr Interesse! Wenn Sie später buchen möchten, melden Sie sich gerne. Auf Wiederhören!',
 en:'All right, thank you for your interest! If you would like to book later, just get in touch. Goodbye!',
 si:'V redu, hvala za zanimanje! Če boste želeli rezervirati kasneje, nas kar pokličite. Nasvidenje!'};
const ACCEPT_REPLY={hu:'Köszönjük, örülünk, hogy megfelel! Ezen a vonalon most nem tudjuk véglegesíteni a foglalást. Kérjük, küldje el az igényét a honlapunk chatjében vagy e-mailben, és munkatársunk visszaigazolja.',
 de:'Vielen Dank, schön, dass es passt! Über diese Leitung können wir die Buchung derzeit nicht abschließen. Bitte senden Sie Ihre Anfrage über den Chat auf unserer Website oder per E-Mail – unser Team bestätigt sie.',
 en:"Thank you, glad it suits you! We can't complete the booking on this line yet. Please send your request through the chat on our website or by e-mail, and our team will confirm it.",
 si:'Hvala, veseli nas, da vam ustreza! Rezervacije po tej liniji trenutno ne moremo dokončati. Prosimo, pošljite povpraševanje prek klepeta na naši spletni strani ali po e-pošti, naša ekipa ga bo potrdila.'};
// Owner 2026-11-25: on the phone (cost per minute) only the essentials – free or not, and the total price. Deposit,
// payment deadline and cancellation only when the caller asks about them or wants to book; the e-mail offer carries
// the details. The chat-form sentence and the extras are never read on the phone.
const TERMS_ASK=/le\s+(?:\p{L}+\s+){0,2}mond|foglaló|foglalo|előleg|eloleg|befizet|átutal|atutal|utaln|határid|hatarid|lemond|deposit|pay(?:ment)?|cancel|refund|anzahlung|zahl|überweis|storn|predplač|predplac|plačil|placil|nakazil|odpoved|odpov/iu;
// Owner's call 2026-11-28 (Nagy Sándor): after the offer „Mondják ezt, mennyibe kerül?” got the whole offer again – a
// price question about the same stay gets only the price; „Igen, szeretném.” is a yes to „Szeretné lefoglalni?”; a
// name alone after the e-mail request gets „and your e-mail address?” (not silence).
const PRICE_ONLY=/mennyi|mennyibe|(?<![\p{L}\d-])(?<!\d-)ár(?:a|at)?(?!\p{L})|kerül|kerul|how\s+much|price|cost|kostet|preis|koliko|cena|stane/iu;
const AVAIL_WORDS=/szabad|kiadó|kiado|available|frei|prost/iu;
const YES_ONLY=/^\s*(?:(?:igen|persze|jó|jo|rendben|mehet|természetesen|termeszetesen|szeretném|szeretnem|szeretnénk|yes|yeah|sure|ja|gerne|da|seveda)[\s,.!]*)+(?:(?:szeretném|szeretnénk|kérem|kérjük|foglaljuk|legyen|please|bitte|prosim)[\s,.!]*)*$/iu;
const NAME_ONLY=/^\s*(?:(?:a\s+)?nevem\s+|én\s+|my\s+name\s+is\s+|ich\s+heiße\s+|ime\s+mi\s+je\s+)?\p{Lu}\p{Ll}+(?:[\s-]+\p{Lu}\p{Ll}+){1,2}(?:\s+vagyok)?\s*[.!]?\s*$/u;
const ASK_EMAIL_ONLY={hu:'Köszönöm. Kérem, most mondja meg lassan és tagoltan az e-mail-címét is.',de:'Danke. Bitte nennen Sie mir jetzt langsam und deutlich auch Ihre E-Mail-Adresse.',
 en:'Thank you. Now please tell me your e-mail address, slowly and clearly.',si:'Hvala. Prosim, zdaj počasi in razločno povejte še svoj e-poštni naslov.'};
const ASK_BOOK={hu:'Szeretné lefoglalni?',de:'Möchten Sie buchen?',en:'Would you like to book it?',si:'Želite rezervirati?'};
const TERMS={hu:(pct,amt,h)=>`Foglalóként a szállásdíj ${pct}%-át, ${amt} forintot kell banki átutalással befizetni, a visszaigazolástól számított ${h<=24?'24 órán':'7 napon'} belül.`,
 de:(pct,amt,h)=>`Als Anzahlung sind ${pct}% des Unterkunftspreises, ${amt} Ft, per Banküberweisung innerhalb von ${h<=24?'24 Stunden':'7 Tagen'} nach der Bestätigung zu zahlen.`,
 en:(pct,amt,h)=>`The deposit is ${pct}% of the accommodation price, ${amt} HUF, by bank transfer within ${h<=24?'24 hours':'7 days'} of the confirmation.`,
 si:(pct,amt,h)=>`Predplačilo je ${pct}% cene nastanitve, ${amt} Ft, z bančnim nakazilom v ${h<=24?'24 urah':'7 dneh'} po potrditvi.`};
// Cancellation only when asked about it (owner 2026-11-25: the phone says as little as needed).
const CANCEL_ASK=/le\s+(?:\p{L}+\s+){0,2}mond|lemond|cancel|refund|storn|odpoved|odpov/iu;
// Deposit / payment words (without the cancellation ones).
const DEPOSIT_ASK=/foglaló|foglalo|előleg|eloleg|befizet|átutal|atutal|utaln|határid|hatarid|deposit|pay(?:ment)?|anzahlung|zahl|überweis|predplač|predplac|plačil|placil|nakazil/iu;
export function voiceOffer(offer,{lang='hu',withTerms=false,withCancel=false,onlyTerms=false,onlyPrice=false,now=new Date()}={}){
 if(!offer||typeof offer.text!=='string')return null;
 const lines=offer.text.split('\n').map(l=>l.trim()).filter(Boolean);
 if(offer.status!=='AVAILABLE')return lines.join(' ');
 // A question about the terms of an offer already given: only the answer (no repeated offer).
 const out=onlyTerms?[]:onlyPrice?[(lines[1]||'').replace(/\s*\([^)]*\)/,'')]:[lines[0],(lines[1]||'').replace(/\s*\([^)]*\)/,'')];
 if(withTerms&&Number.isSafeInteger(offer.deposit)&&Number.isFinite(offer.depositPct)){
  const p=depositPolicyForBooking({guestCount:2,bookingAt:now.toISOString(),arrivalDate:offer.arrival});
  out.push((TERMS[lang]||TERMS.hu)(offer.depositPct,offer.deposit,p?.paymentWindowHours??168));
 }
 if(withCancel){const cancel=lines.find(l=>/^(Lemondás|Stornierung|Cancellation|Odpoved):/.test(l));if(cancel)out.push(cancel);}
 out.push(ASK_BOOK[lang]||ASK_BOOK.hu);
 return out.filter(Boolean).join(' ');
}
const ACCEPT_TUB={hu:'A dézsabérlést is írja bele az igénybe, a szabad időpontot munkatársunk egyezteti.',de:'Bitte vermerken Sie den Badezuber in der Anfrage; den freien Termin stimmt unser Team ab.',en:'Please mention the hot tub in your request; our team will arrange the free slot.',si:'Masažno kad navedite v povpraševanju, prost termin bo uskladila naša ekipa.'};
// Owner 2026-11-26 (PERM-20261126-VOICE-OPTION): with the phone request on (VOICE_INTAKE=test-only), a booking
// acceptance gets the deposit terms and ONE question for the e-mail address; the agent then reads it back and calls
// sarberki_request (voice-request), which saves the request and pre-fills a 48-hour Previo TEST option.
// Owner 2026-11-26: ask the caller to say the address slowly and clearly (fewer mishearings, no spelling round).
// Owner 2026-11-26 (after the first booking call): the name too, then the e-mail address.
const YES_START=/^\s*(?:igen|persze|rendben|jó|yes|yeah|sure|ja|gerne|da|seveda)\b/iu;
const TUB_CHECK=/rögzít|felír|felvett|beír|benne\s+van|megvan|meg\s+van|noted|added|recorded|notiert|eingetragen|zabelež|\?\s*$/iu;
// What the caller already said of the contact details (owner's call 2026-12-06 11:40: name and e-mail were given, then
// asked again after the tub).
function contactGiven(utterances){
 const said=utterances.slice(0,-1).map(String);
 const email=said.some(u=>/@|kukac|\bat\b.*\b(?:dot|pont)\b|gmail|freemail|hotmail|yahoo|citromail/iu.test(u));
 const name=email||said.some(u=>NAME_ONLY.test(u)&&!/\d|@|kukac/iu.test(u)||/(?<!\p{L})(?:a\s+nevem|a\s+név|név:|my\s+name|ich\s+heiße|mein\s+name|ime\s+mi\s+je)(?!\p{L})/iu.test(u));
 return {name,email};
}
// After the tub the booking goes on from where it was: both given → ready to record; the name only → the e-mail.
function contactNext(c,lang){
 if(c.email)return {hu:'A nevét és az e-mail-címét már megadta: ezekkel rögzíthetem a foglalási igényt?',de:'Ihren Namen und Ihre E-Mail-Adresse haben Sie schon genannt: Darf ich die Buchungsanfrage damit aufnehmen?',
  en:'You have already given your name and e-mail address: may I record the booking request with them?',si:'Ime in e-poštni naslov ste že povedali: lahko z njima zabeležim rezervacijo?'}[lang];
 if(c.name)return (ASK_EMAIL_ONLY[lang]||ASK_EMAIL_ONLY.hu).replace(/^[^.]*\.\s*/,'');
 return CONTACT_AFTER_SUMMARY[lang]||CONTACT_AFTER_SUMMARY.hu;
}
// Owner 2026-12-06: the hot tub price is said with the cabin price, and that it is paid on site.
const ON_SITE={hu:'ezt a helyszínen kell rendezni',de:'zahlbar vor Ort',en:'payable on site',si:'plačljivo na kraju samem'};
const CONTACT_AFTER_SUMMARY={hu:'Ha így minden rendben, kérem, mondja meg a nevét, majd lassan és tagoltan az e-mail-címét.',de:'Wenn alles stimmt, nennen Sie mir bitte Ihren Namen und dann langsam und deutlich Ihre E-Mail-Adresse.',
 en:'If everything is right, please tell me your name, then your e-mail address slowly and clearly.',si:'Če je vse prav, mi prosim povejte svoje ime in nato počasi in razločno svoj e-poštni naslov.'};
const spokenDate=(iso,lang,year=false)=>{const m=(MONTHS[lang]||MONTHS.hu)[+iso.slice(5,7)-1],d=+iso.slice(8),y=iso.slice(0,4);
 return lang==='hu'?`${year?y+'. ':''}${m} ${d}.`:lang==='en'?`${m} ${d}${year?', '+y:''}`:`${d}. ${m}${year?' '+y:''}`;};
const stayNightsOf=(a,d)=>Math.round((Date.parse(d+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
// The tub days are not clear yet (none said, or only days outside the stay): the cabin booking is taken, which days?
function tubDaysMissing(req,lang,stay,{deposit=false}={}){
 // deposit: said right after the deposit terms – the on-site phrase says the deposit is for the cabin only (owner 12-06).
 const os=deposit?{hu:'a foglaló csak a faházra vonatkozik, a dézsát a helyszínen külön kell fizetni',de:'die Anzahlung gilt nur für die Hütte, den Badezuber zahlen Sie vor Ort',en:'the deposit is for the cabin only, the hot tub is paid on site',si:'ara velja samo za hiško, kad plačate na kraju samem'}:ON_SITE;
 const span=`${spokenDate(stay.arrival,lang)} – ${spokenDate(stay.departure,lang)}`;
 const out=req.outside?.length?req.outside.map(x=>x+'.').join({hu:' és ',de:' und ',si:' in '}[lang]||' and '):'';
 const many=req.outside?.length>1;
 return {hu:`A faházfoglalási igényét felvettük. A dézsa ${req.persons} főre 24 óránként ${req.per24h} forint; ${os.hu}. ${out?`A megadott ${many?'napok':'nap'} (${out}) nem ${many?'esnek':'esik'} a tartózkodás idejére (${span}), ezért kérem,`:'A dézsánál még nem egyértelmű a dátum: kérem,'} mondja meg, melyik napokra szeretné a dézsát.`,
  de:`Ihre Hüttenbuchung habe ich aufgenommen. Beim Badezuber ${out?`${many?'liegen die genannten Tage':'liegt der genannte Tag'} (${out}) nicht im Aufenthalt (${span})`:'ist das Datum noch nicht klar'}: An welchen Tagen möchten Sie ihn? Für ${req.persons} Personen kostet er ${req.per24h} Forint pro 24 Stunden, ${os.de}.`,
  en:`I have taken your cabin booking request. For the hot tub ${out?`the day${many?'s':''} you said (${out.replace(/\./g,'')}) ${many?'are':'is'} outside the stay (${span})`:'the days are not clear yet'}: which days would you like it? For ${req.persons} guests it is ${req.per24h} forints per 24 hours, ${os.en}.`,
  si:`Vašo rezervacijo hiške sem zabeležil. Pri masažni kadi ${out?`${many?'navedeni dnevi':'navedeni dan'} (${out}) ${many?'niso':'ni'} v času bivanja (${span})`:'datum še ni jasen'}: za katere dni jo želite? Za ${req.persons} oseb stane ${req.per24h} forintov na 24 ur, ${os.si}.`}[lang];
}
// The whole booking read back once, the tub with its days (owner 2026-12-06).
function bookingSummary({sn,f,req,offer,lang}){
 const n=stayNightsOf(f.arrival,f.departure),ad=Number.isInteger(sn.adults)?sn.adults:0,ch=Number.isInteger(sn.children)?sn.children:0,guests=ad+ch;
 const cabin=sn.cabin||f.cabin||'';
 const days=tubDayList(req.days,lang),at=req.hour!=null?{hu:`, ${req.hour} órától`,de:`, ab ${req.hour} Uhr`,en:`, from ${req.hour}:00`,si:`, od ${req.hour}. ure`}[lang]:'';
 const out=req.outside?.length?req.outside.map(x=>x+'.').join(lang==='hu'?' és ':' / '):'';
 const price=offer&&Number.isSafeInteger(offer.total)?offer.total:null;
 return {hu:`Összefoglalom a foglalási igényét: ${cabin} faház, ${spokenDate(f.arrival,lang,true)} – ${spokenDate(f.departure,lang,true)}, ${n} éj, ${guests} fő (${ad} felnőtt${ch?`, ${ch} gyermek`:''})${price?`, a szállás ára ${price} forint`:''}. A faház mellé dézsafürdőt is kért: ${req.allStay&&req.days.length>2?'a teljes tartózkodás minden napjára':days}${at}, ${req.persons} főre, összesen ${req.total} forint, ${ON_SITE.hu}; a pontos időpontot munkatársunk egyezteti.${out?` A(z) ${out} nap nem esik a tartózkodás idejére, arra nem írtam fel dézsát.`:''}`,
  de:`Ich fasse Ihre Buchungsanfrage zusammen: ${cabin}, ${spokenDate(f.arrival,lang,true)} – ${spokenDate(f.departure,lang,true)}, ${n} Nächte, ${guests} Personen (${ad} Erwachsene${ch?`, ${ch} Kinder`:''})${price?`, Unterkunft ${price} Forint`:''}. Badezuber: ${days}${at}, für ${req.persons} Personen, zusammen ${req.total} Forint, ${ON_SITE.de}; die genaue Uhrzeit stimmt unser Team ab.`,
  en:`Let me sum up your booking request: ${cabin} cabin, ${spokenDate(f.arrival,lang,true)} – ${spokenDate(f.departure,lang,true)}, ${n} nights, ${guests} guests (${ad} adults${ch?`, ${ch} children`:''})${price?`, accommodation ${price} forints`:''}. Hot tub: ${days}${at}, for ${req.persons} guests, ${req.total} forints in total, ${ON_SITE.en}; our team will agree the exact time.`,
  si:`Povzemam vašo rezervacijo: ${cabin}, ${spokenDate(f.arrival,lang,true)} – ${spokenDate(f.departure,lang,true)}, ${n} noči, ${guests} oseb (${ad} odraslih${ch?`, ${ch} otrok`:''})${price?`, nastanitev ${price} forintov`:''}. Masažna kad: ${days}${at}, za ${req.persons} oseb, skupaj ${req.total} forintov, ${ON_SITE.si}; točen čas bo uskladila naša ekipa.`}[lang];
}
export const ASK_EMAIL={hu:'A foglaláshoz kérem, mondja meg a nevét, majd lassan és tagoltan az e-mail-címét.',de:'Für die Buchung nennen Sie mir bitte Ihren Namen und dann langsam und deutlich Ihre E-Mail-Adresse.',
 en:'To book, please tell me your name, then your e-mail address slowly and clearly.',si:'Za rezervacijo mi prosim povejte svoje ime in nato počasi in razločno svoj e-poštni naslov.'};
const ACCEPT_TUB_INTAKE={hu:'A dézsát is felírom, a szabad időpontot munkatársunk egyezteti.',de:'Den Badezuber notiere ich, den freien Termin stimmt unser Team ab.',
 en:"I'll note the hot tub; our team will arrange the free slot.",si:'Masažno kad si zabeležim, prost termin bo uskladila naša ekipa.'};
export {ACCEPT};
// The caller's sentences labelled "question" by the language model (empty set without a model or on any failure).
export async function callerQuestions(utterances,classifyFn){
 if(!classifyFn)return new Set();
 let labels=null;try{labels=await classifyFn({messages:utterances.map(String)});}catch{labels=null;}
 return new Set(Array.isArray(labels)?utterances.map(String).filter((u,i)=>labels[i]==='question'):[]);
}
// The stay as the caller said it (same replay as a turn): facts, language and the hot-tub wish.
// questions: the caller's sentences the language model read as pure questions (intent-classify.mjs) – they never change
// the stay, the same in the turn and in the booking request.
export function voiceFacts(utterances,{language='auto',clock=()=>new Date(),questions=null}={}){
 const s=createChatInquirySession({language,clock});
 for(const u of utterances)s.reply(normalizeSpoken(u),{question:!!questions?.has(String(u))});
 const facts=requestFacts(s.snapshot());
 return {facts,language:s.language,hotTub:!!facts&&hotTubWished(utterances)};
}
// „Még egyszer olvasd vissza az e-mail-címet” (owner's call 2026-12-06 13:38): the caller's OWN address is read back,
// never the guest-house address. A question about our address („Mi az e-mail-címetek?”) is not a read-back.
const READ_BACK=/(?:vissza\p{L}*|még\s+egyszer|ismét\p{L}*|megismétel\p{L}*|ellenőriz\p{L}*|címem\p{L}*|amit\s+(?:meg)?(?:adtam|mondtam)|általam|megadott|read\s+(?:it\s+)?back|repeat|again|my\s+(?:e-?mail|address)|wiederhol\p{L}*|nochmal|noch\s+einmal|meine\s+(?:e-?mail|adresse)|ponovi\p{L}*|še\s+enkrat|moj\p{L}*\s+(?:e-?pošt|naslov))/iu;
const MAIL_WORD=/e-?\s?mail|imél|címe?m?\p{L}*|address|adresse|e-?pošt\p{L}*|naslov\p{L}*/iu;
const OUR_ADDRESS=/címetek|címük|elérhetőség|info|your\s+(?:e-?mail|address)|ihre?\s+(?:e-?mail|adresse)|vaš\p{L}*\s+(?:e-?pošt|naslov)/iu;
const MARKER=/^(?:e-?mail\p{L}*|email\p{L}*|imél\p{L}*|cím\p{L}*|address|adresse|naslov\p{L}*|e-?pošt\p{L}*|pedig|az|a|is|ist|is:|je|:)$/iu;
// The address the caller dictated last (the words after „e-mail-cím …” or the written address), or null.
export function dictatedEmail(utterances){
 // Owner's call 2026-12-23: „balkana6666@, kukac, gmail.com az e-mail cím” – the speech service wrote the @ AND the word,
 // with commas between: joined into one address (the marker after the address is fine too).
 for(const u of [...utterances].reverse().map(x=>String(x).replace(/\s*@[\s,]*(?:(?:kukac|at|afna)(?!\p{L})[\s,]*)?/giu,'@').replace(/(?<=[^\s@,]),?\s+(?:kukac|afna),?\s+(?=[^\s@,]+\.[a-z]{2,})/giu,'@'))){
  const w=u.match(/[^\s@<>"(),;:]+@[^\s@<>"(),;:]+/);if(w){const a=normalizeSpokenEmail(w[0].replace(/[.!?]+$/,''));if(a)return a;}
  if(!/(?<!\p{L})(?:kukac|at|afna)(?!\p{L})/iu.test(u))continue;
  const words=u.replace(/[,;!?]/g,' ').split(/\s+/).filter(Boolean);
  let start=-1;words.forEach((x,i)=>{if(/^(?:e-?mail|email|imél|cím|address|adresse|naslov|e-?pošt)/iu.test(x.replace(/[.:]+$/,'')))start=i;});
  if(start<0)continue;
  while(start+1<words.length&&MARKER.test(words[start+1].replace(/[.:]+$/,'')))start++;
  const a=normalizeSpokenEmail(words.slice(start+1).join(' '));if(a)return a;
 }
 return null;
}
const NO_MAIL_YET={hu:'Még nem adott meg e-mail-címet. Kérem, mondja meg lassan és tagoltan.',de:'Sie haben noch keine E-Mail-Adresse genannt. Bitte sagen Sie sie langsam und deutlich.',
 en:'You have not given an e-mail address yet. Please say it slowly and clearly.',si:'E-poštnega naslova še niste navedli. Prosim, povejte ga počasi in razločno.'};
// Owner 2026-12-24: the read-back ends with a question, so the caller confirms or corrects it before anything goes on.
const READ_BACK_TEXT={hu:a=>`Az Ön által megadott e-mail-cím: ${a}. Jól értettem?`,de:a=>`Die von Ihnen angegebene E-Mail-Adresse: ${a}. Habe ich das richtig verstanden?`,en:a=>`The e-mail address you gave: ${a}. Did I get that right?`,si:a=>`E-poštni naslov, ki ste ga navedli: ${a}. Sem prav razumel?`};
// Owner 2026-12-23: a cancellation or change request on the phone – first the booking's name and e-mail (read back,
// confirmed with a „yes”), then it is saved for the staff (netlify/functions/voice-turn.mjs). Stateless like the rest:
// the call's sentences since the request tell where we are. A question in between gets the normal answer.
const CONFIRM=/^\s*(?:igen|igaz|helyes|stimmel|jó|jo|rendben|pontosan|yes|yeah|correct|right|ja|genau|richtig|stimmt|da|tako\s+je|drži|pravilno)(?![\p{L}])/iu;
export function staffRequestTurn(utterances,lang='hu',snap=null){
 const said=utterances.map(String);let at=-1,kind=null;
 for(let i=said.length-1;i>=0&&i>=said.length-8;i--){const k=staffRequestKind(normalizeSpoken(said[i]));if(k){at=i;kind=k;break;}}
 if(at<0)return null;
 // A change said while a NEW stay is being shaped in this call stays the normal correction (dates/guests already given).
 if(kind==='modification'){const s=createChatInquirySession({language:lang});for(const u of said.slice(0,at))s.reply(normalizeSpoken(u));const sn=s.snapshot();if(sn?.dates||Number.isInteger(sn?.guests))return null;}
 const shift=kind==='modification'?requestedShift(said.slice(at).join(' ')):null;
 const after=said.slice(at+1),last=after.at(-1)??'';
 const ask=key=>({reply:phoneContactText(key,lang),source:kind+'_contact'});
 if(!after.length)return ask('ask');
 const name=after.map(bookingNameFromText).filter(Boolean).at(-1)||null;
 const earlier=after.slice(0,-1),mailNow=dictatedEmail([last]),mail=dictatedEmail(after);
 if(!name&&!mail&&after.length>=2)return null; // the caller talks about something else: the normal answer
 // Only the dictated address counts for the accent check (not the name said before it).
 const mailWords=u=>String(u).replace(/^.*(?:e-?\s?mail\p{L}*(?:-?cím\p{L}*)?|imél\p{L}*|(?<!\p{L})cím\p{L}*|address|adresse|naslov\p{L}*|e-?pošt\p{L}*)\s*[:,]?\s*/iu,'');
 if(mail&&spokenEmailNeedsSpelling(mailWords(after.findLast(u=>dictatedEmail([u]))||'')))return ask('spell');
 if(!mail)return ask(name?'askMail':'ask');
 if(!name)return ask('askName');
 // „Igen” right after the read-back (the address was given earlier, not in this sentence): save.
 if(CONFIRM.test(last)&&!mailNow&&dictatedEmail(earlier)===mail)return {reply:cancelText('phoneNoSave',lang,kind),source:kind+'_request',contact:{name,email:mail},shift};
 return {reply:phoneContactText('readBack',lang)(name,spellEmail(mail,lang)),source:kind+'_contact'};
}
export async function voiceTurn({utterances,language='auto',clock=()=>new Date(),offerFn=null,assistFn=null,classifyFn=null,intake=false,booked=false,staffTransfer=false}){
 if(!Array.isArray(utterances)||!utterances.length)return {reply:null,reason:'NO_UTTERANCE'};
 // Owner's call 2026-12-15: the platform passed the caller's first (long) sentence twice; the second copy looked like a
 // „book it” after an offer that was never said. A long sentence repeated right after itself is one sentence (short
 // answers such as „Igen.” may really be said twice and are kept).
 utterances=utterances.filter((u,i)=>!(i&&String(u).trim().length>40&&String(u).trim()===String(utterances[i-1]).trim()));
 // Owner 2026-12-02: the language model first reads what each sentence is (question / booking details / …).
 const questions=await callerQuestions(utterances,classifyFn);
 const s=createChatInquirySession({language,clock});let r=null,before=null;
 // Owner 2026-11-27: a hot tub wish („dézsát is március 5-re és 6-ra, öt főre”) is a TUB request, never a new stay –
 // those sentences are kept out of the stay replay, so the thread (dates, guests, cabin) is not lost.
 const lastTub=isTubTurn(utterances,utterances.length-1),replay=utterances.filter((u,i)=>!isTubTurn(utterances,i));
 const seq=[...(replay.length?replay:utterances)];
 // „Minden házhoz tartozik klíma?” → „Minden faházhoz?”: the short follow-up keeps the asked feature (call 12-06 13:34).
 if(seq.length>1){const f=allCabinsFollowUp(seq.at(-2),seq.at(-1));if(f){questions.add(f);seq[seq.length-1]=f;}}
 // Spoken numbers → digits (voice only); the session's own language detection decides the reply language.
 seq.forEach((u,i)=>{if(i===seq.length-1)before=JSON.stringify(requestFacts(s.snapshot()));r=s.reply(normalizeSpoken(u),{question:questions.has(String(u))});});
 if(lastTub){
  const sn=s.snapshot(),f=requestFacts(sn),lang0=s.language;
  const guests=Number.isInteger(sn.adults)?sn.adults+(Number.isInteger(sn.children)?sn.children:0):null;
  // One tub wish per call (owner 2026-12-06): wherever and however often it was said, the latest days count.
  const stayG={arrival:f?.arrival,departure:f?.departure,guests};
  const st=f?callTubState(utterances,stayG,normalizeSpoken):null,before=f?callTubState(utterances.slice(0,-1),stayG,normalizeSpoken):null;
  const req=st&&st.wished?{days:st.days,persons:st.persons,hour:st.hour,per24h:st.per24h,total:st.total,allStay:st.allStay,outside:st.lastOutside,arrival:f.arrival,departure:f.departure}:null;
  const lastSaid=normalizeSpoken(utterances.at(-1)),prevDays=before?.days||[];
  // „Dézsafürdőt is foglaltam, azt rögzítette?” – a question about the tub already noted: confirmed, nothing asked again.
  const tubCheck=req&&prevDays.length&&!namedDays(lastSaid).length&&TUB_CHECK.test(lastSaid);
  // Owner 2026-12-06: the caller already said „szeretném lefoglalni” and did not change the stay → only what is missing for
  // the tub is asked („the cabin booking is taken, which days for the tub?”); when the tub is clear, the whole booking is
  // read back once (cabin, dates, guests, price, tub days) and then the name and e-mail are asked.
  // „Igen, és dézsát is szeretnénk.” is a booking wish too (owner's call 2026-12-06 11:40).
  const inBooking=req&&intake&&!booked&&utterances.some((u,i)=>{const n=normalizeSpoken(u);return i<utterances.length-1&&!isTubTurn(utterances,i)&&(ACCEPT.test(n)||YES_ONLY.test(n))||isTubRequest(n)&&YES_START.test(n);});
  const contact=contactGiven(utterances);
  if(tubCheck){
   const days=req.days.length?tubDayList(req.days,lang0):'';
   const t={hu:`Igen, a dézsát felírtam: ${days}, ${req.persons} főre, összesen ${req.total} forint, ${ON_SITE.hu}.`,de:`Ja, den Badezuber habe ich notiert: ${days}, für ${req.persons} Personen, zusammen ${req.total} Forint.`,
    en:`Yes, I have noted the hot tub: ${days}, for ${req.persons} guests, ${req.total} forints in total.`,si:`Da, masažno kad sem zabeležil: ${days}, za ${req.persons} oseb, skupaj ${req.total} forintov.`}[lang0]+' '+(inBooking?contactNext(contact,lang0):'');
   return {reply:speakable(t.trim(),700,lang0),language:lang0,source:'tub',tub:{days:req.days,persons:req.persons,hour:req.hour,total:req.total},
    facts:{arrival:f.arrival,departure:f.departure,adults:Number.isInteger(sn.adults)?sn.adults:null,children:Number.isInteger(sn.children)?sn.children:null,cabin:sn.cabin||null},offer:null};
  }
  let text=req?tubReply(req,lang0):null;
  if(inBooking){
   const stay={arrival:f.arrival,departure:f.departure};
   // A repeated day question (the previous answer did not fit) drops the „booking taken” and price sentences.
   if(!req.days.length){text=tubDaysMissing(req,lang0,stay);if(isTubTurn(utterances,utterances.length-2))text=text.replace(/^(?:[^.]*\.\s*){2}/,'');}
   else{let offer=null;if(offerFn){try{const o=await offerFn({facts:f,language:lang0});if(o?.status==='AVAILABLE')offer=o;}catch{}}
    text=bookingSummary({sn,f,req,offer,lang:lang0})+' '+contactNext(contact,lang0);}
  }
  if(req)return {reply:speakable(text,700,lang0),language:lang0,source:'tub',tub:{days:req.days,persons:req.persons,hour:req.hour,total:req.total},
   facts:{arrival:f.arrival,departure:f.departure,adults:Number.isInteger(sn.adults)?sn.adults:null,children:Number.isInteger(sn.children)?sn.children:null,cabin:sn.cabin||null},offer:null};
 }
 const lang=s.language,snap=s.snapshot(),facts=requestFacts(snap),last=normalizeSpoken(utterances.at(-1));
 const changed=JSON.stringify(facts)!==before;
 // Owner 2026-12-07: a staff request (keypad 0 or in words) – transfer 08–20, a call-back offer outside (STAFF_TRANSFER).
 if(staffTransfer&&isStaffRequest(utterances.at(-1))){const a=staffAnswer(lang,clock());return {...a,language:lang,source:a.transfer?'staff_transfer':'staff_after_hours',facts,offer:null};}
 // Owner 2026-12-21: a cancellation request – the staff handle it; the endpoint saves it for the daily view when it can
 // (netlify/functions/voice-turn.mjs replaces this sentence with the „noted, we call you back” one after saving).
 {const st=staffRequestTurn(utterances,lang,snap);if(st)return {...st,language:lang,facts,offer:null};}
 // Owner 2026-12-24: „Betűzd ki még egyszer!” / „Mondd még egyszer!” right after an address was dictated (no e-mail word
 // needed) → the address again, whole and spelled; nothing goes on.
 {const said=String(utterances.at(-1));if(!OUR_ADDRESS.test(said)&&asksToSpellAgain(said)&&!MAIL_WORD.test(said)){const recent=dictatedEmail(utterances.slice(-4,-1));if(recent)return {reply:(READ_BACK_TEXT[lang]||READ_BACK_TEXT.hu)(spellEmail(recent,lang)),language:lang,source:'email_read_back',facts,offer:null};}}
 {const said=String(utterances.at(-1)),ask=MAIL_WORD.test(said)&&READ_BACK.test(said)&&!OUR_ADDRESS.test(said),addr=ask?dictatedEmail(utterances.slice(0,-1)):null;
  if(addr)return {reply:(READ_BACK_TEXT[lang]||READ_BACK_TEXT.hu)(spellEmail(addr,lang)),language:lang,source:'email_read_back',facts,offer:null};
  if(ask)return {reply:NO_MAIL_YET[lang]||NO_MAIL_YET.hu,language:lang,source:'email_read_back',facts,offer:null};}
 if(facts&&hotTubWished(utterances))facts.hotTub=true;
 let text=r.text,source='engine',offer=null;
 const stayAsk=stayQuestion(utterances,last);
 const nameOnly=facts&&!changed&&!booked&&NAME_ONLY.test(String(utterances.at(-1)))&&!/\d|@|kukac/iu.test(String(utterances.at(-1)))&&utterances.slice(0,-1).some(u=>{const n=normalizeSpoken(u);return ACCEPT.test(n)||YES_ONLY.test(n);});
 if(nameOnly)return {reply:speakable(ASK_EMAIL_ONLY[s.language]||ASK_EMAIL_ONLY.hu,450,s.language),language:s.language,source:'ask_email',facts:{arrival:snap.dates?.arrival??null,departure:snap.dates?.departure??null,adults:Number.isInteger(snap.adults)?snap.adults:null,children:Number.isInteger(snap.children)?snap.children:null,cabin:snap.cabin||null},offer:null};
 // A booking wish the shared engine read as „booking” while the stay is complete: never ask the whole stay again.
 const bookWish=facts&&!changed&&!stayAsk&&r.response?.intent==='booking'&&!/\?|hogyan|hogy\s+lehet|how|wie|kako/iu.test(last);
 if(!booked&&DECLINE.test(normalizeSpoken(last))&&!stayAsk&&!changed)return {reply:speakable(DECLINE_REPLY[lang]||DECLINE_REPLY.hu,450,lang),language:lang,source:'decline',facts,offer:null};
 if(facts&&!changed&&(ACCEPT.test(last)||bookWish||!booked&&YES_ONLY.test(last))&&!stayAsk){
  // Wants to book: now the deposit and the deadline (owner 2026-11-25), then the honest „this line cannot book yet”.
  let terms='';
  if(offerFn){try{const o=await offerFn({facts,language:lang});
   if(o?.status==='AVAILABLE'&&Number.isSafeInteger(o.deposit)){offer=o;
    const hours=depositPolicyForBooking({guestCount:2,bookingAt:clock().toISOString(),arrivalDate:o.arrival})?.paymentWindowHours??168;
    terms=(TERMS[lang]||TERMS.hu)(o.depositPct,o.deposit,hours)+' ';}}catch{}}
  const tub=hotTubWished([utterances.at(-1)]);
  // The tub days already noted in this call are named with the booking (owner's call 2026-12-06 11:40).
  const g=(facts.adults||0)+(facts.children||0)||null;
  const tubSt=callTubState(utterances,{arrival:facts.arrival,departure:facts.departure,guests:g},normalizeSpoken),tubDaysSaid=tubSt.wished?tubSt.days:[];
  const nightsAll=stayNightsOf(facts.arrival,facts.departure),whole=tubDaysSaid.length>2&&tubDaysSaid.length===nightsAll;
  const dl=whole?{hu:'a teljes tartózkodás minden napjára',de:'für jeden Tag des Aufenthalts',en:'for every day of the stay',si:'za vse dni bivanja'}[lang]:tubDayList(tubDaysSaid,lang);
  const tubSum=tubSt.per24h*tubDaysSaid.length;
  // Owner 2026-12-06: the guest must never think the deposit includes the hot tub – it is for the cabin only, the tub is
  // paid on site.
  const tubLine=tubDaysSaid.length?{hu:`A dézsát is felírtam (${dl}). A foglaló csak a faházra vonatkozik: a dézsa díját, összesen ${tubSum} forintot, a helyszínen külön kell fizetni.`,
   de:`Den Badezuber habe ich auch notiert (${dl}). Die Anzahlung gilt nur für die Hütte: den Badezuber, zusammen ${tubSum} Forint, zahlen Sie separat vor Ort.`,
   en:`I have also noted the hot tub (${dl}). The deposit is for the cabin only: the hot tub, ${tubSum} forints in total, is paid separately on site.`,
   si:`Zabeležil sem tudi masažno kad (${dl}). Ara velja samo za hiško: masažno kad, skupaj ${tubSum} forintov, plačate posebej na kraju samem.`}[lang]+' ':'';
  // Name and e-mail already said (owner's call 2026-12-06 11:40): never asked again.
  const cg=contactGiven(utterances);
  // Owner's call 2026-12-06 12:06: „Igen, szeretném lefoglalni, és dézsa is érdekelne.” – the tub days are asked first
  // (the name and e-mail come with the summary once the tub is clear).
  const tubOpen=intake&&offer&&tubSt.wished&&!tubLine&&!booked;
  if(tubOpen)text=terms+tubDaysMissing({persons:g,per24h:tubPricePer24h(g),outside:[]},lang,{arrival:facts.arrival,departure:facts.departure},{deposit:true});
  else if(intake&&offer&&cg.email)text=tubLine+contactNext(cg,lang);
  else if(intake&&offer)text=terms+(tubLine||(tub?(ACCEPT_TUB_INTAKE[lang]||ACCEPT_TUB_INTAKE.hu)+' ':''))+(ASK_EMAIL[lang]||ASK_EMAIL.hu);
  else text=terms+(ACCEPT_REPLY[lang]||ACCEPT_REPLY.hu)+(tub?' '+(ACCEPT_TUB[lang]||ACCEPT_TUB.hu):'');
  source=intake&&offer?'accept_email':'accept';
 }
 else if(facts&&offerFn&&(r.decision&&(changed||stayAsk)||TERMS_ASK.test(last))){
  try{offer=await offerFn({facts,language:lang});}catch{offer=null;}
  if(offer&&['AVAILABLE','UNAVAILABLE'].includes(offer.status)){text=voiceOffer(offer,{lang,withTerms:DEPOSIT_ASK.test(last),withCancel:CANCEL_ASK.test(last),onlyTerms:!changed&&TERMS_ASK.test(last),onlyPrice:!changed&&stayAsk&&PRICE_ONLY.test(last)&&!AVAIL_WORDS.test(last)&&!TERMS_ASK.test(last),now:clock()});source='offer';
   // Owner 2026-12-06: a tub said with the stay is named next to the cabin, with its days – or, without clear days, it is
   // said that the days are asked at the booking (never assumed for every day).
   if(offer.status==='AVAILABLE'){const g=(facts.adults||0)+(facts.children||0)||null,ts=callTubState(utterances,{arrival:facts.arrival,departure:facts.departure,guests:g},normalizeSpoken);
    if(ts.wished){const line=ts.days.length?{hu:`A faház mellé dézsát is kért (${ts.allStay&&ts.days.length>2?'a teljes tartózkodás minden napjára':tubDayList(ts.days,lang)}), ${ts.persons} főre: a dézsa díja összesen ${ts.total} forint, ${ON_SITE.hu}.`,
      de:`Zur Hütte möchten Sie auch den Badezuber (${tubDayList(ts.days,lang)}), für ${ts.persons} Personen: zusammen ${ts.total} Forint, ${ON_SITE.de}.`,en:`With the cabin you also asked for the hot tub (${tubDayList(ts.days,lang)}), for ${ts.persons} guests: ${ts.total} forints in total, ${ON_SITE.en}.`,
      si:`Ob hiški ste želeli tudi masažno kad (${tubDayList(ts.days,lang)}), za ${ts.persons} oseb: skupaj ${ts.total} forintov, ${ON_SITE.si}.`}[lang]
     :{hu:`A faház mellé dézsát is kért: ${ts.persons} főre 24 óránként ${ts.per24h} forint, ${ON_SITE.hu}; a foglalásnál megkérdezem, melyik napokra.`,de:`Zur Hütte möchten Sie auch den Badezuber: für ${ts.persons} Personen ${ts.per24h} Forint pro 24 Stunden, ${ON_SITE.de}; bei der Buchung frage ich, an welchen Tagen.`,en:`With the cabin you also asked for the hot tub: ${ts.per24h} forints per 24 hours for ${ts.persons} guests, ${ON_SITE.en}; I will ask which days at the booking.`,si:`Ob hiški ste želeli tudi masažno kad: za ${ts.persons} oseb ${ts.per24h} forintov na 24 ur, ${ON_SITE.si}; pri rezervaciji vas vprašam, za katere dni.`}[lang];
     text=String(text).replace(/(?<!\p{L})Ár:/u,'A faház ára:').replace(/(?<!\p{L})Preis:/u,'Preis der Hütte:').replace(/(?<!\p{L})Price:/u,'Cabin price:').replace(/(?<!\p{L})Cena:/u,'Cena hiške:');
     const ask=ASK_BOOK[lang]||ASK_BOOK.hu;text=String(text).endsWith(ask)?String(text).slice(0,-ask.length).trimEnd()+' '+line+' '+ask:String(text)+' '+line;}}
  }
 }
 const sideQuestion=facts&&r.decision&&!changed&&!stayAsk&&source==='engine';
 // Owner's calls 2026-12-08: a fishing ticket question got „felnőtt/gyermek áruk rendre öt ezer/két ezer ötszáz…” and the
 // record lake was cut off by the phone length limit. A plain ticket question is answered from the approved ticket table,
 // lake by lake, each ticket with the adult and the child price by name; this answer may be longer than other replies.
 let maxLen=450;
 if(!booked&&source!=='tub'&&(sideQuestion||!r.decision&&!r.noAssist||!r.decision&&YES_ONLY.test(last))){
  // Owner's call 2026-12-10: what was already said about tickets in this call is not said again (see fishing-rules).
  const told=[];let offeredPasses=false;
  for(const u of utterances.slice(0,-1)){const q=fishingQuestion(normalizeSpoken(u),lang,{told:[...told]});if(q?.spokenTickets){told.push(...q.saidTickets);offeredPasses=/bérlet is van|Halbjahreskarten|half-year passes|polletna karta/.test(q.spokenTickets);}else if(String(u).trim())offeredPasses=false;}
  // „Igen, kérem.” right after the passes were offered → the pass prices.
  const tq=YES_ONLY.test(last)?(offeredPasses?fishingQuestion('horgász bérlet ára',lang)?.spokenTickets:null):fishingQuestion(last,lang,{told})?.spokenTickets;
  if(tq){text=tq;source='fishing_tickets';maxLen=900;}
 }
 // Owner's call 2026-12-10: „Köszönöm.” at the end was joined with the earlier question and got the VIP cabin text again.
 // A plain thank-you outside a stay is a short, polite close on the phone – no model call, nothing repeated.
 if(source==='engine'&&!r.decision&&!r.noAssist&&shortTurnKind(last)==='thanks'){text=PHONE_THANKS[lang]||PHONE_THANKS.hu;source='thanks';}
 // Owner's call 2026-12-23: „Köszönöm, viszhall, szia!” got „ha bármi kérdése van…” – a goodbye is answered with a goodbye.
 if(['engine','thanks'].includes(source)&&GOODBYE.test(last)&&!/\?/.test(last)&&String(last).split(/\s+/).length<=8){text=PHONE_BYE[lang]||PHONE_BYE.hu;source='goodbye';}
 // Owner's call 2026-12-23: „Öt főnek mennyibe kerül egy éjszaka?” after the Deluxe questions – the nightly list price for
 // that many adults in the cabin asked about (or named just before); no dates yet, so no offer and no availability.
 if(source==='engine'&&!snap?.dates&&NIGHT_PRICE_Q.test(last)){const p=nightlyPriceForPersons({question:last,context:utterances.slice(-4,-1).map(u=>normalizeSpoken(u)),language:lang});if(p){text=p;source='cabin_price';}}
 // Owner's call 2026-12-14: a late-arrival question („hajnali háromkor érkeznénk”) and two questions in one sentence get
 // the fact-bound model too (same rule as the chat page), not only the plain check-in hours.
 if((sideQuestion||assistWanted(last,r))&&source==='engine'&&assistFn){
  // The caller's last words (speech is split into fragments), so „… a normál tóra. Minden négy napra.” is one question.
  // Only a short fragment („Minden négy napra.”) is joined with the caller's previous words; a full question stands alone
  // (owner's ElevenLabs call: the hot tub question got the fishing ticket answer from the previous sentence).
  const lastWords=String(utterances.at(-1)).trim().split(/\s+/).length;
  // Owner's call 2026-11-26: „És a horgász napi jegy?” (5 words) was joined with the check-in question and got both
  // answers – only a real fragment (≤3 words: „Minden négy napra.”, „Mennyibe kerül?”) takes the previous words.
  const context=lastWords<=3?utterances.slice(-3).map(u=>normalizeSpoken(u)).join(' ').slice(-600):normalizeSpoken(String(utterances.at(-1)));
  try{const a=await assistFn({message:context,language:lang});if(typeof a==='string'&&a.trim()){text=a;source='assist';}}catch{}
 }
 // Owner 2026-11-27: on the phone the price answer is the cabin line(s) + the question for the dates; the season,
 // one-night and tourist-tax details come with the offer for the dates.
 if(source==='engine'&&/alapára|alapáraink|Grundpreis|base price|osnovn/iu.test(String(text).slice(0,60))&&cabinPriceQuestion(last))text=cabinPriceInfo(last,lang,{short:true});
 // A cabin price question answered by the shared engine (cabin-question.mjs): the short phone form of the prices.
 if(source==='engine'&&r.cabinInfo==='price'){const q=cabinQuestionAnswer(last,lang,{short:true});if(q)text=q.text;}
 // Owner's German test call 2026-12-02: „Ich möchte reservieren” got the chat sentence („hier im Chat buchen”) read out.
 // On the phone the booking answer names the phone, with the same facts asked for.
 if(source==='engine'&&r.response?.intent==='booking')text=PHONE_BOOKING[lang]||PHONE_BOOKING.hu;
 // On the phone the caller's number is the call itself: no "please give us a phone number" (as in the chat form).
 if(source==='engine')text=withoutPhoneQuestion(text,lang);
 // After the booking is saved (the agent passes booked:true) the offer is never followed by „would you like to book?”.
 if(booked)text=String(text).replace(new RegExp('\\s*(?:'+Object.values(ASK_BOOK).map(x=>x.replace(/[?]/g,'\\?')).join('|')+')\\s*$'),'');
 // Owner 2026-12-10: the campsite answer offers the fees („Ha kéri, elmondom a díjakat.”) – „Igen.” right after it gets them.
 const prevSaid=utterances.length>1?normalizeSpoken(utterances.at(-2)):'';
 if(!booked&&YES_ONLY.test(last)&&prevSaid&&guestFactAnswers(prevSaid,lang).includes(guestFact('camping',lang))){text=guestFact('campingPrices',lang);source='camping_prices';}
 return {reply:speakable(text,maxLen,lang),language:lang,source,
  facts:{arrival:snap.dates?.arrival??null,departure:snap.dates?.departure??null,adults:Number.isInteger(snap.adults)?snap.adults:null,
   children:Number.isInteger(snap.children)?snap.children:null,cabin:snap.cabin||null},
  offer:offer?{status:offer.status,total:Number.isSafeInteger(offer.total)?offer.total:null}:null};
}
