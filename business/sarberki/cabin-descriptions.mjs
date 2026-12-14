// Cabin descriptions agreed with the owner (ChatGPT → Claude, #9 7362405568, 2026-12-03) – ONE source for the phone AI,
// the chat and the e-mail assistant (through guestFactAnswers in guest-facts.mjs, and the language model's knowledge).
// Answer style (same message): a general question („milyen / mi az / mitől VIP …”) gets a natural ~20–30 s introduction
// (main features, layout, equipment; the separately rentable own hot tub for VIP, Family and Deluxe); a concrete question
// (washing machine, AC, beds, jetty, terrace …) gets ONLY that answer. Nothing missing is invented: a feature the owner
// did not describe for a cabin is „no approved information, our team will check”.
// Capacities stay with business-config.mjs (Deluxe: the owner now said 7, the current rule is max. 6 – OPEN, owner
// approval and Previo check needed; until then the Deluxe text gives no bed count). The separate small cabin: no new
// decision, the existing rules stay (no description here).
import {BUSINESS} from '../../business-config.mjs';

export const CABIN_DESCRIPTIONS_VERSION='2026-12-03.1';
const mx=k=>{const t=BUSINESS.accommodationTypes[k];return t.maxGuests??t.capacity;};
const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
const LANGS=['hu','de','en','si'];

// Which cabin(s) the text is about (vip, family, deluxe, split) and, for the split house, which unit (A, B, C).
export function cabinsIn(text){
 const t=fold(text),out=[];
 if(/delux|de\s*lux|luxus|(^|[^a-z])luxe?([^a-z]|$)/.test(t))out.push('deluxe');
 if(/(^|[^a-z])vip([^a-z]|$)/.test(t))out.push('vip');
 if(/csaladi|family|familien|druzinsk/.test(t))out.push('family');
 if(/osztott|oszt\s*haz|split|geteilt|deljen|apartman|apartment|apartma|wohnung|(^|[^a-z])[abc][ -]?(egyseg|einheit|unit|enot|apartman|apartment)/.test(t))out.push('split');
 // Owner's call 2026-12-10: the separate 2-person cabin was not known here (its equipment question got the generic list).
 if(/kulonallo|kulon\s*all|(ket|2)\s*(fos|szemelyes)\s*(fa)?haz|separate(s)?\s+(cabin|haus|house)|samostojn/.test(t))out.push('small');
 return out;
}
// A self-correction („a családi… bocsánat, az osztott faháznak”, „nem a VIP, hanem a Deluxe”, „sorry, I mean”) → only
// the cabin named after the last correction word is answered (owner 2026-12-06, call 13:38).
const CORRECTION=/(?<![a-z])(?:bocsanat|elnezest|pardon|vagyis|azaz|helyesebben|javitom|hanem|sorry|i\s+mean|rather|entschuldigung|ich\s+meine|oprostite|pravzaprav)(?![a-z])/g;
export function correctedCabins(text){
 const t=fold(text);let last=-1;for(const m of t.matchAll(CORRECTION))last=m.index+m[0].length;
 if(last>=0){const after=cabinsIn(t.slice(last));if(after.length)return after;}
 return cabinsIn(text);
}
function splitUnit(t){
 const m=t.match(/(^|[^a-z])([abc])[ -]?(egyseg|einheit|unit|enot|apartman|apartment|apartma|-?ban|-?ben|-?ba|-?be)([^a-z]|$)/);
 if(m)return m[2].toUpperCase();
 if(/felso szint|emelet|upstairs|upper floor|oben|obergeschoss|zgoraj|nadstrop/.test(t))return 'C';
 return null;
}

const FEATURES={
 washer:/mosogep|mosni|mosas|mosod|washing\s*machine|laundry|waschmaschine|wasche\s+waschen|pralni|pranje/,
 dishwasher:/mosogatogep|dishwasher|geschirrspul|pomivaln/,
 ac:/klim|legkond|air[\s-]*con|a\/c|klimaanlage|klimatis|klimatsk|klimo/,
 beds:/(^|[^a-z])agy|agyak|haloszob|(^|[^a-z])halo([^a-z]|$)|halok|kanape|franciaagy|elrendez|elosztas|szint|emelet|lent|fent|bed|bedroom|sofa|layout|floor|storey|upstairs|bett|schlafzimmer|etage|stock|aufteilung|sofa|postelj|spaln|nadstrop|razporedit|kavc/,
 jetty:/steg|jetty|pier|dock|platform|pomol/,
 terrace:/terasz|teraszo|terrace|patio|balcony|terrasse|balkon|teras/,
 tub:/dezs|hot\s*-?tub|badezuber|badefass|whirlpool|jacuzzi|jakuzzi|(^|[^a-z])kad([^a-z]|$)|masazn/,
 bathroom:/furdo(?!ruh)|furdoszob|zuhany|(^|[^a-z])wc|vece|bathroom|shower|toilet|badezimmer|dusche|kopalnic|tus([^a-z]|$)|stranisc/,
 kitchen:/konyh|fozolap|(^|[^a-z])suto|mikro|(^|[^a-z])huto|kitchen|(^|[^a-z])(hob|oven|herd)([^a-z]|$)|microwave|fridge|kuche|kochfeld|backofen|mikrowelle|kuhlschrank|kuhinj|pecic|hladilnik|kuhaln/,
 stairs:/lepcso|stairs|staircase|treppe|stopnic/,
};
// Asked about the cabin in general (not a concrete feature, not price or capacity).
// Owner 2026-12-07: „Mi az a VIP?”, „Mi az, hogy Deluxe faház?”, „Mit jelent / mit tud a … faház?”, „Miért hívják … faháznak?”
// are introduction questions too (WHAT_IS also wins over a layout word: „jelent” contains „lent”).
const WHAT_IS=/mi\s+az\s*,?\s+hogy|mi\s+az\s+a(?:z)?\s+\S+(?:\s+(?:faha\S*|haz\S*))?\s*\??\s*$|mit\s+jelent|mit\s+takar|mit\s+tud\s+(?:a|az)|miert\s+(?:hivj|nevez|lett|az)|why\s+is\s+it\s+called|was\s+bedeutet|what\s+does\s+.+\s+mean|kaj\s+pomeni/;
const GENERAL=/milyen\s+(?:a|az)?\s*(?:kulonallo\s+)?(?:(?:ket|2)\s*(?:fos|szemelyes)\s+)?(?:faha|haz)|milyen\s+(?:a|az)?\s*\S*\s*(?:faha|haz|apartman|egyseg)|milyen\s+(?:a|az)\s+\S+$|^\s*(?:es\s+)?(?:a|az)\s+\S+\s+(?:faha\S*|haz\S*)\s+milyen|mi\s+(?:az|a)\s+(?:az?\s+)?\S*\s*(?:faha|haz)|mitol\s+\S+|miben\s+mas|miert\s+(?:vip|delux|csaladi|osztott)|mesel|mutass|bemutat|leiras|jellemz|kulonbseg|tell me about|describe|what is the|what's the|what makes|what is (?:a|an)|what are the .* like|how is the|wie ist das|wie sind die|was ist das|beschreib|erzahl|was macht|unterschied|kaksn|kakšn|kaj je|opisi|povejte mi o|razlik/;
// „A Deluxe faháznak milyen felszereltsége van?” (cabin before the question word; owner's call 2026-12-06 13:34).
const EQUIPMENT=/felszerelts|felszereles|berendezes|berendezett|equipment|equipped|amenities|ausstattung|ausgestattet|oprem/;
// „Minden házhoz / mindegyik faházban / every cabin / alle Häuser / vse hiške” – every cabin type (owner's call 12-06 13:34).
const ALL=/(^|[^a-z])(?:minden|mindegyik|osszes|valamennyi)\s+(?:a\s+)?(?:fa)?ha[zt]|(^|[^a-z])(?:fa)?hazak(?:ban|nal|hoz|on)?([^a-z]|$)|(^|[^a-z])the\s+cabins|(^|[^a-z])mindegyik|every\s+(?:cabin|house)|all\s+(?:the\s+|of\s+the\s+)?(?:cabins|houses)|alle[nmrs]?\s+(?:hutte|haus|hauser)|(^|[^a-z])(?:hutten|hauser|hausern)([^a-z]|$)|(^|[^a-z])(?:vse|vsak)\w*\s+hisk/;
const ALL_TYPES=['vip','family','deluxe','split'];
// Owner 2026-12-08: „Minden faházhoz tartozik klíma. Ennyi, semmi több.” and „az összes házhoz tartozik stég”.
const ALL_AC={hu:'Igen, minden faházhoz tartozik klíma.',de:'Ja, zu jedem Haus gehört eine Klimaanlage.',en:'Yes, every cabin has air conditioning.',si:'Da, vsaka hiška ima klimatsko napravo.'};
const ALL_JETTY={hu:'Igen, minden faházhoz tartozik stég.',de:'Ja, zu jedem Haus gehört ein Steg.',en:'Yes, every cabin has a jetty.',si:'Da, vsaka hiška ima pomol.'};
const ALL_MACHINE={dishwasher:{hu:'Mosogatógép csak a VIP faházban van.',de:'Einen Geschirrspüler gibt es nur im VIP-Haus.',en:'Only the VIP cabin has a dishwasher.',si:'Pomivalni stroj ima le hiška VIP.'},
 washer:{hu:'Mosógép csak a VIP faházban van; '+'egyedi kérésre a saját mosodánkban mosni tudunk.',de:'Eine Waschmaschine gibt es nur im VIP-Haus; auf besonderen Wunsch können wir in unserer eigenen Wäscherei waschen.',
  en:'Only the VIP cabin has a washing machine; on special request we can do laundry in our own laundry room.',si:'Pralni stroj ima le hiška VIP; na posebno željo lahko operemo v naši pralnici.'}};
// Owner 2026-12-08: „Minden faházban van mikrohullámú sütő?” got every cabin's whole kitchen list; the answer is just
// that every cabin (and every split-house unit) has a microwave. A microwave question about one cabin gets the same short yes.
const MICRO=/mikro|microwave|mikrowelle|mikroval/;
const ALL_MICRO={hu:'Igen, minden faházunkban van mikrohullámú sütő, az osztott faház mindhárom egységében is.',de:'Ja, in allen unseren Häusern gibt es eine Mikrowelle, auch in allen drei Einheiten des geteilten Hauses.',
 en:'Yes, all our cabins have a microwave, including all three units of the split house.',si:'Da, vse naše hiške imajo mikrovalovno pečico, tudi vse tri enote deljene hiške.'};
const ONE_MICRO={hu:n=>'Igen, '+n.charAt(0).toLowerCase()+n.slice(1)+' van mikrohullámú sütő.',de:n=>'Ja, '+n.charAt(0).toLowerCase()+n.slice(1)+' gibt es eine Mikrowelle.',
 en:n=>'Yes, '+n.charAt(0).toLowerCase()+n.slice(1)+' there is a microwave.',si:n=>'Da, '+n.charAt(0).toLowerCase()+n.slice(1)+' je mikrovalovna pečica.'};
// A short follow-up about every cabin („Minden faházhoz?”) after a feature question keeps that feature.
export function allCabinsFollowUp(previous,last){
 const p=fold(previous),l=fold(last);
 if(!ALL.test(l)||Object.values(FEATURES).some(r=>r.test(l))||!Object.values(FEATURES).some(r=>r.test(p)))return null;
 // Owner's call 2026-12-14: „Hogy helyezkednek el a házak? Milyen messze vannak a tótól?” right after the microwave
 // question is a NEW question (location), not „every cabin?” – it was joined and the microwave was said again.
 if(/elhelyezked|helyezked|messze|tavol|topart|vizpart|location|located|layout|how\s+far|liegt|liegen|entfern|lezi|dalec|razporedit/.test(l))return null;
 return `${String(previous).trim()} ${String(last).trim()}`;
}
// Owner 2026-12-10: a location question („milyen a Deluxe faházak elhelyezkedése”, „milyen messze van a tó”) is answered
// by the location facts in guest-facts.mjs, not by the cabin introduction.
const NOT_GENERAL=/elhelyezked|fekves|sorrend|egymas\s+mellett|messze|tavol|topart|vizpart|location|located|layout|how\s+far|lakeside|lage(?![a-z])|liegt|liegen|nebeneinander|entfern|lezi|razporedit|dalec|hany\s*(fo|fot|szemely|ember)|fer(nek)?\s*el|mennyibe|mennyi|(^|[^a-z])ar(a|at|ak)?([^a-z]|$)|alapar|price|cost|how much|how many|preis|kostet|wie viele|cena|koliko/;

const T={
 overview:{
  // Owner 2026-12-10 (dictated): single-storey, ~200 m from the other cabins, two single beds that can be pushed together,
  // an extra bed for one child; fridge, microwave, two-zone hob, TV, AC, separate bathroom, living room with the kitchen,
  // terrace, own jetty, own hot tub rented separately (owner 2026-12-10).
  small:{hu:`A különálló két fős ház földszintes, klimatizált, a többi faháztól körülbelül kétszáz méterre áll. Két összetolható egyszemélyes ágy van benne, egy gyermeknek pótágy kérhető, így legfeljebb ${mx('small')} fő fér el. Külön fürdőszobája van, a nappali egyben van a konyhával, ahol hűtő, mikrohullámú sütő és kétzónás főzőlap van; televízió is van. Terasza és saját stégje van, saját dézsája külön bérelhető.`,
   de:`Das separate Haus für 2 ist einstöckig, klimatisiert und liegt etwa zweihundert Meter abseits der anderen Häuser. Zwei Einzelbetten lassen sich zusammenschieben, für ein Kind ist ein Zustellbett möglich, also höchstens ${mx('small')} Personen. Eigenes Bad, Wohnküche mit Kühlschrank, Mikrowelle und zwei Kochplatten, Fernseher. Terrasse und eigener Steg; der eigene Badezuber ist separat mietbar.`,
   en:`The separate cabin for 2 is single-storey, air-conditioned and about two hundred metres from the other cabins. Two single beds can be pushed together, an extra bed for one child is possible, so ${mx('small')} guests at most. Separate bathroom, living room with kitchen: fridge, microwave, two-zone hob, and a TV. Terrace and own jetty; its own hot tub can be rented separately.`,
   si:`Samostojna hiška za 2 je pritlična, klimatizirana in približno dvesto metrov od drugih hišk. Postelji lahko združite, za enega otroka je možno dodatno ležišče, torej največ ${mx('small')} osebe. Ločena kopalnica, dnevna soba s kuhinjo: hladilnik, mikrovalovna pečica, plošča z dvema poljema, televizor. Terasa in lasten pomol; lastno masažno kad lahko najamete posebej.`},
  vip:{hu:`A VIP faház kétszintes, klimatizált, prémium belső kialakítású ház. Korszerű konyhája van nagy kerámia főzőlappal, jobb minőségű hűtővel és konyhai gépekkel, mikrohullámú sütővel, mosogatógéppel, és mosógép is van. Lent a nappaliban két fő alhat, fent egy franciaágyas hálószoba és egy hálószoba három egyszemélyes ággyal van, így összesen ${mx('vip')} fő fér el. Saját stégje van, és saját dézsa is tartozik hozzá, amely külön bérelhető.`,
   de:`Das VIP-Haus ist zweistöckig, klimatisiert und hochwertig eingerichtet. Die moderne Küche hat ein großes Ceranfeld, einen hochwertigeren Kühlschrank und bessere Küchengeräte, eine Mikrowelle sowie einen Geschirrspüler, und es gibt eine Waschmaschine. Unten können im Wohnzimmer zwei Personen schlafen, oben gibt es ein Schlafzimmer mit Doppelbett und ein Schlafzimmer mit drei Einzelbetten, insgesamt für ${mx('vip')} Personen. Es hat einen eigenen Steg und einen eigenen Badezuber, der separat gemietet werden kann.`,
   en:`The VIP cabin has two floors, air conditioning and a premium interior. Its modern kitchen has a large ceramic hob, a better fridge and kitchen appliances, a microwave and a dishwasher, and there is a washing machine. Downstairs the living room sleeps two, upstairs there is a bedroom with a double bed and a bedroom with three single beds, ${mx('vip')} guests in total. It has its own jetty and its own hot tub, which can be rented separately.`,
   si:`Hiška VIP je dvonadstropna, klimatizirana in prestižno opremljena. Sodobna kuhinja ima veliko keramično kuhalno ploščo, kakovostnejši hladilnik in kuhinjske aparate, mikrovalovno pečico ter pomivalni stroj, na voljo je tudi pralni stroj. Spodaj lahko v dnevni sobi spita dve osebi, zgoraj sta spalnica z zakonsko posteljo in spalnica s tremi enojnimi posteljami, skupaj za ${mx('vip')} oseb. Ima lasten pomol in lastno masažno kad, ki jo je mogoče najeti posebej.`},
  family:{hu:`A Családi faház kétszintes, klimatizált, ${mx('family')} fős ház. Lent egy franciaágyas hálószoba és a nappaliban egy kétszemélyes kihúzható kanapé van, fent két hálószoba, mindkettőben két külön egyszemélyes ágy. A konyhában hűtő, mikrohullámú sütő és kétzónás kerámia főzőlap van. Saját stégje van, és saját dézsa is tartozik hozzá, amely külön bérelhető.`,
   de:`Das Familienhaus ist zweistöckig, klimatisiert und für ${mx('family')} Personen. Unten gibt es ein Schlafzimmer mit Doppelbett und im Wohnzimmer ein ausziehbares Schlafsofa für zwei, oben zwei Schlafzimmer mit je zwei Einzelbetten. In der Küche gibt es Kühlschrank, Mikrowelle und ein Ceranfeld mit zwei Platten. Es hat einen eigenen Steg und einen eigenen Badezuber, der separat gemietet werden kann.`,
   en:`The Family cabin has two floors, air conditioning and room for ${mx('family')} guests. Downstairs there is a bedroom with a double bed and a pull-out sofa bed for two in the living room, upstairs two bedrooms, each with two single beds. The kitchen has a fridge, a microwave and a two-zone ceramic hob. It has its own jetty and its own hot tub, which can be rented separately.`,
   si:`Družinska hiška je dvonadstropna, klimatizirana, za ${mx('family')} oseb. Spodaj je spalnica z zakonsko posteljo in v dnevni sobi raztegljiv kavč za dve osebi, zgoraj dve spalnici, vsaka z dvema ločenima enoposteljnima posteljama. V kuhinji so hladilnik, mikrovalovna pečica in dvoploščna keramična kuhalna plošča. Ima lasten pomol in lastno masažno kad, ki jo je mogoče najeti posebej.`},
  split:{hu:`Az osztott faház három külön foglalható, külön klimatizált egység. Lent az A és a B ${mx('splitA')} fős, saját kis fürdővel, kerámia főzőlappal, mikróval és közös terasszal. Az emeleti C egységbe csigalépcső vezet a teraszról: saját terasza, franciaágyas hálója, kétszemélyes kanapéágya és saját fürdője van, ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} fős, pótággyal ${mx('splitC')} fős. Két stég tartozik hozzá, saját dézsa nincs.`,
   de:`Das geteilte Haus hat drei separat buchbare, einzeln klimatisierte Einheiten. Unten sind A und B für je ${mx('splitA')} Personen, mit eigenem kleinen Bad, Ceranfeld und Mikrowelle sowie einer gemeinsamen Terrasse im Erdgeschoss. Die Einheit C liegt oben und ist von der Terrasse über eine Wendeltreppe erreichbar: eigene Terrasse oben, Schlafzimmer mit Doppelbett, Schlafsofa für zwei im Wohnraum, eigenes Bad, für ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} Personen, mit Zustellbett für ${mx('splitC')}. Es gibt zwei Stege, aber keinen eigenen Badezuber.`,
   en:`The split house has three separately bookable units, each with its own air conditioning. Downstairs, units A and B sleep ${mx('splitA')} each, with their own small bathroom, a ceramic hob and a microwave, and a shared ground-floor terrace. Unit C is upstairs, reached by a spiral staircase from the terrace: it has its own upstairs terrace, a bedroom with a double bed, a sofa bed for two in the living room and its own bathroom, for ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} guests, or ${mx('splitC')} with an extra bed. There are two jetties, but no own hot tub.`,
   si:`Deljena hiška ima tri ločeno rezervirane, posebej klimatizirane enote. Spodaj sta enoti A in B, vsaka za ${mx('splitA')} osebi, z lastno majhno kopalnico, keramično kuhalno ploščo in mikrovalovno pečico ter skupno teraso v pritličju. Enota C je zgoraj, do nje vodi spiralno stopnišče s terase: ima lastno teraso v nadstropju, spalnico z zakonsko posteljo, kavč za dve osebi v dnevnem prostoru in lastno kopalnico, za ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} osebe, z dodatnim ležiščem za ${mx('splitC')}. Ima dva pomola, lastne masažne kadi pa ne.`},
  deluxe:{hu:`A Deluxe faház új építésű, finn stílusú, földszintes, klimatizált ház. Jól felszerelt konyhája van négyzónás főzőlappal, mikrohullámú sütővel és sütővel, tágas a fürdőszobája. A nappaliban kétszemélyes kihúzható kanapé van, és két hálószobája van: az egyikben franciaágy, a másikban egyszemélyes ágyak. Saját stégje van, és saját dézsa is tartozik hozzá, amely külön bérelhető.`,
   de:`Das Deluxe-Haus ist ein neu gebautes, einstöckiges Haus im finnischen Stil mit Klimaanlage. Es hat eine gut ausgestattete Küche mit Kochfeld mit vier Platten, Mikrowelle und Backofen und ein geräumiges Bad. Im Wohnzimmer gibt es ein ausziehbares Schlafsofa für zwei, dazu zwei Schlafzimmer: eines mit Doppelbett, eines mit Einzelbetten. Es hat einen eigenen Steg und einen eigenen Badezuber, der separat gemietet werden kann.`,
   en:`The Deluxe cabin is a newly built, single-storey Finnish-style cabin with air conditioning. It has a well-equipped kitchen with a four-zone hob, a microwave and an oven, and a spacious bathroom. The living room has a pull-out sofa bed for two, and there are two bedrooms: one with a double bed, one with single beds. It has its own jetty and its own hot tub, which can be rented separately.`,
   si:`Hiška Deluxe je novogradnja v finskem slogu, pritlična in klimatizirana. Ima dobro opremljeno kuhinjo s kuhalno ploščo s štirimi polji, mikrovalovno pečico in pečico ter prostorno kopalnico. V dnevni sobi je raztegljiv kavč za dve osebi, spalnici sta dve: ena z zakonsko posteljo, druga z enoposteljnimi posteljami. Ima lasten pomol in lastno masažno kad, ki jo je mogoče najeti posebej.`}},
 name:{hu:{vip:'A VIP faházban',family:'A Családi faházban',deluxe:'A Deluxe faházban',split:'Az osztott faházban',small:'A különálló két fős házban'},
  de:{vip:'Im VIP-Haus',family:'Im Familienhaus',deluxe:'Im Deluxe-Haus',split:'Im geteilten Haus',small:'Im separaten Haus für 2'},
  en:{vip:'In the VIP cabin',family:'In the Family cabin',deluxe:'In the Deluxe cabin',split:'In the split house',small:'In the separate cabin for 2'},
  si:{vip:'V hiški VIP',family:'V družinski hiški',deluxe:'V hiški Deluxe',split:'V deljeni hiški',small:'V samostojni hiški za 2'}},
};
const LAUNDRY={hu:'egyedi kérésre a saját mosodánkban mosni tudunk.',de:'auf besonderen Wunsch können wir in unserer eigenen Wäscherei waschen.',en:'on special request we can do laundry in our own laundry room.',si:'na posebno željo lahko operemo v naši pralnici.'};
const NO_INFO={hu:n=>`${n} erről nincs jóváhagyott adatunk; munkatársunk szívesen pontosítja.`,de:n=>`${n} haben wir dazu keine bestätigte Angabe; unser Team klärt das gern.`,
 en:n=>`For this we have no confirmed information ${n.charAt(0).toLowerCase()+n.slice(1)}; our team will gladly check.`,si:n=>`${n} o tem nimamo potrjenega podatka; naša ekipa bo rada preverila.`};
const TUB_OTHER={hu:'Az osztott faházhoz saját dézsa nem tartozik, de a vendégei bérelhetik egy VIP, Családi vagy Deluxe házhoz tartozó szabad dézsát; hogy van-e szabad, azt munkatársunk erősíti meg.',
 de:'Zum geteilten Haus gehört kein eigener Badezuber, die Gäste können aber einen freien Badezuber eines VIP-, Familien- oder Deluxe-Hauses mieten; ob einer frei ist, bestätigt unser Team.',
 en:'The split house has no hot tub of its own, but its guests can rent a free hot tub belonging to a VIP, Family or Deluxe cabin; our team confirms whether one is free.',
 si:'Deljena hiška nima lastne masažne kadi, gostje pa lahko najamejo prosto kad, ki pripada hiški VIP, družinski ali Deluxe; ali je katera prosta, potrdi naša ekipa.'};
// Jetties: VIP, Family, Deluxe own (the approved pier line: „Minden faházhoz saját stég tartozik” + the split house's two).
// Concrete answers: [cabin][feature][lang] (unit-specific ones for the split house via a function of the unit).
const C={
 vip:{washer:{hu:'A VIP faházban van mosógép.',de:'Im VIP-Haus gibt es eine Waschmaschine.',en:'The VIP cabin has a washing machine.',si:'V hiški VIP je pralni stroj.'},
  dishwasher:{hu:'A VIP faházban van mosogatógép.',de:'Im VIP-Haus gibt es einen Geschirrspüler.',en:'The VIP cabin has a dishwasher.',si:'V hiški VIP je pomivalni stroj.'},
  ac:{hu:'A VIP faház klimatizált.',de:'Das VIP-Haus ist klimatisiert.',en:'The VIP cabin is air-conditioned.',si:'Hiška VIP je klimatizirana.'},
  beds:{hu:`A VIP faház kétszintes: lent a nappaliban két fő alhat, fent egy franciaágyas hálószoba és egy hálószoba három egyszemélyes ággyal van; összesen ${mx('vip')} fő fér el.`,de:`Das VIP-Haus ist zweistöckig: unten können im Wohnzimmer zwei Personen schlafen, oben gibt es ein Schlafzimmer mit Doppelbett und ein Schlafzimmer mit drei Einzelbetten; insgesamt für ${mx('vip')} Personen.`,
   en:`The VIP cabin has two floors: downstairs the living room sleeps two, upstairs there is a bedroom with a double bed and a bedroom with three single beds; ${mx('vip')} guests in total.`,si:`Hiška VIP je dvonadstropna: spodaj lahko v dnevni sobi spita dve osebi, zgoraj sta spalnica z zakonsko posteljo in spalnica s tremi enojnimi posteljami; skupaj za ${mx('vip')} oseb.`},
  jetty:{hu:'A VIP faháznak saját stégje van.',de:'Das VIP-Haus hat einen eigenen Steg.',en:'The VIP cabin has its own jetty.',si:'Hiška VIP ima lasten pomol.'},
  tub:{hu:'A VIP faházhoz saját dézsa tartozik, amely külön bérelhető.',de:'Zum VIP-Haus gehört ein eigener Badezuber, der separat gemietet werden kann.',en:'The VIP cabin has its own hot tub, which can be rented separately.',si:'Hiška VIP ima lastno masažno kad, ki jo je mogoče najeti posebej.'},
  kitchen:{hu:'A VIP faház konyhája korszerű: nagy kerámia főzőlap, jobb minőségű hűtő és konyhai gépek, mikrohullámú sütő, mosogatógép.',de:'Die Küche des VIP-Hauses ist modern: großes Ceranfeld, hochwertigerer Kühlschrank und bessere Küchengeräte, Mikrowelle, Geschirrspüler.',
   en:'The VIP cabin has a modern kitchen: a large ceramic hob, a better fridge and kitchen appliances, a microwave, a dishwasher.',si:'Kuhinja v hiški VIP je sodobna: velika keramična kuhalna plošča, kakovostnejši hladilnik in kuhinjski aparati, mikrovalovna pečica, pomivalni stroj.'}},
 family:{jetty:{hu:'A Családi faháznak saját stégje van.',de:'Das Familienhaus hat einen eigenen Steg.',en:'The Family cabin has its own jetty.',si:'Družinska hiška ima lasten pomol.'},
  ac:{hu:'A Családi faház klimatizált.',de:'Das Familienhaus ist klimatisiert.',en:'The Family cabin is air-conditioned.',si:'Družinska hiška je klimatizirana.'},
  beds:{hu:`A Családi faház kétszintes: lent egy franciaágyas hálószoba és a nappaliban egy kétszemélyes kihúzható kanapé van, fent két hálószoba, mindkettőben két külön egyszemélyes ágy; összesen ${mx('family')} fő fér el.`,
   de:`Das Familienhaus ist zweistöckig: unten ein Schlafzimmer mit Doppelbett und im Wohnzimmer ein ausziehbares Schlafsofa für zwei, oben zwei Schlafzimmer mit je zwei Einzelbetten; insgesamt für ${mx('family')} Personen.`,
   en:`The Family cabin has two floors: downstairs a bedroom with a double bed and a pull-out sofa bed for two in the living room, upstairs two bedrooms, each with two single beds; ${mx('family')} guests in total.`,
   si:`Družinska hiška je dvonadstropna: spodaj spalnica z zakonsko posteljo in v dnevni sobi raztegljiv kavč za dve osebi, zgoraj dve spalnici, vsaka z dvema enoposteljnima posteljama; skupaj za ${mx('family')} oseb.`},
  tub:{hu:'A Családi faházhoz saját dézsa tartozik, amely külön bérelhető.',de:'Zum Familienhaus gehört ein eigener Badezuber, der separat gemietet werden kann.',en:'The Family cabin has its own hot tub, which can be rented separately.',si:'Družinska hiška ima lastno masažno kad, ki jo je mogoče najeti posebej.'},
  kitchen:{hu:'A Családi faház konyhájában hűtő, mikrohullámú sütő és kétzónás kerámia főzőlap van.',de:'In der Küche des Familienhauses gibt es Kühlschrank, Mikrowelle und ein Ceranfeld mit zwei Platten.',en:'The Family cabin kitchen has a fridge, a microwave and a two-zone ceramic hob.',si:'V kuhinji družinske hiške so hladilnik, mikrovalovna pečica in dvoploščna keramična kuhalna plošča.'}},
 small:{ac:{hu:'A különálló két fős ház klimatizált.',de:'Das separate Haus für 2 ist klimatisiert.',en:'The separate cabin for 2 is air-conditioned.',si:'Samostojna hiška za 2 je klimatizirana.'},
  beds:{hu:`A különálló két fős ház földszintes: két egyszemélyes, összetolható ágy van benne, egy gyermeknek pótágy kérhető; legfeljebb ${mx('small')} fő.`,de:`Das separate Haus für 2 ist einstöckig: zwei Einzelbetten, die man zusammenschieben kann, für ein Kind ist ein Zustellbett möglich; höchstens ${mx('small')} Personen.`,
   en:`The separate cabin for 2 is single-storey: two single beds that can be pushed together, an extra bed for one child is possible; ${mx('small')} guests at most.`,si:`Samostojna hiška za 2 je pritlična: dve enoposteljni postelji, ki ju je mogoče združiti, za enega otroka je možno dodatno ležišče; največ ${mx('small')} osebe.`},
  jetty:{hu:'A különálló két fős háznak saját stégje van.',de:'Das separate Haus für 2 hat einen eigenen Steg.',en:'The separate cabin for 2 has its own jetty.',si:'Samostojna hiška za 2 ima lasten pomol.'},
  terrace:{hu:'A különálló két fős háznak terasza van.',de:'Das separate Haus für 2 hat eine Terrasse.',en:'The separate cabin for 2 has a terrace.',si:'Samostojna hiška za 2 ima teraso.'},
  tub:{hu:'A különálló két fős házhoz saját dézsa tartozik, amely külön bérelhető.',de:'Zum separaten Haus für 2 gehört ein eigener Badezuber, der separat gemietet werden kann.',en:'The separate cabin for 2 has its own hot tub, which can be rented separately.',si:'Samostojna hiška za 2 ima lastno masažno kad, ki jo je mogoče najeti posebej.'},
  bathroom:{hu:'A különálló két fős háznak külön fürdőszobája van.',de:'Das separate Haus für 2 hat ein eigenes Bad.',en:'The separate cabin for 2 has a separate bathroom.',si:'Samostojna hiška za 2 ima ločeno kopalnico.'},
  kitchen:{hu:'A különálló két fős házban a nappali egyben van a konyhával; hűtőszekrény, mikrohullámú sütő és kétzónás főzőlap van.',de:'Im separaten Haus für 2 ist das Wohnzimmer mit der Küche verbunden; es gibt Kühlschrank, Mikrowelle und ein Kochfeld mit zwei Platten.',
   en:'In the separate cabin for 2 the living room is open to the kitchen; there is a fridge, a microwave and a two-zone hob.',si:'V samostojni hiški za 2 je dnevna soba povezana s kuhinjo; na voljo so hladilnik, mikrovalovna pečica in kuhalna plošča z dvema poljema.'}},
 deluxe:{ac:{hu:'A Deluxe faház klimatizált.',de:'Das Deluxe-Haus ist klimatisiert.',en:'The Deluxe cabin is air-conditioned.',si:'Hiška Deluxe je klimatizirana.'},
  beds:{hu:'A Deluxe faház földszintes: a nappaliban kétszemélyes kihúzható kanapé van, és két hálószobája van, az egyikben franciaágy, a másikban egyszemélyes ágyak.',de:'Das Deluxe-Haus ist einstöckig: im Wohnzimmer ein ausziehbares Schlafsofa für zwei, dazu zwei Schlafzimmer, eines mit Doppelbett, eines mit Einzelbetten.',
   en:'The Deluxe cabin is single-storey: a pull-out sofa bed for two in the living room and two bedrooms, one with a double bed, one with single beds.',si:'Hiška Deluxe je pritlična: v dnevni sobi raztegljiv kavč za dve osebi, spalnici sta dve, ena z zakonsko posteljo, druga z enoposteljnimi posteljami.'},
  jetty:{hu:'A Deluxe faházaknak saját stégjük van.',de:'Die Deluxe-Häuser haben einen eigenen Steg.',en:'Each Deluxe cabin has its own jetty.',si:'Hiške Deluxe imajo lasten pomol.'},
  tub:{hu:'A Deluxe faházakhoz saját dézsa tartozik, amely külön bérelhető.',de:'Zu den Deluxe-Häusern gehört ein eigener Badezuber, der separat gemietet werden kann.',en:'Each Deluxe cabin has its own hot tub, which can be rented separately.',si:'Hiške Deluxe imajo lastno masažno kad, ki jo je mogoče najeti posebej.'},
  bathroom:{hu:'A Deluxe faház fürdőszobája tágas.',de:'Das Bad im Deluxe-Haus ist geräumig.',en:'The Deluxe cabin has a spacious bathroom.',si:'Kopalnica v hiški Deluxe je prostorna.'},
  kitchen:{hu:'A Deluxe faház konyhája jól felszerelt: négyzónás főzőlap (nem kerámia), mikrohullámú sütő és sütő van.',de:'Die Küche des Deluxe-Hauses ist gut ausgestattet: Kochfeld mit vier Platten (kein Ceranfeld), Mikrowelle und Backofen.',en:'The Deluxe cabin has a well-equipped kitchen: a four-zone hob (not ceramic), a microwave and an oven.',si:'Kuhinja v hiški Deluxe je dobro opremljena: kuhalna plošča s štirimi polji (ne keramična), mikrovalovna pečica in pečica.'}},
 split:{ac:{hu:'Az osztott faház mindhárom egysége külön klimatizált.',de:'Alle drei Einheiten des geteilten Hauses sind einzeln klimatisiert.',en:'All three units of the split house have their own air conditioning.',si:'Vse tri enote deljene hiške so posebej klimatizirane.'},
  jetty:{hu:'Az osztott faházhoz két stég tartozik: a C egységnek saját stégje van, az A és a B a másikon fele-fele arányban osztozik.',de:'Zum geteilten Haus gehören zwei Stege: die Einheit C hat einen eigenen, A und B teilen sich den anderen je zur Hälfte.',
   en:'The split house has two jetties: unit C has its own, A and B share the other half and half.',si:'Deljena hiška ima dva pomola: enota C ima lastnega, A in B si drugega delita na pol.'},
  tub:TUB_OTHER,
  terrace:{hu:'Az A és a B egységnek közös földszinti terasza van, a C egységnek saját emeleti terasza.',de:'Die Einheiten A und B haben eine gemeinsame Terrasse im Erdgeschoss, die Einheit C eine eigene Terrasse oben.',en:'Units A and B share a ground-floor terrace, unit C has its own upstairs terrace.',si:'Enoti A in B imata skupno teraso v pritličju, enota C lastno teraso v nadstropju.'},
  bathroom:{hu:'Az osztott faház mindhárom egységének saját fürdőszobája van.',de:'Jede der drei Einheiten des geteilten Hauses hat ein eigenes Bad.',en:'Each of the three units of the split house has its own bathroom.',si:'Vsaka od treh enot deljene hiške ima lastno kopalnico.'},
  kitchen:{hu:'Az osztott faház egységeiben kerámia főzőlap és mikrohullámú sütő van (a C egységben kétzónás).',de:'In den Einheiten des geteilten Hauses gibt es ein Ceranfeld und eine Mikrowelle (in C mit zwei Platten).',en:'The split house units have a ceramic hob and a microwave (a two-zone hob in unit C).',si:'Enote deljene hiške imajo keramično kuhalno ploščo in mikrovalovno pečico (v enoti C dvoploščno).'},
  stairs:{hu:'A C egység az emeleten van, a földszinti teraszról csigalépcsőn lehet felmenni.',de:'Die Einheit C liegt oben, von der Terrasse im Erdgeschoss führt eine Wendeltreppe hinauf.',en:'Unit C is upstairs, reached by a spiral staircase from the ground-floor terrace.',si:'Enota C je v nadstropju, do nje vodi spiralno stopnišče s pritlične terase.'},
  beds:{hu:`Az A és a B egység lent van, egyenként ${mx('splitA')} fős. A C egység az emeleten van (csigalépcsőn a földszinti teraszról): franciaágyas hálószoba és kétszemélyes nappali kanapéágy, ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} fős, pótággyal ${mx('splitC')} fős.`,
   de:`Die Einheiten A und B liegen unten, für je ${mx('splitA')} Personen. Die Einheit C liegt oben (Wendeltreppe von der Terrasse): Schlafzimmer mit Doppelbett und Schlafsofa für zwei, für ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} Personen, mit Zustellbett für ${mx('splitC')}.`,
   en:`Units A and B are downstairs, for ${mx('splitA')} guests each. Unit C is upstairs (spiral staircase from the terrace): a bedroom with a double bed and a sofa bed for two, for ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} guests, or ${mx('splitC')} with an extra bed.`,
   si:`Enoti A in B sta spodaj, vsaka za ${mx('splitA')} osebi. Enota C je zgoraj (spiralno stopnišče s terase): spalnica z zakonsko posteljo in kavč za dve osebi, za ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} osebe, z dodatnim ležiščem za ${mx('splitC')}.`}}};
// Washing machine and dishwasher: only in the VIP cabin (the owner's description); the rest get the honest „no”.
const NO_MACHINE={washer:{hu:n=>`${n} nincs mosógép (mosógép csak a VIP faházban van); ${LAUNDRY.hu}`,de:n=>`${n} gibt es keine Waschmaschine (nur im VIP-Haus); ${LAUNDRY.de}`,en:n=>`${n} there is no washing machine (only the VIP cabin has one); ${LAUNDRY.en}`,si:n=>`${n} ni pralnega stroja (ima ga le hiška VIP); ${LAUNDRY.si}`},
 dishwasher:{hu:n=>`${n} nincs mosogatógép, mosogatógép csak a VIP faházban van.`,de:n=>`${n} gibt es keinen Geschirrspüler, einen gibt es nur im VIP-Haus.`,en:n=>`${n} there is no dishwasher; only the VIP cabin has one.`,si:n=>`${n} ni pomivalnega stroja, ima ga le hiška VIP.`}};
// The general guest facts a cabin-specific answer replaces (guest-facts.mjs ids).
const COVERS={washer:'appliancesLaundry',dishwasher:'appliancesLaundry',ac:'airConditioning',kitchen:'kitchen',jetty:'pier'};

function featureAnswer(cabin,feature,lang,t){
 if(cabin==='split'&&feature==='beds'&&splitUnit(t)==='C'&&!/(^|[^a-z])[ab][ -]?(egyseg|einheit|unit)/.test(t))return C.split.stairs[lang]+' '+{hu:`Franciaágyas hálószobája és kétszemélyes nappali kanapéágya van, ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} fős, pótággyal ${mx('splitC')} fős.`,de:`Sie hat ein Schlafzimmer mit Doppelbett und ein Schlafsofa für zwei, für ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} Personen, mit Zustellbett für ${mx('splitC')}.`,en:`It has a bedroom with a double bed and a sofa bed for two, for ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} guests, or ${mx('splitC')} with an extra bed.`,si:`Ima spalnico z zakonsko posteljo in kavč za dve osebi, za ${BUSINESS.accommodationTypes.splitC.nominalGuests??4} osebe, z dodatnim ležiščem za ${mx('splitC')}.`}[lang];
 const own=C[cabin]?.[feature]?.[lang];if(own)return own;
 if(NO_MACHINE[feature]&&cabin!=='vip')return NO_MACHINE[feature][lang](T.name[lang][cabin]);
 if(feature==='stairs'&&cabin!=='split')return null;
 return NO_INFO[lang](T.name[lang][cabin]);
}

// Cabin lines for a guest message: {lines, covers} – covers: the general fact ids these lines replace.
export function cabinFactAnswers(text='',language='hu'){
 const lang=LANGS.includes(language)?language:'hu',t=fold(text),all=ALL.test(t),cabins=all?ALL_TYPES:correctedCabins(text);
 const out={lines:[],covers:new Set()};
 if(!cabins.length)return out; // no cabin named: the general facts (and the approved pier line in sarberki-core.mjs)
 const asked=Object.keys(FEATURES).filter(f=>FEATURES[f].test(t)&&!(f==='beds'&&/hany\s*(fo|fot|szemely)|fer(nek)?\s*el|how many|wie viele|koliko/.test(t)&&!/agy|bed|bett|postelj/.test(t)));
 const features=asked.includes('stairs')&&asked.includes('beds')?asked.filter(f=>f!=='stairs'):asked;
// „Miért osztott?”, „Mitől VIP?”, „Mesélne…?”: the introduction even when a layout word is in the same question.
 const intro=(/miert|mitol|mesel|bemutat|what makes|tell me about|describe|beschreib|erzahl|was macht|zakaj|povejte mi o/.test(t)||WHAT_IS.test(t))&&!NOT_GENERAL.test(t);
 const asks=/\?|(^|[^a-z])(van|vannak|lesz|hany|milyen|mekkora|hol|melyik|mi(?:lyen)?|is there|are there|does|do|has|have|is it|gibt es|hat|haben|ist|sind|wie|welche|ali|je|ima|imajo|kje|koliko)([^a-z]|$)/.test(t);
 if(features.length&&asks&&!intro){
  if(all&&features.length===1&&features[0]==='ac'){out.lines.push(ALL_AC[lang]);out.covers.add('airConditioning');return out;}
  if(all&&features.length===1&&features[0]==='jetty'){out.lines.push(ALL_JETTY[lang]);out.covers.add('pier');return out;}
  if(features.length===1&&features[0]==='kitchen'&&MICRO.test(t)&&!/hut(?!te)|fozolap|suto(?!\p{L})|sutov|fridge|hob|oven|kuhlschrank|kochfeld|backofen/u.test(t.replace(/mikrohullamu\s+suto\p{L}*/gu,''))){
   if(all||cabins.length>1)out.lines.push(ALL_MICRO[lang]);else out.lines.push(ONE_MICRO[lang](T.name[lang][cabins[0]]));
   out.covers.add('appliancesLaundry');out.covers.add('kitchen');return out;
  }
  if(all&&features.every(f=>ALL_MACHINE[f])){for(const f of features)out.lines.push(ALL_MACHINE[f][lang]);out.covers.add('appliancesLaundry');return out;}
  for(const c of cabins)for(const f of features){const a=featureAnswer(c,f,lang,t);if(a&&!out.lines.includes(a))out.lines.push(a);}
  for(const f of features)if(COVERS[f]&&!/hajszarit|fohn|vasal|hair\s*dry|iron|haartrockner|bugel|susilnik|likal/.test(t))out.covers.add(COVERS[f]);
  return out;
 }
 if(!all&&(GENERAL.test(t)||WHAT_IS.test(t)||EQUIPMENT.test(t))&&!NOT_GENERAL.test(t))for(const c of cabins)out.lines.push(T.overview[c][lang]);
 return out;
}
// Every cabin line (the e-mail draft's guest-fact grouping, sarberki-core.mjs) and the model's knowledge (hu).
export function allCabinFactTexts(){
 const s=new Set();
 for(const c of Object.keys(T.overview))for(const l of LANGS){
  s.add(T.overview[c][l]);
  for(const f of Object.keys(FEATURES))for(const t of ['','c egyseg']){const a=featureAnswer(c,f,l,t);if(a)s.add(a);}
 }
 return s;
}
export function cabinKnowledgeLines(){return [...Object.keys(T.overview).map(c=>T.overview[c].hu),ALL_MICRO.hu];}
