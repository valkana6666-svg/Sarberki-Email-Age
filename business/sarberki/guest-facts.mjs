// Central, versioned guest facts – ONE source for the phone AI (ElevenLabs → voice-turn), the web chat and the e-mail
// assistant. Owner-approved only; nothing is invented (no Wi-Fi/AC fee, no per-type differences, no heating, no buffet
// hours, no laundry fee, no other EV charging, no promise of a grill grate). The deterministic engine adds the matching
// answer as an approved knowledge line (like the fishing rules), and the chat/phone language model gets the same lines
// (shared-core/chat-assist.mjs) – no copy to maintain. Matchers take synonyms, typos and speech-recognition variants;
// several facts can answer one message.
// History: 2026-11-28.1 Wi-Fi, AC, SPAR, buffet (#9 7246381404) · 2026-11-29.2 one place „büfé-étterem” (owner) ·
// 2026-11-29.3 the day's full FAQ (owner via ChatGPT, #9 7253709816) · 2026-11-29.4 no night ticket: cabin guests fish at
// night with the 24-hour ticket (owner) · 2026-12-03.1 cabin descriptions (owner via ChatGPT, #9 7362405568): a cabin-
// specific answer (cabin-descriptions.mjs) replaces the general line; washing machine and dishwasher only in the VIP.
import {BUSINESS} from '../../business-config.mjs';
import {cabinFactAnswers} from './cabin-descriptions.mjs';
import {TARIFF_2027} from '../../price-source/yearly-fishing-camping.mjs';

// Parking (owner 2026-12-26): the question, and whether the asker stays with us.
const PARKING=/parkol|parkoló|(?<!\p{L})autó|(?<!\p{L})auto(?!m)|kocsi|gépkocsi|parking|(?<!\p{L})park(?!\p{L})|parkpl|(?<!\p{L})cars?(?!\p{L})|vehicle|parkplatz|stellpl|parkir|avtomobil|(?<!\p{L})avto/iu;
const STAYING=/h[aá]ny\s+(?:darab\s+)?(?:autó|auto|kocsi)|how\s+many\s+cars|wie\s+viele\s+autos|koliko\s+avt|szállóvend|szallovend|szállás|szallas|megszáll|megszall|(?<!\p{L})lak(?:ok|unk|nék|nánk|ni|nék)(?!\p{L})|foglal|bérel|berel|bérl|berl|apartman|faház|fahaz|(?<!\p{L})ház(?:hoz|akhoz|ak|nál|ban)?(?!\p{L})|(?<!\p{L})szob|éjszak|ejszak|übernacht|ubernacht|(?<!\p{L})wohnen|buch(?:en|ung)|miet|ferienhaus|hütte|(?<!\p{L})haus(?!\p{L})|(?<!\p{L})stay(?:ing)?(?!\p{L})|overnight|book(?:ing|ed)?(?!\p{L})|(?<!\p{L})rent|apartment|cabin|(?<!\p{L})house|nočit|nocit|(?<!\p{L})biva|rezerv|najem|apartma|hišk|hisk/iu;
export const GUEST_FACTS_VERSION='2026-12-26.1';
const O=BUSINESS.operationalRules;
const n=x=>String(x).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const fee26=O.petFeeHufPerPetPerDay,fee27=O.petFeeHufPerPetPerDay2027;
const both=(a,b)=>t=>a.test(t)&&b.test(t);
const TUB=/dézs|dezs|dézsá|dezsa|fürdődézs|badezuber|badefass|hot\s*-?tub|whirlpool|jacuzzi|jakuzzi|kad(?!\p{L})|kadi|kadjo|masažn|masazn/iu;
const NIGHT=/éjszak|ejszak|éjjel|ejjel|este\s+(?:is|lehet)|night|nacht|nachts|noč|noc(?!\p{L})|ponoči|ponoci/iu;
const FISH=/horgász|horgasz|horgászn|pecáz|pecaz|hal(?:az|ász|at\s+fog)|fish|angel|ribol|ribič|ribic|lovi/iu;
const WHEN=/korább|koráb|hamarabb|előbb|elobb|később|kesobb|késő(?!b)|kés[őo]bb|hány\s+ór|hany\s+or|mikor|mettől|mettol|meddig|hánytól|hanytol|early|earlier|late(?:r)?(?!\p{L})|what\s+time|when\s+can|früh|spät|spat|wann|uhrzeit|zgodn|kasn|pozn|kdaj|ob\s+kateri/iu;
const STAYTIME=/érkez|erkez|elfoglal|bejelentkez|beköltöz|check[\s-]*in|check[\s-]*out|kijelentkez|távoz|tavoz|elhagy|kiköltöz|arriv|leav|depart|anreis|abreis|einchecken|auschecken|ankunft|prihod|odhod|prijav|odjav|pridemo|odidemo/iu;

const SHOP=/(?<!\p{L})bolt|üzlet|uzlet|szupermarket|(?<!\p{L})spar(?!\p{L})|penny|bevásárl|bevasarl|élelmiszer|elelmiszer|közért|kozert|supermarket|grocer|(?<!\p{L})shop(?:s|ping)?(?!\p{L})|store(?!\p{L})|einkauf|supermarkt|(?<!\p{L})laden(?!\p{L})|lebensmittel|trgovin|nakup|market(?!\p{L})/iu;
const LOCATION=/elhelyezked|helyezked\p{L}*\s+el(?!\p{L})|fekvés|fekves|sorrend|egymás\s+mellett|egymas\s+mellett|hol\s+(?:van|vannak|található|talalhato|helyezked)\p{L}*\s+(?:a|az)\s+(?:\S+\s+){0,3}?(?:fa)?ház(?:ak)?\s*[?.!]?\s*$|melyik\s+(?:\S+\s+)?(?:fa)?ház\s+(?:van\s+)?(?:mellett|után|elől|elol|első|elso)|location|located|layout|arranged|next\s+to\s+each\s+other|where\s+(?:is|are)\s+the\s+\S*\s*(?:cabin|house)|lage\s+der|anordnung|nebeneinander|wo\s+(?:liegt|liegen|steht|stehen)|razporedit|druga\s+ob\s+drugi|kje\s+(?:je|so|stoji|stojijo)\s+\S*\s*hišk/iu;
const LAKE=/tópart|topart|vízpart|vizpart|lake\s*(?:side|shore)|lakeshore|seeufer|obal|(?:messze|távol|tavol|közel|kozel|hány\s+méter|hany\s+meter|far|close|near|distance|weit|entfern|nah(?:e)?(?!\p{L})|daleč|dalec|blizu|oddaljen)\p{L}*[^.?!]{0,40}(?:(?<!\p{L})t[oó](?:tól|tol|hoz|ra|n|t)?(?!\p{L})|víz|viz(?!\p{L})|lake|(?<!\p{L})see(?!\p{L})|wasser|jezer|vod)|(?:(?<!\p{L})t[oó](?:tól|tol|hoz)?(?!\p{L})|lake|(?<!\p{L})see(?!\p{L})|jezer)[^.?!]{0,40}(?:messze|távol|tavol|közel|kozel|far|close|near|weit|entfern|daleč|dalec|blizu)/iu;
const LANGS0=['hu','de','en','si'];
// A question about one type's place: that type first, then the other groups (owner 2026-12-10).
const LAYOUT_TYPES=[
 ['deluxe',/delux/iu,{hu:'A négy Deluxe faház egymás mellett helyezkedik el.',de:'Die vier Deluxe-Häuser stehen nebeneinander.',en:'The four Deluxe cabins stand next to each other.',si:'Štiri hiške Deluxe stojijo druga ob drugi.'}],
 ['family',/családi|csaladi|family|familien|druž|druz/iu,{hu:'Az öt családi faház egymás mellett helyezkedik el.',de:'Die fünf Familienhäuser stehen nebeneinander.',en:'The five Family cabins stand next to each other.',si:'Pet družinskih hišk stoji druga ob drugi.'}],
 ['split',/osztott|split|geteilt|deljen/iu,{hu:'A négy osztott faház egymás mellett helyezkedik el.',de:'Die vier geteilten Häuser stehen nebeneinander.',en:'The four split houses stand next to each other.',si:'Štiri deljene hiške stojijo druga ob drugi.'}],
 ['vip',/(?<!\p{L})vip(?!\p{L})/iu,{hu:'A VIP faház a sor legelső faháza, mellette kezdődnek a családi faházak.',de:'Das VIP-Haus ist das erste Haus der Reihe, daneben beginnen die Familienhäuser.',en:'The VIP cabin is the first in the row; the Family cabins start next to it.',si:'Hiška VIP je prva v vrsti, ob njej se začnejo družinske hiške.'}]];
const LAYOUT_REST={
 deluxe:{hu:'A családi faházak és az osztott faházak is egymás mellett vannak.',de:'Auch die Familienhäuser und die geteilten Häuser stehen jeweils nebeneinander.',en:'The Family cabins and the split houses also stand side by side.',si:'Tudi družinske in deljene hiške stojijo druga ob drugi.'},
 family:{hu:'A Deluxe faházak és az osztott faházak is egymás mellett vannak.',de:'Auch die Deluxe-Häuser und die geteilten Häuser stehen jeweils nebeneinander.',en:'The Deluxe cabins and the split houses also stand side by side.',si:'Tudi hiške Deluxe in deljene hiške stojijo druga ob drugi.'},
 split:{hu:'A családi faházak és a Deluxe faházak is egymás mellett vannak.',de:'Auch die Familienhäuser und die Deluxe-Häuser stehen jeweils nebeneinander.',en:'The Family cabins and the Deluxe cabins also stand side by side.',si:'Tudi družinske hiške in hiške Deluxe stojijo druga ob drugi.'},
 vip:{hu:'A családi, az osztott és a Deluxe faházak csoportonként egymás mellett vannak.',de:'Die Familien-, geteilten und Deluxe-Häuser stehen jeweils gruppenweise nebeneinander.',en:'The Family, split and Deluxe cabins stand side by side in their groups.',si:'Družinske, deljene in hiške Deluxe stojijo po skupinah druga ob drugi.'}};
const SMALL=/különálló|kulonallo|két\s*fős\s*ház|ket\s*fos\s*haz|kétszemélyes\s*(?:fa)?ház|separate\s+(?:cabin|house)|separates?\s+haus|samostojn/iu;
const CAMPING=/kemping|camping|campen|kamp(?:ing|iran|u|a)?(?!\p{L})|campsite|campground|sátor|sator|sátr|satr|lakókocsi|lakokocsi|lakóautó|lakoauto|wohnmobil|wohnwagen|zelt|caravan|motorhome|\btent\b|šotor|sotor|avtodom|prikolic/iu;
const CAMP_PRICE=/mennyi|mennyibe|(?<!\p{L})ár(?:a|at|ak|ai|ok)?(?!\p{L})|(?<!\p{L})ar(?:a|ak|ai)?(?!\p{L})|díj|dij|kerül|kerul|price|cost|how\s+much|fee|preis|kost|gebühr|cena|cene|koliko|stane/iu;
const C27=TARIFF_2027.camping,ci=C27.perItemDay;
const BOOKING_WISH=/szeretn|foglal|kérn|kérünk|kerunk|book|buchen|reserv|rezerv/iu;
const NOT_STAYING=/nem\s+(?:vagyok\s+|vagyunk\s+)?(?:szállóvend|szallovend|lak|száll|szall)|nem\s+(?:akarok|akarunk|szeretnék|szeretnénk)\s+(?:\p{L}+\s+)?(?:foglal|bérel|megszáll)|kein\s+(?:übernachtungs)?gast|nicht\s+(?:übernacht|wohn)|not\s+(?:staying|an?\s+overnight)|ne\s+(?:bivam|bivamo|nočim)/iu;
export const GUEST_FACTS=Object.freeze([
 {id:'wifi',approved:'owner 2026-11-29 (#9 7253709816; 11-28, 11-18)',
  ask:/wi-?\s?fi|wlan|internet|(?<!\p{L})net(?:et|en)?(?!\p{L})|vájfáj|vajfaj|vifi|wireless|térerő\s+.*net/iu,
  text:{hu:'Központi Wi-Fi van, normál sebességgel.',de:'Es gibt zentrales WLAN mit normaler Geschwindigkeit.',en:'There is central Wi-Fi with normal speed.',si:'Na voljo je centralni Wi-Fi z običajno hitrostjo.'}},
 {id:'airConditioning',approved:'owner 2026-11-29 (#9 7253709816; 11-28, 11-18)',
  ask:/klím|klima(?!t)|légkond|legkond|légkondi|air[\s-]*con|a\/c|klimaanlage|klimatisier|klimatsk|klimo|(?<!\p{L})ac(?!\p{L})|hűvös\s+(?:a\s+)?ház|meleg\s+(?:lesz\s+)?(?:a\s+)?(?:házban|szobában)/iu,
  text:{hu:'Van klíma.',de:'Es gibt eine Klimaanlage.',en:'There is air conditioning.',si:'Na voljo je klimatska naprava.'}},
 {id:'cabinHeating',approved:'owner 2026-12-23: heating with the air conditioning plus built-in electric heating panels',
  // Cabin heating, not the hot tub (heating words with the hot tub → firewood); fuel/firewood words stay with firewood.
  ask:t=>!TUB.test(t)&&!/tűzif|tuzif|tüzel|tuzel|fűtőanyag|futoanyag|brennholz|firewood|fuel|drva/iu.test(t)&&/fűt|fut[eé]s|futheto|futeni|fűtőtest|radiátor|radiator|hideg\p{L}*[^.?!]*(?:ház|haz|szob|faház)|(?:ház|haz|szob)\p{L}*[^.?!]*hideg|(?<!\p{L})heat(?:ing|ed|er)?(?!\p{L})|heiz|beheizt|warm\s+im\s+winter|ogrev|ogrevan|grelec|grelnik|kurjav/iu.test(t),
  text:{hu:'A faházakban klímával lehet fűteni, és beépített elektromos fűtőpanelek is vannak.',
   de:'Die Häuser lassen sich mit der Klimaanlage heizen, außerdem gibt es eingebaute elektrische Heizpaneele.',
   en:'The cabins can be heated with the air conditioning, and there are built-in electric heating panels as well.',
   si:'Hiške se lahko ogrevajo s klimatsko napravo, na voljo pa so tudi vgrajeni električni grelni paneli.'}},
 {id:'noSwimming',approved:'owner 2026-12-23: swimming in the lake is forbidden',
  // Bathing/swimming in the lake (not the bathroom, not the hot tub, not swimwear for the tub).
  ask:t=>!TUB.test(t)&&!/fürdőszob|furdoszob|bathroom|badezimmer|kopalnic|medenc|pool|schwimmbad|hallenbad|bazen/iu.test(t)&&(/(?<!\p{L})(?:fürd|furd)(?:eni|eni|ik|ünk|unk|hetünk|hetunk|hetnek|het|ő|o)?\p{L}*(?!\p{L})[^.?!]*(?:tó|to(?!\p{L})|víz|viz)|(?:tó|tav|víz|viz)\p{L}*[^.?!]*(?:fürd|furd)|(?<!\p{L})(?:úsz|usz)(?:ni|hat|ás|as|kál|kal)\p{L}*|strand|vízbe|vizbe|swim(?!\s*(?:suit|wear))|bathe|bathing|(?<!\p{L})baden(?!\p{L})|schwimm|im\s+see\s+bad|kopa(?:mo|ti|nje|ti\s)|kopanj|plava/iu.test(t)),
  text:{hu:'A tóban fürdeni tilos.',de:'Baden im See ist verboten.',en:'Swimming in the lake is not allowed.',si:'Kopanje v jezeru je prepovedano.'}},
 {id:'supermarket',approved:'owner 2026-11-28 (#9 7246381404)',
  // Owner's call 2026-12-08: „milyen horgászjegyeket lehet vásárolni?” got the SPAR line – „vásárolni” means a shop only
  // when no ticket or pass is named.
  ask:t=>/(?:vásárol|vasarol)\p{L}*/iu.test(t)&&!/jegy|bérlet|berlet|ticket|karte|dovolilnic/iu.test(t)||SHOP.test(t),
  text:{hu:'A horgásztótól 1 km-en belül SPAR szupermarket található.',de:'Weniger als 1 km vom Angelsee entfernt gibt es einen SPAR-Supermarkt.',
   en:'There is a SPAR supermarket within 1 km of the fishing lake.',si:'Manj kot 1 km od ribnika je supermarket SPAR.'}},
 {id:'buffet',approved:'owner 2026-11-28 (#9 7246381404); owner 2026-11-29: „büfé és étterem … lehet akár büfének mondani, vagy étteremnek is” – one place',
  ask:/büfé|bufé|bufe(?!\p{L})|étterem|etterem|vendéglő|vendeglo|meleg\s*étel|meleg\s*etel|melegkonyh|hol\s+(?:lehet\s+)?(?:enni|ebédelni|vacsorázni)|ennivaló|kaja|étkezni\s+(?:helyben|a\s+területen)|restaurant|snack\s*bar|buffet|hot\s+(?:food|meals?)|where\s+(?:can\s+we\s+|to\s+)?eat|imbiss|gaststätte|warme\s+küche|warmes\s+essen|restavracij|(?<!\p{L})bife|topl\p{L}*\s+(?:hran|obrok|kuhinj)/iu,
  text:{hu:'Áprilistól októberig a horgásztó területén melegkonyhás büfé-étterem működik.',de:'Von April bis Oktober gibt es auf dem Gelände des Angelsees ein Imbiss-Restaurant mit warmer Küche.',
   en:'From April to October a snack bar and restaurant serving hot food operates on the fishing lake grounds.',si:'Od aprila do oktobra na območju ribnika deluje bife-restavracija s toplo kuhinjo.'}},
 {id:'firewood',approved:'owner 2026-11-29 (#9 7253709816); owner 2026-12-23: any firewood/fuel/heating question → yes, free with the hot tub',
  // Owner 2026-12-23: „van-e tűzifa”, „fűtőanyag”, „mivel tudunk fűteni / tüzelni a dézsához” and the like: yes, free.
  // Heating words count only with the hot tub: „Van fűtés a faházban?” is about the cabin, not firewood.
  // Call 12-26: the phone transcript heard „Hogyan tudjuk fűteni a dézsát?” as „…szúrni a dézsát?” – with the tub it counts.
  ask:t=>/tűzif|tuzif|fűzif|fuzif|tüzel|tuzel|fűtőanyag|futoanyag|tüzelőanyag|fűtőfa|brennholz|heizmaterial|firewood|(?<!\p{L})fuel(?!\p{L})|drva|kurjav/iu.test(t)||(TUB.test(t)&&/fűt|fut[eé]s|futeni|melegít|melegit|gyújt|gyujt|(?<!\p{L})sz[uú]r(?:ni|juk|ják|ja)(?!\p{L})|heiz|heat|(?<!\p{L})wood(?!\p{L})|(?<!\p{L})holz(?!\p{L})|ogrev|kuri/iu.test(t))||(/(?<!\p{L})f[aá](?:t|val|ja)?(?!\p{L})/iu.test(t)&&(TUB.test(t)||/kell|vinn|hozn|hozz|kap(?:unk|ok)|van|biztosít|biztosit|fizet|vásárol|vasarol|megvenni/iu.test(t))),
  text:{hu:'Igen, tűzifa van: a dézsához ingyenesen jár, nem kell hozni vagy megvásárolni. A tűzrakóhelyhez is biztosítunk tűzifát.',
   de:'Ja, Brennholz gibt es: Für den Badezuber ist es kostenlos inbegriffen, Sie müssen es weder mitbringen noch kaufen. Auch für die Feuerstelle stellen wir Brennholz bereit.',
   en:'Yes, there is firewood: it comes free with the hot tub, you do not need to bring or buy any. We also provide firewood for the fire pit.',
   si:'Da, drva so na voljo: za kad so brezplačna, ni jih treba prinesti ali kupiti. Drva zagotovimo tudi za ognjišče.'}},
 {id:'hotTubExtras',approved:'owner 2026-11-29 (#9 7253709816)',
  ask:both(TUB,/törölköz|torolkoz|fürdőruh|furdoruh|köntös|kaució|kaucio|letét|letet|óvadék|towel|swim\s*(?:suit|wear)|bathrobe|security\s+deposit|deposit|handt[uü]ch|badetuch|bademantel|kaution|brisač|brisac|kopalk|varščin|varscin|kavcij/iu),
  text:{hu:'Fürdőruhát és törölközőt a dézsához külön nem adunk. Kaució nincs.',
   de:'Badekleidung und Handtücher für den Badezuber stellen wir nicht extra bereit. Eine Kaution gibt es nicht.',
   en:'Swimwear and towels for the hot tub are not provided separately. There is no security deposit.',
   si:'Najem masažne kadi vključuje drva. Kopalk in brisač za kad posebej ne zagotavljamo. Varščine ni.'}},
 {id:'towelsLinen',approved:'owner 2026-11-29 (#9 7253709816; 11-18)',
  ask:/törölköz|torolkoz|ágynemű|agynemu|ágyhuzat|agyhuzat|huzat|lepedő|lepedo|párnahuzat|towel|bed\s*linen|bedding|sheets|handt[uü]ch|bettwäsche|bettwasche|bettzeug|brisač|brisac|posteljnin|rjuh/iu,
  text:{hu:'A szálláshoz törölköző és huzatos ágynemű jár.',de:'Zur Unterkunft gehören Handtücher und bezogene Bettwäsche.',
   en:'Towels and bed linen with covers are provided with the accommodation.',si:'K nastanitvi spadajo brisače in posteljnina s prevlekami.'}},
 {id:'quietHours',approved:'owner 2026-11-29 (#9 7253709816)',
  ask:/csend|csönd|zen[eé]|zenél|zenel|hangfal|hangos|(?<!\p{L})zaj|buli|bulizn|parti(?!\p{L})|mulat|quiet|noise|noisy|music|speaker|party|loud|ruhe|lärm|larm|musik|laut(?!\p{L})|feier|hrup|glasb|tišin|tisin|zabav|nočni\s+mir|nocni\s+mir/iu,
  text:{hu:'Kötelező csendes pihenő nincs; napközben szólhat zene, 22 óra után kérjük, mérsékelt hangerővel.',
   de:'Es gibt keine vorgeschriebene Ruhezeit; tagsüber ist Musik erlaubt, nach 22 Uhr bitten wir um gedämpfte Lautstärke.',
   en:'There are no mandatory quiet hours; music is allowed during the day, after 10 pm please keep the volume moderate.',
   si:'Obveznega časa za počitek ni; čez dan je glasba dovoljena, po 22. uri prosimo za zmerno glasnost.'}},
 {id:'fireCooking',approved:'owner 2026-11-29 (#9 7253709816) – grill grate: not every house, details OPEN (no promise)',
  ask:t=>/bogrács|bogracs|sütöget|sutoget|szalonn|tűzrak|tuzrak|tábortűz|tabortuz|(?<!\p{L})tüzet|(?<!\p{L})tuzet|grill|kesselgulasch|kessel|lagerfeuer|feuerstelle|grillen|campfire|fire\s*pit|bonfire|bbq|barbecue|cauldron|kotliček|kotlicek|kotličk|kotlick|ognjišč|ognjisc|taborn|(?<!\p{L})[žz]ar(?:imo|iti|ite|jenje|enje|u|a)?(?!\p{L})|zar(?!\p{L})|piknik/iu.test(t),
  text:{hu:'Bográcsozni és sütögetni a házak melletti kijelölt tűzrakóhelyen lehet. Tűzifát biztosítunk, nem kell megvásárolni; saját fát is lehet hozni, de nem javasoljuk. Grillrács nem minden háznál van; ha szükséges, kérjük, jelezze előre, munkatársunk pontosítja.',
   de:'Kesselgulasch kochen und grillen kann man an der ausgewiesenen Feuerstelle neben den Häusern. Brennholz stellen wir bereit, es muss nicht gekauft werden; eigenes Holz darf mitgebracht werden, wir empfehlen es aber nicht. Einen Grillrost gibt es nicht bei jedem Haus; bitte melden Sie es vorher, unser Team klärt das.',
   en:'You can cook in a cauldron and barbecue at the designated fire pit next to the houses. Firewood is provided, you do not need to buy it; you may bring your own wood, but we do not recommend it. Not every house has a grill grate; if you need one, please let us know in advance and our team will check.',
   si:'Kuhanje v kotličku in peka na žaru sta mogoča na označenem ognjišču ob hiškah. Drva zagotovimo, ni jih treba kupiti; lastna drva lahko prinesete, vendar tega ne priporočamo. Rešetke za žar nima vsaka hiška; če jo potrebujete, nam to sporočite vnaprej, naša ekipa bo preverila.'}},
 {id:'kitchen',approved:'owner 2026-11-29 (#9 7253709816; 11-18)',
  ask:t=>!/(?:warm\p{L}*\s+küche|melegkonyh|topl\p{L}*\s+kuhinj|hot\s+food)/iu.test(t)&&/konyh|hűtő|huto(?!\p{L})|hűtőszekr|mikró|mikro|főzőlap|fozolap|tűzhely|tuzhely|(?<!\p{L})sütő|(?<!\p{L})suto(?!\p{L})|kávé|kave(?!\p{L})|kávéfőz|vízforral|vizforral|teafőz|főzni|fozni|főzés|mosogatószer|mosogatoszer|szivacs|konyharuh|edény|edeny|(?<!\p{L})kitchen|fridge|refrigerator|microwave|(?<!\p{L})stove|(?<!\p{L})hob(?!\p{L})|(?<!\p{L})oven(?!\p{L})|coffee|kettle|(?<!\p{L})cook|dish\s*soap|sponge|tea\s*towel|küche|kuche|kühlschrank|mikrowelle|herd(?!\p{L})|backofen|kaffee|wasserkocher|kochen|spülmittel|kuhinj|hladilnik|mikrovalov|štedil|stedil|pečic|pecic|kavo|kava(?!\p{L})|grelnik|kuhati|detergent/iu.test(t),
  text:{hu:'Hűtő, mikrohullámú sütő, főzőlap és sütő van; kávéfőző és vízforraló nincs, vizet a főzőlapon vagy a mikróban lehet megfelelő edényben melegíteni. Mosogatószer, szivacs és konyharuha van.',
   de:'Es gibt Kühlschrank, Mikrowelle, Kochfeld und Backofen; Kaffeemaschine und Wasserkocher gibt es nicht, Wasser kann im passenden Gefäß auf dem Kochfeld oder in der Mikrowelle erhitzt werden. Spülmittel, Schwamm und Geschirrtuch sind vorhanden.',
   en:'There is a fridge, a microwave, a hob and an oven; there is no coffee maker or kettle, water can be heated in a suitable pot on the hob or in the microwave. Washing-up liquid, a sponge and a tea towel are provided.',
   si:'Na voljo so hladilnik, mikrovalovna pečica, kuhalna plošča in pečica; aparata za kavo in grelnika vode ni, vodo lahko segrejete v primerni posodi na kuhalni plošči ali v mikrovalovni pečici. Detergent, goba in kuhinjska krpa so na voljo.'}},
 {id:'appliancesLaundry',approved:'owner 2026-11-29 (#9 7253709816) – laundry fee unknown; 2026-12-03 (#9 7362405568): washing machine and dishwasher in the VIP cabin',
  ask:/hajszárít|hajszarit|hajszáritó|föhn|fohn|mosogatógép|mosogatogep|vasal|mosógép|mosogep|mosni|mosás|mosas|mosod|hair\s*dry|dishwasher|(?<!\p{L})iron(?:ing)?(?!\p{L})|washing\s*machine|laundry|haartrockner|geschirrspül|geschirrspul|bügel|bugel|waschmaschine|wäsche\s+waschen|sušilnik|susilnik|pomivaln|likaln|pralni|pranje|perilo/iu,
  text:{hu:'Hajszárító, vasaló és vasalódeszka nincs. Mosógép és mosogatógép csak a VIP faházban van, a többi házban nincs; egyedi kérésre a saját mosodánkban mosni tudunk.',
   de:'Föhn, Bügeleisen und Bügelbrett gibt es nicht. Waschmaschine und Geschirrspüler gibt es nur im VIP-Haus, in den anderen Häusern nicht; auf besonderen Wunsch können wir in unserer eigenen Wäscherei waschen.',
   en:'There is no hair dryer, iron or ironing board. Only the VIP cabin has a washing machine and a dishwasher, the other houses do not; on special request we can do laundry in our own laundry room.',
   si:'Sušilnika za lase, likalnika in likalne deske ni. Pralni in pomivalni stroj ima le hiška VIP, druge hiške ne; na posebno željo lahko operemo v naši pralnici.'}},
 // Owner 2026-12-26 (call 13:39): a parking question without a stay (angler, walker, buffet guest) gets only the
 // central car park; the per-house car numbers only when the caller stays with us (says so, or the conversation is a
 // booking: ctx.staying from the chat/phone session).
 {id:'parkingVisitor',approved:'owner 2026-12-26: not staying → central car park right by the lake entrance, free; only staying guests drive in',
  ask:(t,ctx={})=>PARKING.test(t)&&!ctx.staying&&(!STAYING.test(t)||NOT_STAYING.test(t)),
  text:{hu:'Autóval csak a szállóvendégek hajthatnak be a tó területére. Mindenki más – aki horgászni, sétálni vagy a büfébe jön – a központi parkolóban parkol, közvetlenül a tó bejárata mellett; a parkolás ingyenes.',
   de:'Mit dem Auto dürfen nur Übernachtungsgäste auf das Seegelände fahren. Alle anderen – zum Angeln, Spazieren oder zum Imbiss – parken auf dem zentralen Parkplatz direkt neben dem Eingang zum See; das Parken ist kostenlos.',
   en:'Only overnight guests may drive onto the lake grounds. Everyone else – anglers, walkers or visitors to the buffet – parks in the central car park right next to the lake entrance; parking is free.',
   si:'Z avtom smejo na območje jezera le nočitveni gostje. Vsi drugi – ribiči, sprehajalci ali obiskovalci bifeja – parkirajo na osrednjem parkirišču tik ob vhodu k jezeru; parkiranje je brezplačno.'}},
 {id:'parking',approved:'owner 2026-11-29 (#9 7253709816); central car park by the entrance, only staying guests drive in, central car park free: owner 2026-12-23',
  ask:(t,ctx={})=>PARKING.test(t)&&(Boolean(ctx.staying)||STAYING.test(t)&&!NOT_STAYING.test(t)),
  text:{hu:'Szállóvendégeknek ingyenes parkolás: az osztott házak 2 fős apartmanjaihoz 1-1 autó, a 4 fős apartmanhoz 2 autó, minden más házhoz 3 autó. Autóval csak a szállóvendégek hajthatnak be a tó területére. Aki nem lakik nálunk – horgászni, a büfébe vagy sétálni jön –, a tó bejárata melletti központi parkolóban hagyja az autóját; ez is ingyenes.',
   de:'Kostenloses Parken für Übernachtungsgäste: für die 2-Personen-Apartments der geteilten Häuser je 1 Auto, für das 4-Personen-Apartment 2 Autos, sonst 3 Autos pro Haus. Mit dem Auto dürfen nur Übernachtungsgäste auf das Seegelände fahren. Wer nicht bei uns wohnt – zum Angeln, zum Imbiss oder zum Spazieren –, parkt auf dem zentralen Parkplatz neben dem Eingang zum See; auch dieser ist kostenlos.',
   en:'Free parking for overnight guests: 1 car each for the 2-person apartments of the split houses, 2 cars for the 4-person apartment, and 3 cars for each of the other houses. Only overnight guests may drive onto the lake grounds. Anyone not staying with us – anglers, visitors to the buffet or walkers – parks in the central car park next to the lake entrance, which is also free.',
   si:'Brezplačno parkiranje za nočitvene goste: za 2-osebna apartmaja v deljenih hiškah po 1 avto, za 4-osebni apartma 2 avta, za ostale hiške pa po 3 avte. Z avtom smejo na območje jezera le nočitveni gostje. Kdor ne biva pri nas – ribiči, obiskovalci bifeja ali sprehajalci –, parkira na osrednjem parkirišču ob vhodu k jezeru, ki je prav tako brezplačno.'}},
 {id:'evCharging',approved:'owner 2026-11-29 (#9 7253709816) – no other charging promised',
  ask:/töltő|tolto(?!\p{L})|tölteni|tolteni|elektromos\s*autó|elektromos\s*auto|villanyautó|villanyauto|e-?autó|e-?auto(?!m)|\bev(?!\p{L})|electric\s*(?:car|vehicle)|charg(?:er|ing)|ladestation|ladesäule|wallbox|elektroauto|e-?auto|polnil|električn\p{L}*\s+(?:avt|vozil)/iu,
  text:{hu:'Elektromos autók töltésére külön töltő nincs.',de:'Eine Ladestation für Elektroautos gibt es nicht.',en:'There is no dedicated charger for electric cars.',si:'Posebne polnilnice za električne avtomobile ni.'}},
 {id:'bikes',approved:'owner 2026-11-29 (#9 7253709816)',
  ask:/bicikl|kerékpár|kerekpar|bringa|bicaj|(?<!\p{L})bike|bicycle|cycling|fahrrad|fahrräd|radverleih|(?<!\p{L})kolo(?!\p{L})|kolesa|kolesar/iu,
  text:{hu:'Kerékpárkölcsönzés nincs.',de:'Einen Fahrradverleih gibt es nicht.',en:'There is no bicycle rental.',si:'Izposoje koles ni.'}},
 {id:'nightFishing',approved:'owner 2026-11-29: „nincs éjszakai jegy, 12 órás jegy van, de a faházvendégek csak 24 órásat vehetnek … éjszaka lehet horgászni, akik faházat bérelnek”',
  ask:both(NIGHT,FISH),
  text:{hu:'Horgászjegy helyben vásárolható. Külön éjszakai jegy nincs: a faházvendégek 24 órás jegyet váltanak (12 órásat nem), és ezzel éjszaka is horgászhatnak.',
   de:'Angelkarten sind vor Ort erhältlich. Eine eigene Nachtkarte gibt es nicht: Hausgäste lösen die 24-Stunden-Karte (keine 12-Stunden-Karte) und dürfen damit auch nachts angeln.',
   en:'Fishing tickets can be bought on site. There is no separate night ticket: cabin guests buy the 24-hour ticket (not the 12-hour one), and with it they can also fish at night.',
   si:'Ribolovne karte lahko kupite na kraju samem. Posebne nočne karte ni: gostje hišk kupijo 24-urno karto (12-urne ne), s katero lahko lovijo tudi ponoči.'}},
 {id:'arrivalDeparture',approved:'owner 2026-11-29 (#9 7253709816); times from business-config',
  ask:both(WHEN,STAYTIME),
  text:{hu:`Érkezés ${O.checkinFrom}-tól, korábbi érkezés egyedi kérésre lehetséges; távozás ${O.checkoutBy}-ig, későbbi távozás egyedi elbírálással.`,
   de:`Anreise ab ${O.checkinFrom} Uhr, eine frühere Anreise ist auf besonderen Wunsch möglich; Abreise bis ${O.checkoutBy} Uhr, eine spätere Abreise nach individueller Absprache.`,
   en:`Arrival from ${O.checkinFrom}, earlier arrival is possible on special request; departure by ${O.checkoutBy}, later departure by individual arrangement.`,
   si:`Prihod od ${O.checkinFrom.replace(':','.')}, zgodnejši prihod je mogoč na posebno željo; odhod do ${O.checkoutBy.replace(':','.')}, kasnejši odhod po individualnem dogovoru.`}},
 // Owner 2026-12-10 (Claude-munkamenet): „A portaszolgálatot, recepciót is ismerje föl … 24 órás recepció” (the phone
 // answer to „Portaszolgálat van?” repeated the arrival times).
 {id:'reception',approved:'owner 2026-12-10 (Claude session); reception24h from business-config',
  ask:/recepci|(?<!\p{L})port[aá](?:s|szolg|n|t|hoz)?\p{L}*|ügyelet|ugyelet|reception|front\s*desk|rezeption|empfang|recepcij|portier/iu,
  text:{hu:'Igen, 24 órás recepció van.',de:'Die Rezeption ist rund um die Uhr besetzt.',en:'The reception is open 24 hours a day.',si:'Recepcija je odprta 24 ur na dan.'}},
 // Owner 2026-12-10: the order of the cabins (first the VIP, then 5 Family, 4 split houses, 4 Deluxe – 14 side by side;
 // the 15th, the separate 2-person cabin, stands apart). A question about one type: that type's group (and the others'
 // groups); with a lake word too (owner's call 12-13: „Hol helyezkednek el a tóparton a Deluxe faházak?”). No promise that two booked cabins will be next to each other (that needs the unit check, AGENTS.md).
 ...LAYOUT_TYPES.map(([key,re,lead])=>({id:'layout_'+key,approved:'owner 2026-12-10 (Claude session)',
  ask:t=>LOCATION.test(t)&&!BOOKING_WISH.test(t)&&!SMALL.test(t)&&re.test(t)&&LAYOUT_TYPES.find(([,r])=>r.test(t))[0]===key,
  text:Object.fromEntries(LANGS0.map(l=>[l,lead[l]+' '+LAYOUT_REST[key][l]]))})),
 {id:'layout',approved:'owner 2026-12-10 (Claude session)',
  ask:t=>LOCATION.test(t)&&!BOOKING_WISH.test(t)&&!LAKE.test(t)&&!LAYOUT_TYPES.some(([,re])=>re.test(t))&&!SMALL.test(t),
  text:{hu:'A legelső faház a VIP faház, utána öt családi faház, majd négy osztott faház, végül négy Deluxe faház következik, mind egymás mellett; ez tizennégy faház egy sorban. A tizenötödik, a különálló két fős ház a többi faháztól külön, körülbelül kétszáz méterre áll.',
   de:'Das erste Haus ist das VIP-Haus, danach folgen fünf Familienhäuser, vier geteilte Häuser und zuletzt vier Deluxe-Häuser, alle nebeneinander – vierzehn Häuser in einer Reihe. Das fünfzehnte, das separate Haus für 2, steht etwa zweihundert Meter abseits.',
   en:'The first cabin is the VIP cabin, then come five Family cabins, four split houses and finally four Deluxe cabins, all side by side – fourteen cabins in a row. The fifteenth, the separate cabin for 2, stands about two hundred metres away from the others.',
   si:'Prva je hiška VIP, nato sledijo pet družinskih hišk, štiri deljene hiške in na koncu štiri hiške Deluxe, vse druga ob drugi – štirinajst hišk v vrsti. Petnajsta, samostojna hiška za 2, stoji približno dvesto metrov stran od drugih.'}},
 {id:'smallLocation',approved:'owner 2026-12-10 (Claude session): about 200 m from the other cabins',
  ask:t=>LOCATION.test(t)&&!LAKE.test(t)&&SMALL.test(t)&&!BOOKING_WISH.test(t),
  text:{hu:'A különálló két fős ház a többi faháztól külön, körülbelül kétszáz méterre áll.',de:'Das separate Haus für 2 steht etwa zweihundert Meter abseits der anderen Häuser.',
   en:'The separate cabin for 2 stands about two hundred metres away from the other cabins.',si:'Samostojna hiška za 2 stoji približno dvesto metrov stran od drugih hišk.'}},
 {id:'smallLake',approved:'owner 2026-12-10 (Claude session): „A tótól távolsága kb. 50 méter.”',
  ask:t=>LAKE.test(t)&&SMALL.test(t),
  text:{hu:'A különálló két fős ház a tótól körülbelül ötven méterre van, a többi faháztól pedig körülbelül kétszáz méterre.',
   de:'Das separate Haus für 2 liegt etwa fünfzig Meter vom See und etwa zweihundert Meter von den anderen Häusern entfernt.',
   en:'The separate cabin for 2 is about fifty metres from the lake and about two hundred metres from the other cabins.',
   si:'Samostojna hiška za 2 je približno petdeset metrov od jezera in približno dvesto metrov od drugih hišk.'}},
 // Owner 2026-12-10: „2026-ban már nincsen kemping … kempingünk csak 2027-től van” (no 2026 prices needed); the
 // campsite facts dictated the same day. No camping prices are said; the dog fee is the cabins' 2027 fee (owner 2026-12-10).
 {id:'camping',approved:'owner 2026-12-10 (Claude session): from 2027, March–November, 24 h, opposite the cabins across the lake, ~10 m from the shore, electricity, water, separate washroom and shower, dogs and motorhomes welcome',
  ask:t=>CAMPING.test(t)&&!CAMP_PRICE.test(t),
  text:{hu:`Kempingünk 2027-től lesz, márciustól novemberig, éjjel-nappal nyitva. A faházakkal szemben, a tó túloldalán, a tóparttól körülbelül tíz méterre található. Van áram és víz, a kemping vendégeinek külön mosdó és zuhanyzó van. Lakóautóval is lehet jönni, kutyát is lehet hozni, állatonként és naponta ${n(fee27)} forintért, ugyanúgy, mint a faházakba. 2026-ban nincs kemping. Ha kéri, elmondom a díjakat.`,
   de:`Unseren Campingplatz gibt es ab 2027, geöffnet von März bis November rund um die Uhr. Er liegt gegenüber den Häusern auf der anderen Seite des Sees, etwa zehn Meter vom Ufer. Es gibt Strom und Wasser sowie eigene Waschräume und Duschen für die Campinggäste. Wohnmobile sind willkommen, Hunde dürfen mitkommen (${n(fee27).replace(' ','.')} Ft pro Tier und Tag, wie in den Häusern). 2026 gibt es keinen Campingplatz. Die Preise nenne ich gern.`,
   en:`Our campsite opens from 2027, from March to November, open 24 hours a day. It is opposite the cabins, on the other side of the lake, about ten metres from the shore. There is electricity and water, and separate washrooms and showers for campers. Motorhomes are welcome and dogs are allowed (${n(fee27).replace(' ',',')} HUF per pet per day, as in the cabins). There is no campsite in 2026. I can tell you the fees.`,
   si:`Kamp bomo imeli od leta 2027, odprt od marca do novembra, 24 ur na dan. Leži nasproti hišk, na drugi strani jezera, približno deset metrov od obale. Na voljo sta elektrika in voda ter ločene umivalnice in prhe za goste kampa. Avtodomi so dobrodošli, psi so dovoljeni (${n(fee27).replace(' ','.')} Ft na žival na dan, kot v hiškah). V letu 2026 kampa ni. Cene vam rad povem.`}},
 // Owner 2026-12-10: „ha kempingről kérdeznek, akkor az alapdíjakat igen” – the 2027 base fees (price list 2026-09-30).
 {id:'campingPrices',approved:'owner 2026-12-10 (Claude session); fees: TARIFF_2027.camping (Rezidencia 96 Kft., 2026-09-30)',
  ask:t=>CAMPING.test(t)&&CAMP_PRICE.test(t),
  text:{hu:`A kemping alapdíjai 2027-ben, naponta: személyenként ${n(C27.perPersonDay)} Ft; sátor, lakókocsi, autó vagy motor ${n(ci.tent)} Ft; lakóautó ${n(ci.motorhome)} Ft; áram ${n(ci.electricity)} Ft; kutya ${n(fee27)} Ft. Az idegenforgalmi adó nincs benne.`,
   de:`Grundpreise des Campingplatzes 2027 pro Tag: ${n(C27.perPersonDay).replace(' ','.')} Ft pro Person; Zelt, Wohnwagen, Auto oder Motorrad ${n(ci.tent).replace(' ','.')} Ft; Wohnmobil ${n(ci.motorhome).replace(' ','.')} Ft; Strom ${n(ci.electricity).replace(' ','.')} Ft; Hund ${n(fee27).replace(' ','.')} Ft. Die Kurtaxe ist nicht enthalten.`,
   en:`Campsite base fees in 2027, per day: ${n(C27.perPersonDay).replace(' ',',')} HUF per person; tent, caravan, car or motorbike ${n(ci.tent).replace(' ',',')} HUF; motorhome ${n(ci.motorhome).replace(' ',',')} HUF; electricity ${n(ci.electricity).replace(' ',',')} HUF; dog ${n(fee27).replace(' ',',')} HUF. The tourist tax is not included.`,
   si:`Osnovne cene kampa v letu 2027 na dan: ${n(C27.perPersonDay).replace(' ','.')} Ft na osebo; šotor, počitniška prikolica, avto ali motor ${n(ci.tent).replace(' ','.')} Ft; avtodom ${n(ci.motorhome).replace(' ','.')} Ft; elektrika ${n(ci.electricity).replace(' ','.')} Ft; pes ${n(fee27).replace(' ','.')} Ft. Turistična taksa ni vključena.`}},
 // Owner 2026-12-10: „a ház közvetlenül a tóparton van, egy sétáló út választja el a tóparttól” – every distance question.
 {id:'lakeDistance',approved:'owner 2026-12-10 (Claude session)',
  ask:t=>LAKE.test(t)&&!SMALL.test(t),
  text:{hu:'A faházak közvetlenül a tóparton vannak, csak egy sétálóút választja el őket a tóparttól.',de:'Die Häuser liegen direkt am Seeufer, nur ein Spazierweg trennt sie vom Ufer.',
   en:'The cabins are right on the lakeshore; only a footpath separates them from the shore.',si:'Hiške stojijo neposredno ob obali jezera, od obale jih loči le sprehajalna pot.'}},
 {id:'pets',approved:'owner 2026-11-29 (#9 7253709816): fee 2026 / 2027 confirmed; fees from business-config',
  // Not when the guest says no pet comes („we will not bring a dog”, „ohne Hund”, „brez psa”, „kutya nélkül”).
  ask:t=>!/(?:(?:mégsem|megsem|nem|not|won'?t|will\s+not|without|no|ohne|kein\p{L}*|brez|ne\s+bomo)\s+(?:\p{L}+\s+){0,3}(?:kuty|háziállat|állat|dog|pet|hund|haustier|tier|ps[ao]?|pes|mačk|žival))|(?:kuty\p{L}*|állat\p{L}*|háziállat\p{L}*)\s+nélkül/iu.test(t)&&/kuty|kutyá|háziállat|haziallat|kisállat|kisallat|állat(?:ot|tal|unk)|allat(?:ot|tal|unk)|macsk|cic[aá]|négylábú|negylabu|ebet|(?<!\p{L})pets?(?!\p{L})|(?<!\p{L})dogs?(?!\p{L})|(?<!\p{L})cats?(?!\p{L})|hund|katze|haustier|(?<!\p{L})tier(?!\p{L})|(?<!\p{L})pes(?!\p{L})|(?<!\p{L})psa|psom|mačk|mack[aeo]|ljubljenč|ljubljenc|žival|zival/iu.test(t),
  text:{hu:`Kisállat előzetes egyeztetéssel hozható, minden háztípusba, méret- és darabszám-korlátozás nélkül. Felár: 2026-ban ${n(fee26)} Ft, 2027-ben ${n(fee27)} Ft állatonként és naponta.`,
   de:`Haustiere sind nach vorheriger Absprache in allen Haustypen erlaubt, ohne Größen- oder Anzahlbeschränkung. Aufpreis: 2026 ${n(fee26).replace(' ','.')} Ft, 2027 ${n(fee27).replace(' ','.')} Ft pro Tier und Tag.`,
   en:`Pets are allowed by prior arrangement in every house type, with no size or number limit. Surcharge: ${n(fee26).replace(' ',',')} HUF in 2026, ${n(fee27).replace(' ',',')} HUF in 2027 per pet per day.`,
   si:`Hišni ljubljenčki so dovoljeni po predhodnem dogovoru v vseh tipih hišk, brez omejitve velikosti ali števila. Doplačilo: 2026 ${n(fee26).replace(' ','.')} Ft, 2027 ${n(fee27).replace(' ','.')} Ft na žival na dan.`}}
]);
const LANGS=['hu','de','en','si'];
const matches=(f,t,ctx)=>typeof f.ask==='function'?f.ask(t,ctx):f.ask.test(t);
// The approved answers to what the guest asked, in the reply language (none when nothing matches).
// ctx.staying (optional): the conversation is about a stay (chat/phone session with booking facts).
export function guestFactAnswers(text='',language='hu',ctx={}){
 const lang=LANGS.includes(language)?language:'hu',t=String(text||'');
 const cabin=cabinFactAnswers(t,lang); // a named cabin's own answer first; it replaces the general line it covers
 return [...cabin.lines,...GUEST_FACTS.filter(f=>!cabin.covers.has(f.id)&&matches(f,t,ctx||{})).map(f=>f.text[lang])];
}
// One fact's sentence (the other channels' existing pet / arrival lines use the same text).
export function guestFact(id,language='hu'){const lang=LANGS.includes(language)?language:'hu';return GUEST_FACTS.find(f=>f.id===id)?.text[lang]??null;}
// Every approved line in one language (the language model's knowledge list).
export function guestFactLines(language='hu'){const lang=LANGS.includes(language)?language:'hu';return GUEST_FACTS.map(f=>f.text[lang]);}
