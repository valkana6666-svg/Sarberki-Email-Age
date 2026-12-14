import {vipApartmentAsCabin} from '../business/sarberki/cabin-aliases.mjs';
// Owner 2026-11-25 („vágj bele”): speech-to-text writes numbers as people SAY them. Before the shared engine, the
// voice channel rewrites spoken numbers into the written forms the engine already understands – Hungarian, German,
// English, Slovene. Only date-like forms (with a date suffix / ordinal near a month or a range word), a count before
// adults / children / persons / nights, spoken years and "a week" stays are rewritten; any other word stays as is.
// Voice only: chat and e-mail never pass through here.

// ---------- Hungarian ----------
const HU_UNITS={egy:1,kettő:2,ketto:2,két:2,ket:2,három:3,harom:3,négy:4,negy:4,öt:5,ot:5,hat:6,hét:7,het:7,nyolc:8,kilenc:9};
const HU_ORD={elsej:1,első:1,elso:1,második:2,masodik:2,harmadik:3,negyedik:4,ötödik:5,otodik:5,hatodik:6,hetedik:7,nyolcadik:8,kilencedik:9,tizedik:10,huszadik:20,harmincadik:30,egyedik:1,kettedik:2};
function huNumber(word){
 const w=word.toLocaleLowerCase('hu-HU');
 if(HU_ORD[w]!==undefined)return HU_ORD[w];
 if(w==='tíz'||w==='tiz')return 10;if(w==='húsz'||w==='husz')return 20;if(w==='harminc')return 30;
 for(const [t,v] of [['tizen',10],['huszon',20],['harminc',30]])if(w.startsWith(t)){const rest=w.slice(t.length);if(!rest)return null;const u=HU_UNITS[rest]??HU_ORD[rest];return u!==undefined&&u<10?v+u:null;}
 return HU_UNITS[w]??null;
}
const HU_STEM='(elsej|első|elso|második|masodik|harmadik|negyedik|ötödik|otodik|hatodik|hetedik|nyolcadik|kilencedik|tizedik|huszadik|harmincadik|(?:tizen|huszon|harminc)(?:egyedik|kettedik|harmadik|negyedik|ötödik|otodik|hatodik|hetedik|nyolcadik|kilencedik|egy|kettő|ketto|két|három|harom|négy|negy|öt|ot|hat|hét|het|nyolc|kilenc)|tíz|tiz|húsz|husz|harminc|egy|kettő|ketto|két|három|harom|négy|negy|öt|ot|hat|hét|het|nyolc|kilenc)';
export function normalizeSpokenHu(text){
 let t=String(text||'');
 t=t.replace(/kétezer[\s-]*(\d{1,2})(?!\d)/giu,(m,n)=>String(2000+Number(n)));
 t=t.replace(new RegExp('kétezer[\\s-]*'+HU_STEM+'(?!\\p{L})','giu'),(m,w)=>{const n=huNumber(w);return n!==null?String(2000+n):m;});
 t=t.replace(new RegExp('(?<!\\p{L})'+HU_STEM+'(?:ik[aáeé]|ej[eé]|[aáeé])?(t[óo]l|t[őo]l|ig|[aáeé]n)(?!\\p{L})','giu'),(m,w,suf)=>{const n=huNumber(w.replace(/(?:ik[aáeé]|ej[eé])$/u,''));return n!==null&&n>=1&&n<=31?`${n}-${suf}`:m;});
 // Owner's calls 2026-11-27/28: „május 15-étől május 20-áig”, „10-étől 14-éig”, „1-jétől”, „3-ától” – the digits with
 // the long day suffix are the same range as „15-től 20-ig”.
 t=t.replace(/(?<![\d.])(\d{1,2})\s*-\s*(?:j?[eé]|j?[aá])(t[óőo]l|ig)(?!\p{L})/giu,(m,d,suf)=>d+'-'+suf);
 t=t.replace(/(?<![\d.])(\d{1,2})\s?(t[óo]l|t[őo]l|ig)(?!\p{L})/giu,'$1-$2');
 t=t.replace(new RegExp('(?<!\\p{L})'+HU_STEM+'(?=\\s+(?:felnőtt|felnott|gyerek|gyermek|fő|fo(?!\\p{L})|éjszak|ejszak|éjjel))','giu'),(m,w)=>{const n=huNumber(w);return n!==null?String(n):m;});
 // children's ages: „ötéves”, „öt és nyolc évesek”
 t=t.replace(new RegExp('(?<!\\p{L})'+HU_STEM+'(?=\\s*(?:éves|eves))','giu'),(m,w)=>{const n=huNumber(w);return n!==null&&n<=18?String(n)+' ':m;});
 t=t.replace(new RegExp('(?<!\\p{L})'+HU_STEM+'(?=\\s+(?:és|es|meg)\\s+\\d{1,2}\\s*(?:éves|eves))','giu'),(m,w)=>{const n=huNumber(w);return n!==null&&n<=18?String(n):m;});
 t=t.replace(/(\d{1,2})\s+(éves|eves)/giu,'$1 $2');
 // „egy hétre” = 7 nights (not „egy hét múlva”)
 t=t.replace(/(?<!\p{L})egy\s+hétre(?!\p{L})/giu,'7 éjszakára').replace(/(?<!\p{L})két\s+hétre(?!\p{L})/giu,'14 éjszakára');
 // fillers
 t=t.replace(/(?<!\p{L})(?:öö+|ööö*|hmm+|ömm+)(?!\p{L})[,.]?\s*/giu,'');
 return t;
}

// ---------- English ----------
const EN_CARD={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30};
const EN_ORD={first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,seventh:7,eighth:8,ninth:9,tenth:10,eleventh:11,twelfth:12,thirteenth:13,fourteenth:14,fifteenth:15,sixteenth:16,seventeenth:17,eighteenth:18,nineteenth:19,twentieth:20,thirtieth:30};
const EN_MONTH='(?:january|february|march|april|may|june|july|august|september|october|november|december)';
function enNumber(phrase,ordinal){
 const w=phrase.toLowerCase().replace(/-/g,' ').trim().split(/\s+/);
 if(w.length===1)return (ordinal?EN_ORD:EN_CARD)[w[0]]??null;
 if(w.length===2&&(w[0]==='twenty'||w[0]==='thirty')){const u=(ordinal?EN_ORD:EN_CARD)[w[1]];return u&&u<10?EN_CARD[w[0]]+u:null;}
 return null;
}
const EN_ORD_RE='((?:twenty|thirty)[\\s-](?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|thirtieth)';
const EN_CARD_RE='((?:twenty|thirty)[\\s-](?:one|two|three|four|five|six|seven|eight|nine)|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty)';
export function normalizeSpokenEn(text){
 let t=String(text||'');
 t=t.replace(/\b(?:twenty|two\s+thousand(?:\s+and)?)\s+twenty[\s-](six|seven|eight)\b/giu,(m,u)=>String(2020+EN_CARD[u.toLowerCase()]));
 // "June tenth", "the tenth of June", "to the thirteenth", "June 10th to 13th"
 t=t.replace(new RegExp(`\\b(${EN_MONTH})\\s+(?:the\\s+)?${EN_ORD_RE}\\b`,'giu'),(m,mon,o)=>{const n=enNumber(o,true);return n?`${mon} ${n}`:m;});
 t=t.replace(new RegExp(`\\b(?:the\\s+)?${EN_ORD_RE}\\s+of\\s+(${EN_MONTH})\\b`,'giu'),(m,o,mon)=>{const n=enNumber(o,true);return n?`${n} ${mon}`:m;});
 t=t.replace(new RegExp(`\\b(to|until|till|through|-)\\s+(?:the\\s+)?${EN_ORD_RE}\\b`,'giu'),(m,w,o)=>{const n=enNumber(o,true);return n?`${w} ${n}`:m;});
 t=t.replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/giu,'$1');
 t=t.replace(new RegExp(`\\b${EN_CARD_RE}(?=\\s+(?:adults?|kids?|children|child|people|persons|guests|nights?))`,'giu'),(m,c)=>{const n=enNumber(c,false);return n?String(n):m;});
 // ages: "a five year old and an eight year old", "five and eight years old", "aged five and eight"
 t=t.replace(new RegExp(`\\b${EN_CARD_RE}(?=[\\s-]+(?:and\\s+(?:an?\\s+)?\\d{1,2}[\\s-]+)?years?[\\s-]+olds?\\b|[\\s-]+and\\s+(?:an?\\s+)?(?:\\d{1,2}|${EN_CARD_RE})[\\s-]+years?[\\s-]+olds?\\b)`,'giu'),(m,c)=>{const n=enNumber(c,false);return n&&n<=18?String(n):m;});
 t=t.replace(new RegExp(`(\\b(?:aged|ages)\\s+)${EN_CARD_RE}(?:\\s+and\\s+${EN_CARD_RE})?`,'giu'),(m,pre,a1,a2)=>{const x=enNumber(a1,false),y=a2?enNumber(a2,false):null;return x?pre+x+(y?' and '+y:''):m;});
 t=t.replace(/\bfor\s+a\s+week\b/giu,'for 7 nights').replace(/\bfor\s+two\s+weeks\b/giu,'for 14 nights');
 t=t.replace(/\b(?:uh+|um+|erm+)\b[,.]?\s*/giu,'');
 return t;
}

// ---------- German ----------
const DE_UNIT={ein:1,eins:1,zwei:2,drei:3,vier:4,fünf:5,fuenf:5,sechs:6,sieben:7,acht:8,neun:9};
const DE_BASE={zehn:10,elf:11,zwölf:12,zwoelf:12,dreizehn:13,vierzehn:14,fünfzehn:15,fuenfzehn:15,sechzehn:16,siebzehn:17,achtzehn:18,neunzehn:19,zwanzig:20,dreißig:30,dreissig:30};
function deCardinal(w){
 w=w.toLowerCase();
 if(DE_UNIT[w]!==undefined)return DE_UNIT[w];if(DE_BASE[w]!==undefined)return DE_BASE[w];
 const m=/^(ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun)und(zwanzig|dreißig|dreissig)$/.exec(w);return m?DE_UNIT[m[1]]+DE_BASE[m[2]]:null;
}
// ordinal stem: erst→1, zweit→2, dritt→3, viert, fünft, sechst, siebt, acht, neunt, zehnt … zwanzigst, einundzwanzigst …
function deOrdinal(w){
 w=w.toLowerCase().replace(/(?:en|er|e|em|es)$/,'');
 const special={erst:1,dritt:3,siebt:7,acht:8};if(special[w])return special[w];
 return deCardinal(w.replace(/st$/,''))??deCardinal(w.replace(/t$/,''));
}
const DE_MONTH='(?:januar|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember)';
const DE_ORD_RE='((?:(?:ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun)und)?(?:zwanzigst|dreißigst|dreissigst)(?:en|er|e)|(?:erst|zweit|dritt|viert|fünft|fuenft|sechst|siebt|acht|neunt|zehnt|elft|zwölft|zwoelft|dreizehnt|vierzehnt|fünfzehnt|fuenfzehnt|sechzehnt|siebzehnt|achtzehnt|neunzehnt)(?:en|er|e))';
export function normalizeSpokenDe(text){
 let t=String(text||'');
 t=t.replace(/zweitausend(?:und)?\s*(sechs|sieben|acht)undzwanzig/giu,(m,u)=>String(2020+DE_UNIT[u.toLowerCase()]));
 t=t.replace(/zweitausend\s+(\d{2})\b/giu,(m,n)=>String(2000+Number(n)));
 // ordinal day words near a month or a range word: "vom zehnten bis dreizehnten Juni", "am ersten Juli"
 t=t.replace(new RegExp(`\\b${DE_ORD_RE}(?=\\s+(?:bis\\b|${DE_MONTH}\\b|\\d{1,2}\\.?\\s*${DE_MONTH}))`,'giu'),(m,o)=>{const n=deOrdinal(o);return n&&n<=31?`${n}.`:m;});
 t=t.replace(new RegExp(`\\b(vom|am|ab|bis(?:\\s+zum)?)\\s+${DE_ORD_RE}\\b`,'giu'),(m,w,o)=>{const n=deOrdinal(o);return n&&n<=31?`${w} ${n}.`:m;});
 t=t.replace(/\b(\d{1,2})\.\.(?=\s)/g,'$1.');
 t=t.replace(/\b((?:ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun)?(?:und)?(?:zwanzig|dreißig|dreissig)|ein|eine|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwoelf)(?=\s+(?:Erwachsene|Kinder|Kind|Personen|Gäste|Naechte|Nächte))/giu,(m,c)=>{const n=deCardinal(c.replace(/^eine$/i,'ein'));return n?String(n):m;});
 // ages: "fünf und acht Jahre alt", "ein fünfjähriges"
 t=t.replace(/\b(ein|eins|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwoelf)(?=\s+(?:und\s+\d{1,2}\s+)?Jahre\b|\s+und\s+(?:\d{1,2}|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)\s+Jahre\b)/giu,(m,c)=>{const n=deCardinal(c);return n?String(n):m;});
 t=t.replace(/\bfür\s+eine\s+Woche\b/giu,'für 7 Nächte').replace(/\bfür\s+zwei\s+Wochen\b/giu,'für 14 Nächte');
 t=t.replace(/\b(?:äh+m*|ähm+|öhm+)\b[,.]?\s*/giu,'');
 return t;
}

// ---------- Slovene ----------
const SI_ORD={prvega:1,drugega:2,tretjega:3,četrtega:4,cetrtega:4,petega:5,šestega:6,sestega:6,sedmega:7,osmega:8,devetega:9,desetega:10,enajstega:11,dvanajstega:12,trinajstega:13,štirinajstega:14,stirinajstega:14,petnajstega:15,šestnajstega:16,sestnajstega:16,sedemnajstega:17,osemnajstega:18,devetnajstega:19,dvajsetega:20,tridesetega:30};
function siOrdinal(w){
 w=w.toLowerCase();if(SI_ORD[w])return SI_ORD[w];
 const m=/^(ena|dva|tri|štiri|stiri|pet|šest|sest|sedem|osem|devet)in(dvajsetega|tridesetega)$/.exec(w);
 const u={ena:1,dva:2,tri:3,štiri:4,stiri:4,pet:5,šest:6,sest:6,sedem:7,osem:8,devet:9};return m?u[m[1]]+SI_ORD[m[2]]:null;
}
const SI_MONTH='(?:januarja|februarja|marca|aprila|maja|junija|julija|avgusta|septembra|oktobra|novembra|decembra)';
export function normalizeSpokenSi(text){
 let t=String(text||'');
 t=t.replace(/dva\s*tisoč\s*(šest|sest|sedem|osem)in\s*dvajset/giu,(m,u)=>String(2020+{šest:6,sest:6,sedem:7,osem:8}[u.toLowerCase()]));
 t=t.replace(new RegExp(`(?<!\\p{L})((?:ena|dva|tri|štiri|stiri|pet|šest|sest|sedem|osem|devet)in(?:dvajsetega|tridesetega)|${Object.keys(SI_ORD).join('|')})(?!\\p{L})`,'giu'),(m,o,off,all)=>{
  const after=all.slice(off+m.length,off+m.length+40);const before=all.slice(Math.max(0,off-6),off);
  if(!new RegExp(`^\\s*(?:do\\b|${SI_MONTH})`,'iu').test(after)&&!/(?:od|do)\s*$/iu.test(before))return m;
  const n=siOrdinal(o);return n?`${n}.`:m;});
 // ages: "stara pet in osem let"
 const SIC={ena:1,eno:1,en:1,dva:2,dve:2,tri:3,štiri:4,stiri:4,pet:5,šest:6,sest:6,sedem:7,osem:8,devet:9,deset:10,enajst:11,dvanajst:12};
 t=t.replace(/(?<!\p{L})(ena|eno|en|dva|dve|tri|štiri|stiri|pet|šest|sest|sedem|osem|devet|deset|enajst|dvanajst)(?=\s+(?:in\s+\S+\s+)?let(?!\p{L}))/giu,(m,c)=>String(SIC[c.toLowerCase()]));
 t=t.replace(/(?<!\p{L})(\d{1,2}\s+in\s+)(ena|eno|dva|dve|tri|štiri|stiri|pet|šest|sest|sedem|osem|devet|deset|enajst|dvanajst)(?=\s+let(?!\p{L}))/giu,(m,pre,c)=>pre+SIC[c.toLowerCase()]);
 t=t.replace(/(?<!\p{L})za\s+en\s+teden(?!\p{L})/giu,'za 7 noči').replace(/(?<!\p{L})za\s+dva\s+tedna(?!\p{L})/giu,'za 14 noči');
 t=t.replace(/(?<!\p{L})(?:eee+|mmm+|hmm+)(?!\p{L})[,.]?\s*/giu,'');
 return t;
}

// All four: the rules use language-specific words, so they do not disturb one another.
// Misheard cabin names (speech-to-text): „de lux”, „de luks”, „dilux” → Deluxe; „víp”, „v i p” → VIP.
// Owner 2026-12-10 („Dénusz, Linux, Csonádi … ami hasonló hangalakú, azt mind a megfelelő házhoz csatolja”): a word that
// sounds close to a cabin name is the cabin. Known mishearings count anywhere (with a Hungarian suffix too); any other
// near word (at most 2 sound changes) counts only right before „faház / ház / apartman”, so ordinary words stay as said.
const CABIN_KEYS=[['Deluxe','deluksz'],['Családi','csaladi'],['Osztott','oszot'],['Különálló','kulonalo']];
const CABIN_HEARD=[['Deluxe',/^(?:denusz|denux|linux|linuksz|delusz|deluksz|delux|dilux|telux)/],['Családi',/^(?:csonadi|csanadi|csaladi|csalladi)/],['VIP',/^(?:vip|wip|fip)$/]];
const HOUSE_NEXT=/^[\s-]*(?:fa)?h[áa]z|^[\s-]*apartman/iu;
function soundKey(w){return w.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/x/g,'ksz').replace(/ks(?!z)/g,'ksz').replace(/(.)\1+/g,'$1');}
function editDistance(a,b){const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=1;j<=b.length;j++)d[0][j]=j;
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length];}
export function soundAlikeCabins(text){
 return String(text||'').replace(/(?<![\p{L}\d])(\p{L}{3,})(?![\p{L}\d])/gu,(w,_x,off,all)=>{
  if(/^(?:deluxe|csal[aá]di|vip(?!\p{L})|osztott|k[uü]l[oö]n[aá]ll[oó])/iu.test(w))return w;
  const k=soundKey(w),houseNext=HOUSE_NEXT.test(all.slice(off+w.length,off+w.length+12));
  for(const [name,re] of CABIN_HEARD){
   if(!re.test(k)||name==='VIP'&&!houseNext)continue;
   const m=k.match(re)[0];return name+(k.length>m.length&&!houseNext?'-'+k.slice(m.length):'');}
  if(!houseNext||k.length<5)return w;
  for(const [name,key] of CABIN_KEYS)if(name.toLowerCase()!==w.toLowerCase()&&editDistance(k,key)<=2)return name;
  return w;});
}
export function normalizeCabinNames(text){
 return soundAlikeCabins(String(text||'')).replace(/(?<!\p{L})(?:de|di)[\s-]?lu(?:x|ks|kse|xe)(?!\p{L})/giu,'Deluxe').replace(/(?<!\p{L})(?:v[\s.]?i[\s.]?p|víp|vájp)(?!\p{L})/giu,'VIP');
}
// Owner's call 2026-12-13: „mikrohullámú sütő” was heard as „mikor hullámos utca”.
// Owner's call 2026-12-14: „hajnali háromkor” was heard as „harmincháromkor” (33 o'clock does not exist).
const THREE_AM_HEARD=/(?<!\p{L})harminch[aá]rom\s*kor(?!\p{L})/giu;
const MICROWAVE_HEARD=/\bmikor\s*hull[aá]m(?:os|ú|u)?(?:\s+(?:utca|sütő|suto|süto))?/giu;
export function normalizeSpoken(text){
 text=vipApartmentAsCabin(normalizeCabinNames(String(text??'').replace(MICROWAVE_HEARD,'mikrohullámú sütő').replace(THREE_AM_HEARD,'hajnali háromkor')));
 return normalizeSpokenSi(normalizeSpokenDe(normalizeSpokenEn(normalizeSpokenHu(text))));
}

// ---------- Hungarian number words for SPEAKING (owner's live call 2026-11-25: amounts were read in pieces) ----------
const HU_U=['','egy','kettő','három','négy','öt','hat','hét','nyolc','kilenc'],HU_UC=['','egy','két','három','négy','öt','hat','hét','nyolc','kilenc'];
const HU_T=['','tíz','húsz','harminc','negyven','ötven','hatvan','hetven','nyolcvan','kilencven'],HU_TC=['','tizen','huszon','harminc','negyven','ötven','hatvan','hetven','nyolcvan','kilencven'];
function hu999(n,compound){
 const h=Math.floor(n/100),t=Math.floor(n%100/10),u=n%10;let out='';
 if(h)out+=(h===1?'':HU_UC[h])+'száz';
 if(t)out+=u?HU_TC[t]:HU_T[t];
 if(u)out+=(compound||h||t)?(u===2&&!compound&&!h&&!t?'kettő':HU_U[u]==='kettő'?'kettő':HU_U[u]):HU_U[u];
 return out;
}
export function huNumberWords(n){
 if(!Number.isSafeInteger(n)||n<0||n>999999999)return String(n);if(n===0)return 'nulla';
 const mil=Math.floor(n/1e6),th=Math.floor(n%1e6/1000),rest=n%1000,parts=[];
 if(mil)parts.push(hu999(mil,true)+'millió');
 if(th)parts.push((th===1?'':hu999(th,true).replace(/kettő$/,'két'))+'ezer');
 if(rest)parts.push(hu999(rest,false));
 // Above 2000 the groups are joined with a hyphen (kétezer-huszonhét, kétszázhatvanezer-nyolcszáz).
 return n>2000?parts.join('-'):parts.join('');
}
const HU_ORDDAY=[null,'elseje','másodika','harmadika','negyedike','ötödike','hatodika','hetedike','nyolcadika','kilencedike','tizedike',
 'tizenegyedike','tizenkettedike','tizenharmadika','tizennegyedike','tizenötödike','tizenhatodika','tizenhetedike','tizennyolcadika','tizenkilencedike','huszadika',
 'huszonegyedike','huszonkettedike','huszonharmadika','huszonnegyedike','huszonötödike','huszonhatodika','huszonhetedike','huszonnyolcadika','huszonkilencedike','harmincadika','harmincegyedike'];
const HU_MONTHS='január|február|március|április|május|június|július|augusztus|szeptember|október|november|december';
// Value-preserving: only the written form changes (forint amounts, percentages, years, „március 4.”).
// Before a noun Hungarian says „két”, not „kettő” (két felnőtt, tizenkét forint).
const attr=w=>w.replace(/kettő$/,'két');
export function speakNumbersHu(text){
 let t=String(text||'');
 // Owner's calls 2026-11-27: „7 500”, „11 250” (thousands with a space) were read as „11 kétszázötven”: join the groups,
 // then say any amount of 1000 or more in words (a 4-digit year 1900–2099 stays as it is).
 t=t.replace(/(?<![\d.])\d{1,3}(?:[ \u00a0]\d{3})+(?!\d)/g,m=>m.replace(/[ \u00a0]/g,''));
 t=t.replace(/(?<![\d.,])(\d{4,7})(?![\d.,]\d)/g,(m,n)=>/^(19|20)\d\d$/.test(n)?m:attr(huNumberWords(Number(n))));
 t=t.replace(/(\d+)\s+forint/g,(m,n)=>attr(huNumberWords(Number(n)))+' forint');
 t=t.replace(/(\d+)\s?%(?:-(\p{L}+))?/gu,(m,n,suf)=>attr(huNumberWords(Number(n)))+' százalék'+(suf||'')); // „50%-a” → „ötven százaléka”
 t=t.replace(new RegExp(`\\b(20\\d{2})\\.\\s+(${HU_MONTHS})\\s+(\\d{1,2})\\.`,'g'),(m,y,mo,d)=>`${huNumberWords(Number(y))} ${mo} ${HU_ORDDAY[Number(d)]||d+'.'}`);
 t=t.replace(new RegExp(`\\b(${HU_MONTHS})\\s+(\\d{1,2})\\.(?!\\d)`,'g'),(m,mo,d)=>`${mo} ${HU_ORDDAY[Number(d)]||d+'.'}`);
 t=t.replace(/(\d+)\s+((?:fő|felnőtt|gyermek|gyerek|éj|éjszak|nap|órá|óra|hét|hónap|perc)\p{L}*)/gu,(m,n,w)=>attr(huNumberWords(Number(n)))+' '+w); // „7 napon”, „24 órán”, „14 nappal”
 return t;
}
