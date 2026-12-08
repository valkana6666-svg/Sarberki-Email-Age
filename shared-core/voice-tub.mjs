// Owner 2026-11-27 (PERM-20261127-VOICE-TUB-NOTE): a hot tub wish on the phone – before or after the booking is saved –
// is understood as a TUB request (days within the stay, guests, optional start hour), answered with its price and
// written into the Previo option's first note field (`note`) in the form the live Previo uses (survey run
// 46004433641: „DÉZSAFÜRDŐ <date> <hour> óra <n>x24 óra”). No start hour given → 1x24 óra; the staff set the hour later.
import {BUSINESS} from '../business-config.mjs';

const R=BUSINESS.hotTubRentalRules;
export const TUB_WORD=/dézs|dezs|hot[ -]?tub|badezuber|badefass|whirlpool|jacuzzi|masažn\p{L}*\s*kad|(?<!\p{L})kad(?:i|jo|e)?(?!\p{L})/iu;
const REFUSED=/mégse|megse|nem\s+(?:kér|kell|szeretn)|no\s+hot\s*tub|without|kein|ohne|brez|ne\s+potrebuj/iu;
// A stay statement („Családi faház dézsával július 10–13”) carries a range; a tub-day request does not.
const RANGE=/(?:\d\s*-?\s*(?:t[óő]l|jétől|ától|étől)[^.?!]{0,40}\d\s*-?\s*(?:ig|éig|áig|jéig)(?!\p{L})|\bbis\b|\bfrom\b[^.?!]{0,30}\b(?:to|until)\b|(?<!\p{L})od\s+\d[^.?!]{0,30}\bdo\s+\d|\d\.?\s*[–]\s*\d|\d{1,2}\s*-\s*\d{1,2}(?!\s*(?:fő|órá|óra|tól|től)))/iu;
// Owner 2026-11-27: „minden napra”, „az összes napra”, „az egészre”, „az egész ott tartózkodásunk teljes idejére”,
// „végig” – the whole stay; „csak harmadikára / negyedikére”, „az első (két) napra”, „az utolsó napra” – those nights.
const ALL_DAYS=/minden\s+(?:nap|este|éj)|mindegyik\s+nap|(?:az\s+)?összes\s+nap|(?:az\s+)?egész(?:re|\s+(?:időre|idő|ott|tartózkodás|hét|szállás))|teljes\s+(?:idő|tartózkodás|ott)|végig|egész\s+ott\s+tartózkodásunk|every\s+(?:day|night)|each\s+day|all\s+(?:the\s+)?(?:days|nights)|whole\s+(?:stay|time)|entire\s+stay|jeden\s+(?:Tag|Abend)|alle\s+Tage|ganzen?\s+(?:Aufenthalt|Zeit)|die\s+ganze\s+Zeit|vsak\s+dan|vse\s+dni|ves\s+čas|celotno\s+bivanje|cel\s+čas/iu;
// Day words (ordinals) → day of month: HU 1–31, DE/EN/SI 1–10 (digits work in every language).
const HU_UNIT={elsej:1,egyedik:1,második:2,kettedik:2,harmadik:3,negyedik:4,ötödik:5,hatodik:6,hetedik:7,nyolcadik:8,kilencedik:9};
const ORD={first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,seventh:7,eighth:8,ninth:9,tenth:10,ersten:1,zweiten:2,dritten:3,vierten:4,fünften:5,sechsten:6,siebten:7,achten:8,neunten:9,zehnten:10,
 prvega:1,drugega:2,tretjega:3,četrtega:4,petega:5,šestega:6,sedmega:7,osmega:8,devetega:9,desetega:10};
function ordinalDays(t){
 const out=[];
 for(const m of t.toLowerCase().matchAll(/(?<!\p{L})(tizen|huszon|harminc)?(elsej|egyedik|második|kettedik|harmadik|negyedik|ötödik|hatodik|hetedik|nyolcadik|kilencedik)\p{L}*|(?<!\p{L})(tizedik|huszadik|harmincadik)\p{L}*/gu)){
  if(m[3]){out.push({tizedik:10,huszadik:20,harmincadik:30}[m[3]]);continue;}
  const tens={tizen:10,huszon:20,harminc:30}[m[1]]||0,u=HU_UNIT[m[2]];
  if(m[2]==='elsej'&&tens)continue;out.push(tens+u);
 }
 // Owner's retest 2026-12-06: the speech recognizer wrote „tizennegyedikére” as „Tizennégyikére” – a number word + „ik” + suffix.
 for(const m of t.toLowerCase().matchAll(/(?<!\p{L})(tizen|huszon)?(egy|kett|két|három|négy|öt|hat|hét|nyolc|kilenc)ik(?:é|á|e|a)?r[ea](?!\p{L})/gu)){
  const u={egy:1,kett:2,két:2,három:3,négy:4,öt:5,hat:6,hét:7,nyolc:8,kilenc:9}[m[2]];out.push(({tizen:10,huszon:20}[m[1]]||0)+u);}
 for(const w of t.toLowerCase().split(/[^\p{L}]+/u))if(ORD[w])out.push(ORD[w]);
 // Owner's call 2026-11-27 18:19: „Tizenegy és tizenkettedikére” – a plain number word before „és/meg/,” shares the
 // ordinal/suffix of the next day, so it is a day too (only when such a day follows).
 const CARD={egy:1,két:2,kettő:2,három:3,négy:4,öt:5,hat:6,hét:7,nyolc:8,kilenc:9};
 for(const m of t.toLowerCase().matchAll(/(?<!\p{L})(?:(tizen|huszon|harminc)(egy|két|kettő|három|négy|öt|hat|hét|nyolc|kilenc)?|(tíz|húsz|harminc)|(egy|kettő|három|négy|öt|hat|hét|nyolc|kilenc))(?=\s*(?:,|és|meg|vagy)\s+(?:\p{L}*(?:dik|edik|adik|odik|ödik|elsej)\p{L}*|\d{1,2}\s*-?\s*(?:\.|re|ra|én|án|ére|ára|ján|jén|ig)))/gu)){
  const d=m[3]?{tíz:10,húsz:20,harminc:30}[m[3]]:m[4]?CARD[m[4]]:({tizen:10,huszon:20,harminc:30}[m[1]]+(m[2]?CARD[m[2]]:0));
  if(m[1]&&!m[2])continue;out.push(d);
 }
 return out.filter(d=>d>=1&&d<=31);
}
function edgeDays(t,stayNights){
 const n=w=>Number.isInteger(+w)?+w:NUMS[String(w||'').toLowerCase()]||1;
 let m=t.match(/(?:az\s+)?első\s+(?:(\p{L}+|\d)\s+)?(?:nap|éj)|first\s+(?:(\p{L}+|\d)\s+)?(?:day|night)|ersten?\s+(?:(\p{L}+|\d)\s+)?(?:Tag|Nacht)|prv(?:i|a|e)\s+(?:(\p{L}+|\d)\s+)?(?:dan|noč)/iu);
 if(m)return stayNights.slice(0,n(m[1]||m[2]||m[3]||m[4]));
 m=t.match(/(?:az\s+)?utolsó\s+(?:(\p{L}+|\d)\s+)?(?:nap|éj)|last\s+(?:(\p{L}+|\d)\s+)?(?:day|night)|letzten?\s+(?:(\p{L}+|\d)\s+)?(?:Tag|Nacht)|zadnj(?:i|a|e)\s+(?:(\p{L}+|\d)\s+)?(?:dan|noč)/iu);
 if(m)return stayNights.slice(-n(m[1]||m[2]||m[3]||m[4]));
 return null;
}
// The days of a tub request within the stay (empty: not said).
export function tubDays(text,stay){
 const t=String(text||''),stayNights=nights(stay.arrival,stay.departure);
 if(ALL_DAYS.test(t))return stayNights;
 const edge=edgeDays(t,stayNights);if(edge)return edge;
 const days=[];
 // „14-től 15-ig” – the tub from the 14th for 24 hours: the days from the first up to the day before the last (at least one).
 // Owner 2026-12-06: the same rule for every date and for days said in words („hetedikétől kilencedikéig” = 7th and 8th).
 const wr=!STAY_GUESTS.test(t)&&t.match(/(?<!\p{L})(\p{L}+t[óő]l)\s+(?:\p{L}+\s+)?(\p{L}+ig)(?!\p{L})/iu);
 if(wr){const a=ordinalDays(wr[1])[0],b=ordinalDays(wr[2])[0];
  if(a&&b){for(const x of stayNights){const d=+x.slice(8);if(a<=b?d>=a&&d<Math.max(b,a+1):d>=a||d<b)days.push(x);}if(days.length)return days.sort();}}
 const rg=tubRange(t)&&t.match(/(\d{1,2})\.?\s*-?\s*(?:t[óő]l|jétől|ától|étől|ától)[^.?!\d]{0,40}?(\d{1,2})\.?\s*-?\s*(?:ig|éig|áig|jéig)(?!\p{L})/iu);
 if(rg){const a=+rg[1],b=+rg[2];for(const x of stayNights){const d=+x.slice(8);if(a<=b?d>=a&&d<Math.max(b,a+1):d>=a||d<b)days.push(x);}if(days.length)return days.sort();}
 for(const d of namedDays(t)){const hit=stayNights.find(x=>+x.slice(8)===d);if(hit&&!days.includes(hit))days.push(hit);}
 return days.sort();
}
// Owner's call 2026-12-06: „Tizenegyedikére és ötödikére” (a stay of April 14–18) – the day numbers said, also those
// outside the stay, so the answer can say they do not fit instead of repeating the same question.
export function outsideDays(text,stay){
 const t=String(text||''),stayNights=nights(stay.arrival,stay.departure);
 if(ALL_DAYS.test(t)||edgeDays(t,stayNights))return [];
 return namedDays(t).filter(d=>!stayNights.some(x=>+x.slice(8)===d)).sort((a,b)=>a-b);
}
export function namedDays(text){
 const t=String(text||'');
 const nums=[...t.replace(/(?:este|délután|abends|evening|zvečer)\s+\d{1,2}\s*-?\s*(?:t[óő]l|kor)?/giu,' ').matchAll(/(?<!\d)(\d{1,2})(?:\s*-?\s*(?:re|ra|én|án|ján|jén|ére|ára|ei|i)|\.|st|nd|rd|th)?(?!\d|\s*(?:fő|fos|fős|Person|guest|oseb|órá|óra|h\b|Uhr|o'clock|ur\b|pm\b|am\b|p\.m|nap|éj|day|night|Tag|dan|noč|felnőtt|gyer|adult|Erwachs|Kind|child|kid|odrasl|otro|éves|év\b|years?|Jahre|let))/giu)].map(m=>+m[1]).filter(d=>d>=1&&d<=31);
 return [...new Set([...nums,...ordinalDays(t)])];
}
// „Melyik napokra szeretné?” → „Csak negyedikére.”: a day answer right after a tub request without days.
export function isTubDayAnswer(prev,last){
 const p=String(prev||'');
 if(!isTubRequest(p)&&!isTubMention(p))return false;
 return dayAnswerShape(last);
}
function dayAnswerShape(last){
 const l=String(last||'');
 if(TUB_WORD.test(l)||REFUSED.test(l))return false;
 return ALL_DAYS.test(l)||/(?<!\p{L})(?:első|utolsó|first|last)\s/iu.test(l)||ordinalDays(l).length>0||/(?<!\d)\d{1,2}\s*-?\s*(?:re|ra|én|án|ére|ára|ján|jén|jére|jára)(?!\p{L})|\b\d{1,2}(?:st|nd|rd|th)\b/iu.test(l);
}
const NUMS={egy:1,két:2,kettő:2,három:3,négy:4,öt:5,hat:6,hét:7,nyolc:8,kilenc:9,tíz:10,ketten:2,hárman:3,négyen:4,öten:5,hatan:6,heten:7,nyolcan:8,
 one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,eins:1,zwei:2,drei:3,vier:4,fünf:5,sechs:6,sieben:7,acht:8,ena:1,dva:2,tri:3,štiri:4,pet:5,šest:6,sedem:7,osem:8};

export function tubPricePer24h(persons){
 const p=Number.isInteger(persons)&&persons>0?persons:R.includedPeople;
 return R.baseHufPer24Hours+Math.max(0,p-R.includedPeople)*R.extraPersonHufPer24Hours;
}
const nights=(a,d)=>{const out=[];for(let t=Date.parse(a+'T00:00:00Z');t<Date.parse(d+'T00:00:00Z');t+=86400000)out.push(new Date(t).toISOString().slice(0,10));return out;};

// Is this utterance a tub request (not a refusal, not a whole stay statement)?
const WISH=/szeretn|érdekel|rögzít|felír|felvett|beír|benne\s+van|megvan|interess|interested|zanima|kér(?!d)|kell|foglal|írja|írd|fel|want|like|need|book|reserve|möcht|hätte|bitte|buchen|želi|rad|rezerv/iu;
const PRICE_Q=/mennyibe|mennyi\s+(?:az\s+)?ár|how\s+much|price|cost|kostet|preis|koliko|cena|stane/iu;
// A sentence that books or names the accommodation („le szeretném foglalni a faházat … és dézsát is”) is a stay turn
// (the tub wish rides along with it), not a separate tub request.
const STAY_TURN=/lefoglal|foglaln[áa]|foglalom|faház|(?<!\p{L})ház(?:at|ba|ra)?(?!\p{L})|cabin|house|haus|hišk|hiš[aoe]|apartm|book\s+it|we'?ll\s+take|buchen|nehmen|rezervir/iu;
// Owner's call 2026-12-06 12:06: „A dézsát csak április 14-től 15-éig szeretném.” – a range with the tub and no guests or
// cabin is the tub's days (a stay statement names the cabin or the guests).
const STAY_GUESTS=/felnőtt|gyer(?:e|m)|adult|child|kid|Erwachs|Kind|odrasl|otro|jönn|érkez|arriv|Anreise|prihod/iu;
const tubRange=t=>RANGE.test(t)&&!STAY_GUESTS.test(t);
// „Dézsa jár a házhoz, vagy külön van?” (call 2026-12-06 14:13) is a question about the tub, not a wish: answered, not noted.
const TUB_INFO_Q=/(?<!\p{L})(?:jár(?:-e)?|tartozik(?:-e)?|külön(?:\s+(?:van|kell|fizet|bérel)\p{L}*)?|benne\s+van(?:-e)?\s+(?:az\s+)?ár\p{L}*|included|separate(?:ly)?|extra|inklusive|inbegriffen|extra\s+kost|vključen\p{L}*|posebej)(?!\p{L})/iu;
const STRONG_WISH=/szeretn|kérn?(?:ek|énk|ünk|em)|foglal|felír|írja|írd|rögzít|want|would\s+like|book|möcht|buchen|želi|rezerv/iu;
export function isTubQuestion(text){const t=String(text||'');return TUB_WORD.test(t)&&TUB_INFO_Q.test(t)&&/\?|-e(?!\p{L})/u.test(t)&&!STRONG_WISH.test(t)&&!namedDays(t).length;}
export function isTubRequest(text){const t=String(text||'');return TUB_WORD.test(t)&&!REFUSED.test(t)&&(!RANGE.test(t)||tubRange(t))&&!STAY_TURN.test(t)&&WISH.test(t)&&!PRICE_Q.test(t)&&!isTubQuestion(t);}
// A tub mention that is not a request on its own („Igen, szeretném lefoglalni, és dézsa is érdekelne.”): the next day
// answer belongs to the tub.
export function isTubMention(text){const t=String(text||'');return TUB_WORD.test(t)&&!REFUSED.test(t)&&!PRICE_Q.test(t)&&!isTubRequest(t);}

// The request in one utterance, against a known stay {arrival, departure, guests}.
export function parseTubRequest(text,stay){
 const t=String(text||'');if(!isTubRequest(t)||!stay?.arrival||!stay?.departure)return null;
 const stayNights=nights(stay.arrival,stay.departure);
const days=tubDays(t,stay);
 if(false){
  const nums=[...t.replace(/(?:este|délután|abends|evening|zvečer)\s+\d{1,2}\s*-?\s*(?:t[óő]l|kor)?/giu,' ').matchAll(/(?<!\d)(\d{1,2})(?:\s*-?\s*(?:re|ra|én|án|ján|jén|ére|ára|ei|i)|\.|st|nd|rd|th)?(?!\d|\s*(?:fő|fos|fős|Person|guest|oseb|órá|óra|h\b|Uhr|o'clock|ur\b|pm\b|am\b|p\.m))/giu)].map(m=>+m[1]).filter(d=>d>=1&&d<=31);
  for(const d of nums){const hit=stayNights.find(x=>+x.slice(8)===d);if(hit&&!days.includes(hit))days.push(hit);}
 }
 let persons=null;
 const pm=t.match(/(\d{1,2})\s*(?:fő|főre|fős|személy|Person\p{L}*|guests?|people|oseb\p{L}*)/iu)||t.match(/(\p{L}+)\s+(?:főre|fő\b|személyre|Personen|guests|people|osebe|oseb)/iu);
 if(pm)persons=Number.isInteger(+pm[1])?+pm[1]:NUMS[pm[1].toLowerCase()]??null;
 if(!persons&&Number.isInteger(stay.guests))persons=stay.guests;
 let hour=null;const th=hourDigits(t),hm=th.match(/(\d{1,2})\s*(?:órától|óra|órakor|Uhr|o'?clock|h\b|uri|ure)/iu)||th.match(/(?:este|délután|abends|nachmittags|evening|afternoon|zvečer|popoldne)\s+(\d{1,2})\s*-?\s*(?:t[óő]l|kor)?/iu)||th.match(/(\d{1,2})\s*(?:pm)\b/iu);
 if(hm){hour=+hm[1];if(/este|délután|abends|nachmittags|evening|afternoon|pm|zvečer|popoldne/iu.test(th)&&hour<12)hour+=12;if(hour>23)hour=null;}
 const per=tubPricePer24h(persons);
 const outside=outsideDays(t,stay);
 return {days,persons,hour,per24h:per,total:days.length?per*days.length:null,allStay:days.length===stayNights.length,outside,arrival:stay.arrival,departure:stay.departure};
}
const huDate=iso=>iso.replaceAll('-','.')+'.';
const ft=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
// The Previo note line(s), the live form: „DÉZSAFÜRDŐ 2027.03.05. 18 ÓRÁTÓL 1x24 óra, 5 fő – 30 000 Ft (telefonos igény)”.
export function tubNoteLines(req,source='telefonos igény'){
 if(!req)return [];
 const who=`${req.persons??'?'} fő – ${ft(req.per24h)} Ft`;
 // owner 2026-12-06: the hot tub fee is paid on site
 const site=' – helyszínen fizetendő';
 if(!req.days.length)return [`DÉZSAFÜRDŐ napok egyeztetendők 1x24 óra/nap, ${who}/24 óra${site} (${source})`];
 return req.days.map(d=>`DÉZSAFÜRDŐ ${huDate(d)} ${req.hour!=null?req.hour+' ÓRÁTÓL ':''}1x24 óra, ${who}${site} (${source})`);
}
const MON={hu:['január','február','március','április','május','június','július','augusztus','szeptember','október','november','december'],de:['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'],
 en:['January','February','March','April','May','June','July','August','September','October','November','December'],si:['januarja','februarja','marca','aprila','maja','junija','julija','avgusta','septembra','oktobra','novembra','decembra']};
export const tubDayList=(days,lang)=>dayList(days,lang);
const dayList=(days,lang)=>days.map(d=>{const m=MON[lang]||MON.hu,mm=+d.slice(5,7)-1,dd=+d.slice(8);return lang==='hu'?`${m[mm]} ${dd}.`:lang==='en'?`${m[mm]} ${dd}`:`${dd}. ${m[mm]}`;}).join(lang==='hu'?' és ':lang==='de'?' und ':lang==='si'?' in ':' and ');
// What the caller hears.
// Days the caller named that are outside the stay (owner's call 2026-12-06): said, with the stay, instead of the same question.
function outsideNote(req,lang,ask=true){
  const m=MON[lang]||MON.hu,a=req.arrival,d=req.departure,am=+a.slice(5,7)-1,dm=+d.slice(5,7)-1,ad=+a.slice(8),dd=+d.slice(8);
  const span={hu:am===dm?`${m[am]} ${ad}–${dd}.`:`${m[am]} ${ad}. – ${m[dm]} ${dd}.`,en:am===dm?`${m[am]} ${ad}–${dd}`:`${m[am]} ${ad} – ${m[dm]} ${dd}`}[lang]??(am===dm?`${ad}.–${dd}. ${m[am]}`:`${ad}. ${m[am]} – ${dd}. ${m[dm]}`);
  const list=req.outside.map(x=>x+'.').join({hu:' és ',de:' und ',si:' in '}[lang]||' and '),many=req.outside.length>1;
  return {hu:`${many?'Ezek a napok':'Ez a nap'} (${list}) nem ${many?'esnek':'esik'} a tartózkodás idejére (${span}). ${ask?'Melyik napokra kéri a dézsát?':''}`.trim(),
   de:`${many?'Diese Tage':'Dieser Tag'} (${list}) ${many?'liegen':'liegt'} nicht im Aufenthalt (${span}). ${ask?'Für welche Tage möchten Sie den Badezuber?':''}`.trim(),
   en:`${many?'These days':'This day'} (${list.replace(/\./g,'')}) ${many?'are':'is'} outside the stay (${span}). ${ask?'Which days would you like the hot tub?':''}`.trim(),
   si:`${many?'Ti dnevi':'Ta dan'} (${list}) ${many?'niso':'ni'} v času bivanja (${span}). ${ask?'Za katere dni želite masažno kad?':''}`.trim()}[lang];
}
export function tubReply(req,lang='hu'){
 if(!req)return null;
 if(!req.days.length&&req.outside?.length&&req.arrival&&req.departure)return outsideNote(req,lang,true);
 if(!req.days.length)return {hu:`Rendben, a dézsafürdőt felírtam, ${req.persons} főre: 24 óránként ${req.per24h} forint, a díjat a helyszínen kell rendezni. Melyik napokra szeretné?`,
  de:`Gerne, den Badezuber habe ich notiert, für ${req.persons} Personen: ${req.per24h} Forint pro 24 Stunden. Für welche Tage möchten Sie ihn?`,
  en:`Fine, I have noted the hot tub for ${req.persons} guests: ${req.per24h} forints per 24 hours. Which days would you like it?`,
  si:`V redu, masažno kad sem zabeležil za ${req.persons} oseb: ${req.per24h} forintov na 24 ur. Za katere dni jo želite?`}[lang];
 const n=req.days.length,whole=n>2&&req.allStay;
 const at=req.hour!=null?{hu:`, ${req.hour} órától`,de:`, ab ${req.hour} Uhr`,en:`, from ${req.hour}:00`,si:`, od ${req.hour}. ure`}[lang]:'';
 const d=(whole?{hu:`a teljes tartózkodás minden napjára (${n} nap)`,de:`für jeden Tag des Aufenthalts (${n} Tage)`,en:`for every day of the stay (${n} days)`,si:`za vse dni bivanja (${n} dni)`}[lang]:dayList(req.days,lang))+at;
 const off=req.outside?.length?' '+outsideNote(req,lang,false)+' '+({hu:'Ha más napra is kéri, mondja meg.',de:'Wenn Sie ihn auch an einem anderen Tag möchten, sagen Sie es bitte.',en:'If you would like it on another day too, please tell me.',si:'Če jo želite še kateri dan, mi povejte.'}[lang]||''):'';
 const r=tubNoted(req,lang,d,whole,n);return r&&r+off;
}
function tubNoted(req,lang,d,whole,n){
 return {hu:`Rendben, felírtam: dézsafürdő ${d}${n>1?'':''}, ${req.persons} főre, ${whole?'összesen ':n>1?`${n} napra, összesen `:''}${req.total} forint, ezt a helyszínen kell rendezni. ${req.hour!=null?'':'Ha konkrét időpontot szeretne, munkatársunk egyezteti Önnel.'}`.trim(),
  de:`Gerne, notiert: Badezuber am ${d}, für ${req.persons} Personen, ${req.total} Forint. ${req.hour!=null?'':'Die genaue Uhrzeit stimmt unser Team mit Ihnen ab.'}`.trim(),
  en:`Fine, noted: hot tub on ${d}, for ${req.persons} guests, ${req.total} forints. ${req.hour!=null?'':'Our team will agree the exact time with you.'}`.trim(),
  si:`V redu, zabeleženo: masažna kad ${d}, za ${req.persons} oseb, ${req.total} forintov. ${req.hour!=null?'':'Točen čas bo z vami uskladila naša ekipa.'}`.trim()}[lang];
}

// The tub requests of a call, each with its day answer joined („Kérünk dézsát is.” + „Csak negyedikére.”), and which
// utterances are tub turns (kept out of the stay replay).
// Owner's call 2026-11-27 15:37: „délután négy órától” (an hour said in words) – the hour words become digits.
const HOUR_WORDS={egy:1,két:2,kettő:2,három:3,négy:4,öt:5,hat:6,hét:7,nyolc:8,kilenc:9,tíz:10,tizenegy:11,tizenkét:12,tizenkettő:12,tizenhárom:13,tizennégy:14,tizenöt:15,tizenhat:16,tizenhét:17,tizennyolc:18,tizenkilenc:19,húsz:20,huszonegy:21,huszonkét:22,huszonkettő:22,
 eins:1,zwei:2,drei:3,vier:4,fünf:5,sechs:6,sieben:7,acht:8,neun:9,zehn:10,elf:11,zwölf:12,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,
 ena:1,dve:2,tri:3,štiri:4,pet:5,šest:6,sedem:7,osem:8,devet:9,deset:10};
const HW=Object.keys(HOUR_WORDS).sort((a,b)=>b.length-a.length).join('|');
export function hourDigits(text){
 return String(text||'').replace(new RegExp(`(?<!\\p{L})(${HW})(?=\\s*(?:órától|órakor|óra(?!\\p{L})|Uhr|o'?clock|pm\\b|am\\b|uri|ure))`,'giu'),(m,w)=>String(HOUR_WORDS[w.toLowerCase()]))
  .replace(new RegExp(`((?:reggel|délelőtt|délután|este|morgens|vormittags|nachmittags|abends|morning|afternoon|evening|zjutraj|dopoldne|popoldne|zvečer)\\s+)(${HW})(?!\\p{L})`,'giu'),(m,a,w)=>a+HOUR_WORDS[w.toLowerCase()]);
}
// Owner's call 2026-11-27 14:54: „Délután 4-től szeretném kérni.” right after the tub request is its start hour.
const TIME_ANSWER=/(?<!\d)\d{1,2}\s*(?:órától|órakor|óra(?!\p{L})|Uhr|o'?clock|pm|am)\b|(?:reggel|délelőtt|délután|este|morgens|vormittags|nachmittags|abends|morning|afternoon|evening|zjutraj|dopoldne|popoldne|zvečer)\s+\d{1,2}(?!\d)/iu;
export function isTubTimeAnswer(last){const l=hourDigits(last);return TIME_ANSWER.test(l)&&!TUB_WORD.test(l)&&!REFUSED.test(l)&&!RANGE.test(l)&&!STAY_TURN.test(l)&&!PRICE_Q.test(l);}
// Owner's retest 2026-12-06: a second day answer („Tizedik évre, és tizenötödik évre.”) after a day answer that did not fit
// the stay is still a tub turn, never a new stay.
export function isTubTurn(utterances,i){return isTubRequest(utterances[i])||(i>0&&(isTubDayAnswer(utterances[i-1],utterances[i])||
 (isTubTimeAnswer(utterances[i])||dayAnswerShape(utterances[i])&&!RANGE.test(String(utterances[i]))&&!STAY_TURN.test(String(utterances[i])))&&isTubTurn(utterances,i-1)||
 // the tub said earlier (in the stay sentence, with the booking yes) and the days asked at the booking: a bare day answer
 dayAnswerShape(utterances[i])&&!RANGE.test(String(utterances[i]))&&!STAY_TURN.test(String(utterances[i]))&&tubSaidBefore(utterances,i)));}
function tubSaidBefore(utterances,i){
 let said=false;for(const p of utterances.slice(0,i)){const t=String(p||'');if(!TUB_WORD.test(t))continue;said=!REFUSED.test(t)&&!PRICE_Q.test(t)||said&&!REFUSED.test(t);}
 return said;
}
export function tubTexts(utterances){
 const out=[];
 utterances.forEach((u,i)=>{if(isTubRequest(u))out.push(u);else if(i>0&&isTubTurn(utterances,i)){
  if(out.length&&isTubTurn(utterances,i-1))out[out.length-1]=out[out.length-1]+' '+u;else out.push('Dézsát kérünk: '+u);}});
 return out;
}

// Owner 2026-12-06: the caller may say the tub anywhere – in the stay sentence („…és dézsát csak 14-ére és 15-ére”), with
// the booking yes, or later – and may correct it. One tub wish per call: the latest days said count („csak 14-ére és
// 15-ére” replaces „minden napra”); a day answer after days that did not fit the stay adds to the days already noted.
// A stay range is never read as the tub's days: without clear days the tub days are asked, never assumed.
export function tubClause(text,stay=null,stayEarlier=false){
 const t=String(text||''),m=t.match(TUB_WORD);if(!m)return '';
 // the clause of the tub word: from the comma or sentence end before it („…, és szeretnék minden napra dézsafürdőt”)
 const head=t.slice(0,m.index),cut=Math.max(head.lastIndexOf(','),head.lastIndexOf('.'),head.lastIndexOf('?'),head.lastIndexOf('!'),head.lastIndexOf(';'));
 // a range in the tub clause is the tub's own days („…, és dézsát is 5-étől 6-áig”) unless it is the stay itself
 // („dézsával április 14-től 18-ig”: no tub days said – asked later, never assumed).
 const c=t.slice(cut+1);if(stayEarlier||RANGE.test(t.slice(0,cut+1)))return c; // the stay range came earlier: this range is the tub's
 if(!stay?.arrival||!stay?.departure)return c.replace(RANGE,' ');
 const rg=c.match(/(\d{1,2})\.?\s*-?\s*(?:t[óő]l|jétől|ától|étől)[^.?!\d]{0,40}?(\d{1,2})\.?\s*-?\s*(?:ig|éig|áig|jéig)(?!\p{L})/iu);
 return rg&&+rg[1]===+stay.arrival.slice(8)&&+rg[2]===+stay.departure.slice(8)?c.replace(RANGE,' '):c;
}
export function callTubState(utterances,stay,normalize=x=>x){
 const st={wished:false,days:[],persons:null,hour:null,lastOutside:[],lastDays:false};
 if(!stay?.arrival||!stay?.departure)return st;
 const nightsAll=nights(stay.arrival,stay.departure);
 const take=text=>{
  const t=normalize(String(text||''));
  if(TUB_WORD.test(t)&&REFUSED.test(t)){Object.assign(st,{wished:false,days:[],lastOutside:[],lastDays:false});return;}
  st.wished=true;
  const days=tubDays(t,stay),outside=outsideDays(t,stay);
  const only=/(?<!\p{L})(?:csak|only|nur|samo|inkább|helyette|instead|stattdessen|raje)(?!\p{L})/iu.test(t);
  if(days.length){st.days=(!only&&st.lastOutside.length)?[...new Set([...st.days,...days])].sort():days;st.lastDays=true;}
  st.lastOutside=outside;
  const r=parseTubRequest(isTubRequest(t)?t:'Dézsát kérünk: '+t,{...stay,guests:stay.guests});
  if(r){if(/(?:fő|főre|személy|Person|guests?|people|oseb)/iu.test(t))st.persons=r.persons;if(r.hour!=null)st.hour=r.hour;}
 };
 utterances.forEach((u,i)=>{
  if(isTubTurn(utterances,i)){take(u);return;}
  const n=normalize(String(u||''));
  if(TUB_WORD.test(n)&&REFUSED.test(n))take(n);else if(TUB_WORD.test(n)&&!PRICE_Q.test(n))take(tubClause(n,stay,utterances.slice(0,i).some(p=>RANGE.test(normalize(String(p||''))))));
 });
 if(st.persons==null)st.persons=Number.isInteger(stay.guests)?stay.guests:null;
 st.per24h=tubPricePer24h(st.persons);
 st.total=st.days.length?st.per24h*st.days.length:null;
 st.allStay=st.days.length===nightsAll.length;
 return st;
}
