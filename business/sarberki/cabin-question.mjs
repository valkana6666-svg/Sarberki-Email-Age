// Owner's phone test 2026-12-02 („a vége katasztrofális volt”): once the caller said „Szeretnék foglalni”, every question
// about the cabins – „Hány fő fér el a Deluxe faházban?”, „Mennyibe kerül a VIP faház egy éjszakára?”, „Milyen egységek
// vannak az osztott faházban?” – was taken as the cabin choice and answered with „A kért háztípus: VIP. Kérjük, mondja
// meg a dátumot…”. A question about a cabin (capacity, base price, the split house's layout) without stay facts gets
// its answer here, in every channel; nothing new is decided: every number comes from the 2027 tariff and the
// accommodation types (business-config.mjs), the same sources as cabinPriceInfo / cabinCapacityInfo.
import {BUSINESS} from '../../business-config.mjs';
import {SARBERKI_TARIFF_2027 as T} from './tariffs.mjs';
import {cabinPriceInfo,cabinCapacityInfo} from './cabin-price-info.mjs';

const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
// Which cabin type the question is about; „luxus faház” is what callers say for the Deluxe one.
function cabinOf(t){
 const hits=[[/delux|luxus/,'deluxe'],[/(^|[^a-z])vip([^a-z]|$)/,'vip'],[/csaladi|family|familien|druzinsk/,'family'],
  [/osztott|split|geteilt|deljen|oszt\s*haz|osztház|apartman|apartment|apartma|wohnung|(^|[^a-z])[abc][ -]?(egyseg|einheit|unit|enot)/,'split'],
  [/kulonallo|2 fos haz|separate|separates|samostojn/,'small']].filter(([re])=>re.test(t)).map(([,k])=>k);
 return [...new Set(hits)];
}
const CABIN_WORD=/faház|faha[zž]|ház(?:ak|ban|ba|nak|ban)?|haz(?:ak|ban|ba)?|apartman|egység|egyseg|haus|häuser|hauser|wohnung|cabin|apartment|unit|hišk|hisk|apartma|enot/i;
const CAPACITY=/hany\s*(fo|fot|szemely|ember|agy)|fer(nek)?\s*el|ferohely|hely van|elszallasol|wie viele (personen|leute|gaste|betten)|platz fur|how many (people|guests|persons|beds)|sleeps|koliko (oseb|ljudi|postelj)/;
const PRICE=/mennyibe ker|mennyi (az |a )?(ar|alapar)|alapar|mennyi egy ejszak|egy ejszakara|was kostet|grundpreis|wie teuer|how much|price|koliko stane|cena/;
const LAYOUT=/milyen egyseg|egysegek|elosztas|elrendez|miert osztott|hogy van az? (osztott|elosztas)|felso szint|(^|[^a-z])[abc][ -]?(egyseg|einheit|unit|enot)|aufteilung|layout|razporeditev/;
const TUB=/dezs|hot ?tub|badefass|badezuber|whirlpool|jacuzzi|kad(?![a-z])/;

const mx=k=>{const t=BUSINESS.accommodationTypes[k];return t.maxGuests??t.capacity;};
const NAME={hu:{deluxe:'Deluxe faház',vip:'VIP faház',family:'Családi faház',small:'különálló 2 fős ház'},
 de:{deluxe:'Deluxe-Haus',vip:'VIP-Haus',family:'Familienhaus',small:'separate Haus für 2'},
 en:{deluxe:'Deluxe cabin',vip:'VIP cabin',family:'Family cabin',small:'separate cabin for 2'},
 si:{deluxe:'hiška Deluxe',vip:'hiška VIP',family:'družinska hiška',small:'samostojna hiška za 2'}};
const ASK={hu:'Ha megadja az érkezés és távozás napját és a létszámot, megnézem a szabad helyet és a pontos árat.',
 de:'Wenn Sie mir An- und Abreise und die Personenzahl nennen, prüfe ich Verfügbarkeit und den genauen Preis.',
 en:'If you tell me your arrival and departure dates and the number of guests, I will check availability and the exact price.',
 si:'Če mi poveste datum prihoda in odhoda ter število oseb, preverim prosto mesto in točno ceno.'};
// The split house: one building, three separate apartments (A and B for 2, C for 4 with one extra bed for a 5th guest).
function layout(lang,short){
 const A=mx('splitA'),C=mx('splitC'),Cn=BUSINESS.accommodationTypes.splitC.nominalGuests??4;
 const p=x=>String(T.rates[x].nightlyHuf).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
 return ({hu:`Az osztott faház egy épületben három külön apartman: az A és a B egyenként ${A} fős, a C ${Cn} fős, pótággyal ${C} fős. Az A és a B alapára ${p('splitA')} Ft, a C-é ${p('splitC')} Ft éjszakánként.`,
  de:`Das geteilte Haus hat drei separate Apartments in einem Gebäude: A und B für je ${A} Personen, C für ${Cn}, mit Zustellbett für ${C} Personen. A und B kosten ${p('splitA')} Ft, C ${p('splitC')} Ft pro Nacht.`,
  en:`The split house has three separate apartments in one building: A and B for ${A} guests each, C for ${Cn}, or ${C} with an extra bed. A and B are ${p('splitA')} HUF, C is ${p('splitC')} HUF per night.`,
  si:`Deljena hiška ima v eni stavbi tri ločene apartmaje: A in B za ${A} osebi, C za ${Cn} osebe, z dodatnim ležiščem za ${C}. A in B stane ${p('splitA')} Ft, C ${p('splitC')} Ft na noč.`}[lang])+' '+ASK[lang];
}
function capacity(ks,lang){
 const g=x=>T.rates[x].includedGuests;
 if(!ks.length)return cabinCapacityInfo(lang)+' '+ASK[lang];
 if(ks.includes('split'))return [...ks.filter(k=>k!=='split').map(k=>one(k)),layout(lang)].join(' ');
 return ks.map(k=>one(k)).join(' ')+' '+ASK[lang];
 function one(k){return ({hu:`A ${NAME.hu[k]} legfeljebb ${mx(k)} fős; az alapár ${g(k)} főre szól.`,de:`Das ${NAME.de[k]} bietet Platz für höchstens ${mx(k)} Personen; der Grundpreis gilt für ${g(k)} Personen.`,
  en:`The ${NAME.en[k]} sleeps at most ${mx(k)} guests; the base price covers ${g(k)} guests.`,si:`V ${NAME.si[k]} je prostora za največ ${mx(k)} oseb; osnovna cena velja za ${g(k)} osebe.`}[lang]);}
}

// Owner chat test 2026-12-06: with the dates and the party already given, „A Deluxe érdekelne. Mennyibe kerülne?” got
// the general price list and the cabin was never chosen (no offer, no booking button). A message naming exactly ONE
// cabin type (not a capacity or layout question, no hot tub) is then the cabin choice; the caller decides when.
// Only a choice („érdekelne”, „legyen”, „kérnénk”) or a price question – „van kandalló a családiban?” stays a question.
const CHOICE=/erdekel|legyen|kern[ea]|kerem|kerjuk|szeretn|valaszt|inkabb|lefoglal|foglaln|interessier|nehmen|mochten|hatten gern|interested|we'?ll take|i'?d like|zanima|vzeli|zelimo|zelim/;
export function cabinChoice(message){
 const t=fold(message);
 const bare=t.replace(/[^a-z0-9 ]/g,' ').trim().split(/\s+/).length<=3&&!/\?/.test(t); // „Deluxe faház” (a chip or a typed answer)
 return cabinOf(t).length===1&&(bare||CHOICE.test(t)||PRICE.test(t))&&!CAPACITY.test(t)&&!LAYOUT.test(t)&&!TUB.test(t);
}
// The answer to a cabin question without stay facts, or null (then the message goes on as before).
// hasStayFacts: the message itself carries dates or a party size (then it is a booking update, not a question).
export function cabinQuestionAnswer(message,language='hu',{hasStayFacts=false,short=false,asked=false}={}){
 const lang=NAME[language]?language:'hu',t=fold(message);
 if(hasStayFacts||TUB.test(t))return null;
 const asks=/\?|(^|[^a-z])(hany|mennyi|mennyibe|milyen|miert|hogy|van|wie|was|welche|warum|how|what|which|why|koliko|kaksn|zakaj|ali)([^a-z]|$)/.test(t);
 if(!asks&&!asked)return null;
 const ks=cabinOf(t),k=ks.length===1?ks[0]:null;
 if(!ks.length&&!CABIN_WORD.test(message))return null;
 if(LAYOUT.test(t)&&(k==='split'||ks.includes('split')||/osztott|geteilt|split|deljen/.test(t)))return {kind:'layout',text:layout(lang,short)};
 if(CAPACITY.test(t))return {kind:'capacity',text:capacity(ks,lang)};
 if(PRICE.test(t)){
  if(k==='split')return {kind:'price',text:layout(lang,short)};
  const named=k?{deluxe:'Deluxe',vip:'VIP',family:'Családi',small:'különálló'}[k]:'';
  return {kind:'price',text:cabinPriceInfo(named||message,lang,{short})};
 }
 return null;
}
