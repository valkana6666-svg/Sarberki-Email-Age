// Shared accommodation-email core: multilingual, conservative parsing helpers.
// Single source of truth for Gmail, manual paste and future input channels.
// Business-specific values are supplied by configuration/adapters.
// Pure functions: safe to test without Gmail or browser access.
import {AVAILABILITY_RE} from './shared-core/availability-words.mjs';
import {BUSINESS} from './business-config.mjs';
import {GUEST_FACTS,guestFact,guestFactAnswers} from './business/sarberki/guest-facts.mjs';
import {allCabinFactTexts,cabinFactAnswers} from './business/sarberki/cabin-descriptions.mjs';
// Central guest-fact sentences (Wi-Fi, AC, SPAR, buffet): additional information, not fishing.
const GUEST_FACT_TEXTS=new Set([...GUEST_FACTS.flatMap(f=>Object.values(f.text)),...allCabinFactTexts()]);
const MONTHS = {
  január:1,januar:1,február:2,februar:2,március:3,marcius:3,április:4,aprilis:4,május:5,majus:5,június:6,junius:6,július:7,julius:7,augusztus:8,szeptember:9,október:10,oktober:10,november:11,december:12,
  jan:1,febr:2,márc:3,ápr:4,máj:5,jún:6,júl:7,aug:8,szept:9,okt:10,nov:11,dec:12,
  // Accentless abbreviations the shared month pattern already accepts (also English Apr/Jun/Jul).
  marc:3,apr:4,jun:6,jul:7,
  january:1,february:2,march:3,april:4,may:5,june:6,july:7,august:8,september:9,october:10,november:11,december:12,
  januar:1,februar:2,märz:3,maerz:3,mai:5,juni:6,juli:7,oktober:10,dezember:12,
  januar_si:1,januarja:1,februar_si:2,februarja:2,marec:3,marca:3,april_si:4,aprila:4,maj:5,maja:5,junij:6,junija:6,julij:7,julija:7,avgust:8,avgusta:8,september_si:9,septembra:9,oktober_si:10,oktobra:10,november_si:11,novembra:11,december_si:12,decembra:12
};
function monthNumber(raw){
  const k=raw.toLowerCase().replace(/\.$/,'');
  if (MONTHS[k]) return MONTHS[k];
  return MONTHS[k+'_si'] || null;
}
// Conservative signal only: an unparsed date-like update must trigger
// clarification rather than silently retaining the previous stay.
const dateMonthNames=Object.keys(MONTHS).filter(name=>!name.endsWith('_si')).sort((a,b)=>b.length-a.length).join('|');
const dateMonthMention=new RegExp('(?<!\\p{L})(?:'+dateMonthNames+')(?!\\p{L})\\s+\\d{1,2}\\b|\\b\\d{1,2}\\.?\\s+(?:'+dateMonthNames+')(?!\\p{L})','iu');
export function hasPotentialStayDate(text=''){
  const active=activeMessageText(text);
  return /\b20\d{2}[-./]\d{1,2}[-./]\d{1,2}\b|\b\d{1,2}[-./]\d{1,2}[-./]20\d{2}\b/u.test(active)||dateMonthMention.test(active);
}
// Csak az aktuális üzenet tényeit használjuk, az idézett előzményt megőrzi a hívó.
export function activeMessageText(text=''){
  const lines=String(text).replace(/\r\n?/g,'\n').split('\n');
  const current=[];
  const outlookFrom=/^\s*(?:from|feladó|felado|von|od)\s*:/iu;
  const outlookSent=/^\s*(?:sent|elküldve|elkuldve|gesendet|poslano)\s*:/iu;
  const outlookSubject=/^\s*(?:subject|tárgy|targy|betreff|zadeva)\s*:/iu;
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    const headerWindow=lines.slice(i+1,i+6);
    const outlookReplyStart=outlookFrom.test(line)
      && headerWindow.some(next=>outlookSent.test(next))
      && headerWindow.some(next=>outlookSubject.test(next));
    if(outlookReplyStart||/^\s*>/.test(line)||/^\s*-{2,}\s*(?:original message|eredeti üzenet|ursprüngliche nachricht|forwarded message)/iu.test(line)
      ||/^\s*On .{1,200}wrote:\s*$/iu.test(line)||/^\s*Am .{1,200}schrieb.{0,100}:\s*$/iu.test(line)
      ||/^\s*.+(?:írta|napisal(?:a)?):\s*$/iu.test(line)) break;
    current.push(line);
  }
  return current.join('\n').trim();
}
// A capitalised word that ends a letter but is a greeting/thanks, never a name.
const NOT_A_NAME=/^(?:köszönöm|köszi|köszönettel|üdv|üdvözlettel|üdvözlet|tisztelettel|szia|sziasztok|helló|hello|hali|igen|nem|danke|grüße|gruß|thanks|thank|regards|cheers|best|hvala|pozdrav|lp)$/iu;
// "Szép Napot", "Schönen Tag", "Good Day" after a sign-off are wishes, not names.
const greetingWords=value=>value.trim().split(/\s+/).some(w=>NOT_A_NAME.test(w)||/^(?:szép|jó|kellemes|boldog|napot|estét|hétvégét|napo[tk]|tag|abend|schön\p{L}*|gute[nr]?|day|evening|weekend|good|nice|great|lovely|have|dan|lep\p{L}*)$/iu.test(w));
export function nameFromText(text=''){
  const current=activeMessageText(text);
  const word='[A-ZÁÉÍÓÖŐÚÜŰČŠŽÄÖÜ][\\p{L}-]+';
  // Owner test 2026-12-02: Hungarian names often have three parts ("Kovácsné Kiss Anna", "Teszt Törzs Anna").
  const fullName='('+word+'(?:[ \\t]+'+word+'){1,2})';
  // After an explicit sign-off a single given name ("Üdv: Péter") is a name as well.
  const signedName='('+word+'(?:[ \\t]+'+word+'){0,2})';
  const patterns=[
    new RegExp('(?:^|\\n)\\s*(?:üdv(?:özlettel|özlet)?|tisztelettel|köszönettel|köszönöm|köszi)(?!\\p{L})\\s*\\.?\\s*[:,-]?\\s*'+signedName+'\\s*$','imu'),
    new RegExp('(?:^|\\n)\\s*(?:mit\\s+freundlichen\\s+grüßen|viele\\s+grüße|freundliche\\s+grüße|liebe\\s+grüße|grüße|gruesse|vielen\\s+dank|danke)(?!\\p{L})\\s*[,.:;-]?\\s*'+signedName+'\\s*$','imu'),
    new RegExp('(?:^|\\n)\\s*(?:best\\s+regards|kind\\s+regards|regards|thank\\s+you|many\\s+thanks|thanks)(?!\\p{L})\\s*[,.:;-]?\\s*'+signedName+'\\s*$','imu'),
    new RegExp('(?:^|\\n)\\s*(?:hvala\\s+in\\s+lep\\s+pozdrav|lep\\s+pozdrav|pozdrav|hvala)(?!\\p{L})\\s*[,.:;-]?\\s*'+signedName+'\\s*$','imu'),
    new RegExp('(?:^|\\n)\\s*'+fullName+'\\s*$','mu')
  ];
  for(const pattern of patterns){
    const match=current.match(pattern);
    if(match?.[1]&&!NOT_A_NAME.test(match[1].trim())&&!greetingWords(match[1])) return match[1].trim();
  }
  // Owner tests 2026-11-06: the signature at the very END of the letter but on the same line as the text
  // ("…0000. Üdv: Kis Anna", "…faházba. Kiss Anna”"). Only the end of the whole letter counts; a trailing
  // quote or full stop is ignored; a bare full name needs a sentence end before it.
  const tail=current.replace(/[\s"'”“„»«.!]+$/u,'');
  const tailPatterns=[
    new RegExp('(?:^|\\s)(?:üdv(?:özlettel|özlet)?|tisztelettel|köszönettel|köszönöm|köszi|mit\\s+freundlichen\\s+grüßen|viele\\s+grüße|liebe\\s+grüße|best\\s+regards|kind\\s+regards|regards|lep\\s+pozdrav|pozdrav)(?!\\p{L})\\s*[,.:;-]?\\s*'+signedName+'$','iu'),
    new RegExp('[.!?]\\s+'+fullName+'$','u')
  ];
  for(const pattern of tailPatterns){
    const match=tail.match(pattern);
    if(match?.[1]&&!NOT_A_NAME.test(match[1].trim())&&!greetingWords(match[1])) return match[1].trim();
  }
  // A single given name alone on the last line of a multi-line letter ("…?\nPéter").
  const lines=current.split('\n').map(l=>l.trim()).filter(Boolean);
  const last=lines.at(-1)||'';
  if(lines.length>1&&new RegExp('^'+word+'$','u').test(last)&&last.length<=20&&!NOT_A_NAME.test(last)) return last;
  return null;
}

export function requestFlagsFromText(text=''){
  text=activeMessageText(text);
  const pet=/(?:kuty\p{L}*|háziállat\p{L}*|dogs?|pets?|hund\p{L}*|haustier\p{L}*|\bpes\b|\bps(?:a|u|om|i|ov|oma)\b)/iu;
  const tub=/(?:dézs\p{L}*|dezsa\p{L}*|hot[ -]?tub|whirlpool|badefass|badezuber|jacuzzi|(?:vroč\p{L}*|masaž\p{L}*)\s*kad)/iu;
  const negation=/(?<!\p{L})(?:nem|mégsem|megsem|nincs|nélkül|nelkul|not|no|without|kein\p{L}*|nicht|ohne|brez|ne|\p{L}+n['’]t|dont|wont)(?!\p{L})/iu; // "we don't need the hot tub" (language test 2026-11-25)
  const requested=pattern=>{
    const mentions=text.split(/[.!?\n,;]|\b(?:de|but|aber|ampak)\b/iu).filter(s=>pattern.test(s)); // per clause: "gyerek nincs, a kutyát hoznánk" (sweep 2026-11-11)
    return mentions.length? !negation.test(mentions.at(-1)):false;
  };
  return {petRequested:requested(pet),hotTubRequested:requested(tub),parkingQuestion:/(?:parkol|parking|parkpl(?:atz|ätze)|parkiriš|parkiris)/iu.test(text)};
}
// Conservative: an explicit statement that the guest cancels their booking/stay, in one sentence.
// Questions, conditions, negations and "cancellation terms" are not a cancellation.
export function stayCancellationFromText(text=''){
  text=activeMessageText(text);
  const object=/(?:foglalás\p{L}*|foglalas\p{L}*|szállás\p{L}*|szallas\p{L}*|booking\p{L}*|reservation\p{L}*|stay\b|buchung\p{L}*|reservierung\p{L}*|aufenthalt\p{L}*|rezervacij\p{L}*|nastanitev\p{L}*)/iu;
  const verb=/(?:(?<!\p{L})lemond(?!ási|asi|hat)\p{L}*|(?<!\p{L})le\s+(?:\p{L}+\s+){0,2}mond(?!ási|hat)\p{L}*|(?<!\p{L})mond\p{L}*\s+le(?!\p{L})|cancel(?!lation)\p{L}*|stornier\p{L}*|absag\p{L}*|odpoved(?:ati|ujem|ujemo|al\p{L}*)|prekli[cč](?:ati|ujem|ujemo|al\p{L}*))/iu;
  const blocked=/\?|(?<!\p{L})(?:ha|amennyiben|if|unless|falls|wenn|če|ce|lehet|lehetséges|can|could|may|kann|könn\p{L}*|lahko|mi|milyen|what|which|wie|welche\p{L}*|kaj|nem|not|don['’]t|nicht|kein\p{L}*|ne)(?!\p{L})|lemondási|lemondasi|cancellation|storno(?:bedingung|gebühr|frist)\p{L}*|stornierungs\p{L}*|pogoj\p{L}*\s+odpoved/iu;
  // A dot after a digit is a date or ordinal ("vom 20. bis 22. Dezember"), not a sentence end.
  // A single line break is mail soft-wrapping inside a sentence; only a blank line ends a paragraph.
  text=text.replace(/[ \t]*\n(?![ \t]*\n)[ \t]*/gu,' ');
  return text.split(/(?<=[!?]|(?<!\d)\.)\s+|\n+/u).some(sentence=>object.test(sentence)&&verb.test(sentence)&&!blocked.test(sentence));
}
export function cabinFromText(text=''){
  text=activeMessageText(text);
  const found=[];
  if (/\bvip\b/iu.test(text)) found.push('VIP');
  if (/\b(?:családi|csaladi)\b/iu.test(text)
      || /\bfamily\s+(?:cabin|house|accommodation|unit)\b/iu.test(text)
      || /\b(?:familien(?:haus|hütte|unterkunft)|familien\s+(?:haus|unterkunft))\b/iu.test(text)
      || /(?<!\p{L})(?:družinsk|druzinsk)\p{L}*\s+(?:hišk|hisk|koč|koc|nastanitev)\p{L}*/iu.test(text)) found.push('Családi');
  // Owner iPhone test 2026-11-14: "Delux faházat" (no final e) and other everyday spellings are Deluxe too.
  if (/(?<!\p{L})del[uü](?:xe?|ksz)(?!\p{L})|(?<!\p{L})del[uü](?:xe?|ksz)(?:-?(?:ot|et|be|ba|ben|ban|re|ra|hez|hoz|ről|ról|t))(?!\p{L})/iu.test(text)) found.push('Deluxe');
  if (/\b(?:osztott|split|geteilte[rs]?|deljen[aoie]?)\b/iu.test(text)) found.push('Osztott'); // #9 7703009151: „deljeno hiško”
  if (/(?<!\p{L})(?:különálló|kulonallo|külön\s+álló)(?!\p{L})/iu.test(text)
      || /\b(?:standalone|detached)\s+(?:(?:2|two)[- ](?:person|people|bed)s?\s+)?(?:cabin|house|accommodation|unit)\b/iu.test(text)
      || /\bfreistehend\w*\s+(?:hütte|haus|unterkunft)\b/iu.test(text)
      || /\bsamostojn\w*\s+(?:hišk\w*|koč\w*|nastanitev)\b/iu.test(text)) found.push('Különálló 2 fős');
  return found.length===1 ? found[0] : '? – emberi döntésre vár';
}
export function cabinClarificationRequired(text='',guests=null){
  const parsed=cabinFromText(text);
  if(parsed&&!parsed.startsWith('?')) return false;
  const count=Number(guests);
  return count===2||(count===4&&/(?:apartman|apartment|appartement)/iu.test(activeMessageText(text)));
}

// An alternative or range is not a verified party size. Keep the marker in
// the shared parser so email, chat and retained case facts fail closed alike.
const ambiguousCountNumber='(?:\\d{1,2}|egy|két|ket|kettő|ketto|három|harom|négy|negy|öt|ot|hat|hét|het|nyolc|one|two|three|four|five|six|seven|eight|ein|eine|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|en|ena|eno|dva|dve|trije|tri|štirje|stirje|štiri|stiri|pet|šest|sest|sedem|osem)';
const ambiguousCountSeparator='(?:vagy|or|oder|ali|bis|to|do|[-–—/])';
const partyKinds={
 adults:'(?:felnőtt\\p{L}*|felnott\\p{L}*|adults?|erwachsene\\p{L}*|odrasl\\p{L}*)',
 children:'(?:gyerek\\p{L}*|gyermek\\p{L}*|children|child|kids?|kinder\\p{L}*|kind|otrok\\p{L}*|otroc\\p{L}*)',
 guests:'(?:fő|fo|személy\\p{L}*|szemely\\p{L}*|vendég\\p{L}*|vendeg\\p{L}*|persons?|people|guests?|gäste|personen|oseb\\p{L}*)'
};
const ambiguousPartyPatterns=Object.fromEntries(Object.entries(partyKinds).map(([key,kind])=>[key,
 new RegExp('(?<![\\p{L}\\d])'+ambiguousCountNumber+'\\s*(?:'+kind+'\\s*)?'+ambiguousCountSeparator+'\\s*'+ambiguousCountNumber+'\\s*'+kind+'(?!\\p{L})','iu')]));
// A replacement/alternative can name the category only once (e.g. “2
// adults instead of 3”). Without a proven direction, ask rather than select.
const revisedPartyPatterns=Object.fromEntries(Object.entries(partyKinds).map(([key,kind])=>[key,
 new RegExp('(?<![\\p{L}\\d])'+ambiguousCountNumber+'\\s*'+kind+'(?!\\p{L})[^.!?\\n]{0,40}?(?<!\\p{L})(?:helyett|hanem|vagy|instead(?:\\s+of)?|rather\\s+than|but|or|sondern|oder|statt|ali|ampak)(?!\\p{L})\\s*(?:(?:talán|talan|maybe|perhaps|vielleicht|morda)\\s+)?'+ambiguousCountNumber+'(?![\\p{L}\\d])','iu')]));
const bareAmbiguousParty=new RegExp('^\\s*'+ambiguousCountNumber+'\\s*'+ambiguousCountSeparator+'\\s*'+ambiguousCountNumber+'\\s*[.!?]?\\s*$','iu');
export function ambiguousPartyFieldsFromText(text=''){
 const current=activeMessageText(text);
 // A bare alternative may refer to adults, children, or an outstanding age.
 // Require clarification of the party rather than retaining either old value.
 if(bareAmbiguousParty.test(current))return ['adults','children','guests'];
 return Object.keys(ambiguousPartyPatterns).filter(key=>ambiguousPartyPatterns[key].test(current)||revisedPartyPatterns[key].test(current));
}

export function guestCountFromText(text=''){
  text=activeMessageText(text);
  if(ambiguousPartyFieldsFromText(text).length)return null;
  const wordTotal=text.match(/(?:összesen|osszesen)\s+(ketten|hárman|harman|négyen|negyen|öten|oten|hatan|heten|nyolcan|kilencen|tízen|tizen)\b/iu);
  if(wordTotal)return ({ketten:2,hárman:3,harman:3,négyen:4,negyen:4,öten:5,oten:5,hatan:6,heten:7,nyolcan:8,kilencen:9,tízen:10,tizen:10})[wordTotal[1].toLowerCase()];
  const explicitTotal=
    text.match(/(?:^|\s)(?:összesen|osszesen)\s+(\d{1,2})\s*(?:fő|fo|személy|szemely)(?=\s|$|[,.!?:;])/iu)
    || text.match(/\b(?:total(?:\s+of)?|altogether)\s+(\d{1,2})\s*(?:persons?|people|guests?)\b/iu)
    || text.match(/\b(\d{1,2})\s*(?:persons?|people|guests?)\s+(?:in\s+total|altogether)\b/iu)
    || text.match(/\binsgesamt\s+(\d{1,2})\s*(?:gäste|personen)\b/iu)
    || text.match(/\bskupaj\s+(\d{1,2})\s*oseb\b/iu);
  if(explicitTotal) return Number(explicitTotal[1]);
  // Inflected party sizes: "4 főre/főnek/főt", "2 személyre", Slovene "za 4 osebe". "N fős" is a party size only
  // before a group noun; "4 fős házat" describes a cabin, not the guests.
  const total=text.match(/(?:^|\s)(\d{1,2})\s*(?:fő(?:re|nek|t|vel)?|fo(?:re|nek|t|vel)?|személy(?:re|nek|t|lyel)?|szemely(?:re|nek|t|lyel)?|persons?|people|guests?|gäste|personen|oseb[ei]?)(?=\s|$|[,.!?:;])/iu)
    || text.match(/(?:^|\s)(\d{1,2})\s*(?:fős|fos)\s+(?:baráti\s+|baráti\s+|\p{L}+\s+)?(?:társaság|tarsasag|család|csalad|csoport|csapat|kör|kor)\p{L}*/iu);
  if(total) return Number(total[1]);
  // Codex 2026-12-21: "Két fő szeretne foglalni" asked for the party size again; word numbers before „fő/személy”.
  const huWordTotal=text.match(/(?<!\p{L})(egy|két|ket|kettő|ketto|három|harom|négy|negy|öt|hat|hét|nyolc|kilenc|tíz|tiz)\s+(?:fő(?:re|nek|t|vel)?|személy(?:re|nek|t|lyel)?|szemely(?:re|nek|t|lyel)?)(?=\s|$|[,.!?:;])/iu);
  if(huWordTotal) return ({egy:1,két:2,ket:2,kettő:2,ketto:2,három:3,harom:3,négy:4,negy:4,öt:5,hat:6,hét:7,nyolc:8,kilenc:9,tíz:10,tiz:10})[huWordTotal[1].toLocaleLowerCase('hu-HU')];
  const adultChildPairs=[
    /\b(\d{1,2})\s*(?:felnőtt|felnott)\w*\s*(?:és|es|,|\+)\s*(\d{1,2})\s*(?:gyerek|gyermek)\w*\b/iu,
    /\b(\d{1,2})\s*adults?\s*(?:and|,|\+)\s*(\d{1,2})\s*(?:children|child|kids?)\b/iu,
    /\b(\d{1,2})\s*erwachsene\w*\s*(?:und|,|\+)\s*(\d{1,2})\s*kind(?:er)?\b/iu,
    /\b(\d{1,2})\s*odrasl\w*\s*(?:in|,|\+)\s*(\d{1,2})\s*(?:otrok|otroc)\w*\b/iu
  ];
  for(const pattern of adultChildPairs){
    const pair=text.match(pattern);
    if(pair) return Number(pair[1])+Number(pair[2]);
  }
  const adultOnly=adultCountFromText(text);
  if(Number.isInteger(adultOnly)&&adultOnly>0&&childCountFromText(text)===0)return adultOnly;
  const huCountWords={egy:1,két:2,ket:2,kettő:2,ketto:2,három:3,harom:3,négy:4,negy:4,öt:5,ot:5,hat:6,hét:7,het:7,nyolc:8};
  const siCountWords={en:1,ena:1,eno:1,dva:2,dve:2,trije:3,tri:3,štirje:4,stirje:4,štiri:4,stiri:4,pet:5,šest:6,sest:6,sedem:7,osem:8};
  const huWordPair=text.match(/\b(egy|két|ket|kettő|ketto|három|harom|négy|negy|öt|ot|hat|hét|het|nyolc)\s+(?:felnőtt|felnott)\w*\s*(?:és|es|,|\+)\s*(egy|két|ket|kettő|ketto|három|harom|négy|negy|öt|ot|hat|hét|het|nyolc)\s+(?:gyerek|gyermek)\w*\b/iu);
  if(huWordPair) return huCountWords[huWordPair[1].toLocaleLowerCase('hu-HU')]+huCountWords[huWordPair[2].toLocaleLowerCase('hu-HU')];
  const siWordPair=text.match(/\b(en|ena|eno|dva|dve|trije|tri|štirje|stirje|štiri|stiri|pet|šest|sest|sedem|osem)\s+odrasl\w*\s*(?:in|,|\+)\s*(en|ena|eno|dva|dve|trije|tri|štirje|stirje|štiri|stiri|pet|šest|sest|sedem|osem)\s+(?:otrok|otroc)\w*\b/iu);
  if(siWordPair) return siCountWords[siWordPair[1].toLocaleLowerCase('sl-SI')]+siCountWords[siWordPair[2].toLocaleLowerCase('sl-SI')];
  const siArrival=text.match(/\b(?:prišli|prisli)\s+bi\s+(\d{1,2})(?=\s|$|[,.!?:;])/iu)
    || text.match(/\bskupaj\s+(\d{1,2})(?:\s+oseb)?(?=\s|$|[,.!?:;])/iu);
  if(siArrival) return Number(siArrival[1]);
  const words={ketten:2,kéten:2,hárman:3,harman:3,négyen:4,negyen:4,öten:5,oten:5,hatan:6,heten:7,nyolcan:8,kilencen:9,tízen:10,tizen:10};
  // \b does not see accented letters ("Öten"), so letter-aware boundaries are used.
  const w=text.match(/(?<!\p{L})(ketten|kéten|hárman|harman|négyen|negyen|öten|oten|hatan|heten|nyolcan|kilencen|tízen|tizen)(?!\p{L})/iu)?.[1]?.toLocaleLowerCase('hu-HU');
  if(w)return words[w];
  // Colloquial forms (owner request 2026-11-05): "5-en lennénk", "2+2 fő", "egyedül jönnék", "a párommal jönnék".
  const numberSuffix=text.match(/(?:^|\s)(\d{1,2})-?(?:an|en|on|ön)(?!\p{L})/iu);
  if(numberSuffix)return Number(numberSuffix[1]);
  const plusPair=text.match(/(?:^|\s)(\d{1,2})\s*\+\s*(\d{1,2})\s*(?:fő|fo|személy|szemely|persons?|people|personen|oseb\w*)(?!\p{L})/iu);
  if(plusPair)return Number(plusPair[1])+Number(plusPair[2]);
  if(!hasChildMention(text)){
    if(/(?<!\p{L})egyedül(?!\p{L})/iu.test(text)&&!/(?<!\p{L})nem\s+egyedül/iu.test(text))return 1;
    if(/(?<!\p{L})(?:párommal|parommal|feleségemmel|feleségemmel|férjemmel|ferjemmel|barátnőmmel|baratnommel|barátommal|élettársammal)(?!\p{L})/iu.test(text)
      &&/(?<!\p{L})(?:jönnék|jonnek|mennék|mennek|érkeznék|szeretnék|foglalnék)(?!\p{L})/iu.test(text))return 2;
  }
  return null;
}
// Gmail party projection uses the shared parsers without claiming an explicit
// zero-child statement. A clear adult-only inquiry supplies its total; unresolved
// child mentions remain unknown. Explicit totals survive contradiction checks.
export function hasChildMention(text=''){
  return /\b(?:gyerek\w*|gyermek\w*|baba\w*|child\w*|kid\w*|baby|babies|kind\w*|kinder\w*|baby\w*|otrok\w*|otroci)\b/iu.test(activeMessageText(text));
}
export function partyCountsFromText(text=''){
  text=activeMessageText(text);
  const adults=adultCountFromText(text),explicitChildren=childCountFromText(text);
  const childMention=hasChildMention(text);
  const children=explicitChildren ?? (adults>0&&!childMention?BUSINESS.partyDefaults.adultOnlyChildren:null);
  const guests=guestCountFromText(text) ?? (adults>0&&!childMention?adults:null);
  return {guests,adults,children};
}
export function adultCountFromText(text=''){
  text=activeMessageText(text);
  if(ambiguousPartyFieldsFromText(text).includes('adults'))return null;
  const deWords={ein:1,eine:1,einen:1,einem:1,einer:1,eines:1,eins:1,zwei:2,drei:3,vier:4,fünf:5,fuenf:5,sechs:6,sieben:7,acht:8,neun:9,zehn:10,elf:11,zwölf:12,zwoelf:12};
  const deNumber='(?:\\d{1,2}|'+Object.keys(deWords).join('|')+')';
  const deAdult='erwachsene(?:[rnms])?\\b';
  // Alternatives/ranges are not an exact party count; never choose one end.
  if(new RegExp('\\b'+deNumber+'\\s*(?:oder|bis|[-–/])\\s*'+deNumber+'\\s+'+deAdult,'iu').test(text))return null;
  const deCounts=[...text.matchAll(new RegExp('\\b('+deNumber+')\\s*'+deAdult,'giu'))]
    .map(match=>deWords[match[1].toLowerCase()]??Number(match[1]));
  if(deCounts.length)return new Set(deCounts).size===1?deCounts[0]:null;
  const m=text.match(/\b(\d{1,2})\s*(?:felnőtt\w*|felnott\w*|adults?|erwachsene\w*|odrasl\w*)\b/iu);
  if(m) return Number(m[1]);
  // "4 fő, ebből 2 gyerek" / "4 Personen, davon 2 Kinder" / "4 people, including 2 children": adults = total − children.
  const ofWhich=text.match(/\b(\d{1,2})\s*(?:fő|fo|személy\w*|szemely\w*|personen|people|persons|guests|oseb\w*)\s*,?\s*(?:ebből|ebbol|közülük|kozuluk|davon|including|of\s+whom|od\s+tega)\s*(\d{1,2})\s*(?:gyerek\w*|gyermek\w*|kinder\w*|children|kids|otrok\w*)/iu);
  if(ofWhich&&Number(ofWhich[1])>Number(ofWhich[2])) return Number(ofWhich[1])-Number(ofWhich[2]);
  // Language test 2026-11-25: "4 fő, mind felnőtt" / "4 people, all adults" / "4 Personen, alle Erwachsene" / "4 osebe, vsi odrasli".
  const allAdults=text.match(/(?<!\d)(\d{1,2})\s*(?:fő|fo|személy\w*|szemely\w*|personen|people|persons|guests|oseb\w*)(?!\p{L})[^.!?\n\d]{0,12}(?:mind(?:annyian)?|csak|all|alle|nur|vsi|samo)\s+(?:felnőtt|felnott|adults?|erwachsene|odrasl)/iu);
  if(allAdults&&!/gyerek|gyermek|child|kid|kind|otro/iu.test(text)) return Number(allAdults[1]);
  const huWords={egy:1,két:2,ket:2,kettő:2,ketto:2,három:3,harom:3,négy:4,negy:4,öt:5,ot:5,hat:6,hét:7,het:7,nyolc:8};
  const hw=text.match(/\b(egy|két|ket|kettő|ketto|három|harom|négy|negy|öt|ot|hat|hét|het|nyolc)\s+(?:felnőtt|felnott)\w*\b/iu)?.[1]?.toLocaleLowerCase('hu-HU');
  if(hw) return huWords[hw];
  const siWords={en:1,ena:1,eno:1,dva:2,dve:2,trije:3,tri:3,štirje:4,stirje:4,štiri:4,stiri:4,pet:5,šest:6,sest:6,sedem:7,osem:8};
  const sw=text.match(/(?<!\p{L})(en|ena|eno|dva|dve|trije|tri|štirje|stirje|štiri|stiri|pet|šest|sest|sedem|osem)\s+odrasl\p{L}*/iu)?.[1]?.toLocaleLowerCase('sl-SI'); // (?<!\p{L}): \b missed „štirje” (voice test 2026-11-25)
  if(sw) return siWords[sw];
  // Chat test 2026-11-24 ("We are two adults and two kids"): English number words.
  const ew=text.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\s+adults?\b/iu)?.[1]?.toLowerCase();
  if(ew)return EN_WORDS[ew];
  return companionAdults(text);
}
// Owner's German call 2026-12-02 („ich komme mit zwei Kinder … und noch ein Mann”) and the same in every language:
// the writer plus one named adult companion („a férjemmel”, „mit meinem Mann”, „with my wife”, „z možem”, „noch ein
// Mann”) are 2 adults. Only one companion and no number of adults anywhere; anything else stays unknown (asked back).
const COMPANION=[
 /(?<!\p{L})(?:férjemmel|ferjemmel|feleségemmel|felesegemmel|párommal|parommal|barátommal|baratommal|barátnőmmel|baratnommel|élettársammal|elettarsammal)(?!\p{L})/iu,
 /(?<!\p{L})(?:én\s+(?:és|meg)\s+a\s+(?:férjem|feleségem|párom|barátom|barátnőm|élettársam)|a\s+(?:férjem|feleségem|párom|barátom|barátnőm|élettársam)\s+(?:és|meg)\s+én)(?!\p{L})/iu,
 /(?<!\p{L})mit\s+(?:meinem\s+(?:mann|partner|freund|lebensgefährten|ehemann)|meiner\s+(?:frau|partnerin|freundin|lebensgefährtin|ehefrau))(?!\p{L})/iu,
 /(?<!\p{L})(?:ich\s+und\s+mein(?:e)?\s+(?:mann|frau|partner(?:in)?|freund(?:in)?)|mein(?:e)?\s+(?:mann|frau|partner(?:in)?|freund(?:in)?)\s+und\s+ich)(?!\p{L})/iu,
 /(?<!\p{L})ich(?!\p{L})[\s\S]{0,160}?(?<!\p{L})noch\s+(?:ein|eine|einen|einem)[,\s]+(?:(?:äh|ähm|öhm|eh|hm)[,\s]+)*(?:große[nr]?\s+)?(?:mann|frau|erwachsene[nr]?|person)(?!\p{L})/iu,
 /(?<!\p{L})ich(?!\p{L})[^.!?]{0,120}(?<!\p{L})(?:mit|und|sowie)\s+meine[mnr]?\s+(?:mann|frau|ehemann|ehefrau|partner(?:in)?|freund(?:in)?|lebensgefährt\p{L}*)(?!\p{L})/iu,
 /(?<!\p{L})(?:i|i'm|i am)(?!\p{L})[^.!?]{0,120}(?<!\p{L})(?:with|and)\s+my\s+(?:husband|wife|partner|boyfriend|girlfriend)(?!\p{L})/iu,
 /(?<!\p{L})with\s+my\s+(?:husband|wife|partner|boyfriend|girlfriend|fianc[eé]e?)(?!\p{L})/iu,
 /(?<!\p{L})(?:my\s+(?:husband|wife|partner|boyfriend|girlfriend)\s+and\s+(?:i|me)|(?:i|me)\s+and\s+my\s+(?:husband|wife|partner|boyfriend|girlfriend))(?!\p{L})/iu,
 /(?<!\p{L})(?:z\s+možem|z\s+mozem|z\s+ženo|z\s+zeno|s\s+partnerjem|s\s+partnerico|s\s+fantom|z\s+dekletom|jaz\s+in\s+(?:mož|moz|žena|zena|partner|partnerica))(?!\p{L})/iu];
function companionAdults(text){
 const hits=COMPANION.filter(re=>re.test(text)).length;
 if(!hits)return null;
 // Two different companions, a group word or several adults named: not a clear „me + one” – ask.
 if(/(?<!\p{L})(?:barátainkkal|barataink|barátaimmal|barataimmal|szüleimmel|szuleimmel|családommal|csaladommal|anyámmal|anyammal|anyukámmal|apámmal|apammal|testvéremmel|testveremmel|nővéremmel|öcsémmel|bátyámmal|húgommal|kollég\p{L}*|freunden|eltern|mutter|vater|schwester|bruder|kolleg\p{L}*|friends|parents|mother|father|mum|mom|dad|sister|brother|colleague\p{L}*|prijatelji|starši|starsi|mamo|mama|očetom|ocetom|sestro|bratom)(?!\p{L})/iu.test(text))return null;
 return 2;
}
const EN_WORDS={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
const DE_CHILD_WORDS={ein:1,eine:1,einem:1,einen:1,zwei:2,drei:3,vier:4,fünf:5,fuenf:5,sechs:6};
// Babies (sweep 2026-11-11): "ein Baby (1 Jahr)", "egy kisbaba (8 hónapos)", "a baby" count as children; a stated
// age (months -> 0) is kept, an unstated one stays unknown so the reply asks for it.
const BABY_WORDS='(?:kis)?(?:baba|babá\\p{L}*|baby|babys|babies|toddlers?|kleinkind\\p{L}*|säugling\\p{L}*|saugling\\p{L}*|infant\\p{L}*|dojenč\\p{L}*|dojenc\\p{L}*)';
const BABY_UNIT='(?:év\\p{L}*|ev\\p{L}*|jahr\\p{L}*|years?(?:\\s+old)?|let\\p{L}*|hónap\\p{L}*|honap\\p{L}*|monat\\p{L}*|months?(?:\\s+old)?|mesec\\p{L}*)';
const BABY_AGE='\\s*\\(?\\s*(?:(?:aged|im\\s+alter\\s+von)\\s+(\\d{1,2})(?:\\s*('+BABY_UNIT+'))?|(\\d{1,2})\\s*('+BABY_UNIT+'))\\s*\\)?';
function babiesFromText(text){
 const words={egy:1,ein:1,eine:1,einem:1,einen:1,a:1,an:1,one:1,en:1,enega:1,eno:1,'1':1,két:2,ket:2,zwei:2,two:2,dva:2,dve:2,'2':2};
 const m=[...text.matchAll(new RegExp('(?<!\\p{L})(?:(egy|két|ket|ein|eine|einem|einen|zwei|a|an|one|two|en|enega|eno|dva|dve|1|2)\\s+)?'+BABY_WORDS+'(?!\\p{L})(?:'+BABY_AGE+')?','giu'))];
 if(!m.length)return null;
 return {count:m.reduce((n,x)=>n+(words[(x[1]||'').toLocaleLowerCase()]||1),0),
  ages:m.filter(x=>x[2]||x[4]).map(x=>/^(?:hónap|honap|monat|month|mesec)/iu.test(x[3]||x[5]||'')?0:Number(x[2]||x[4])),
  strip:t=>t.replace(new RegExp('(?<!\\p{L})(?:(?:egy|két|ket|ein|eine|einem|einen|zwei|a|an|one|two|en|enega|eno|dva|dve|1|2)\\s+)?'+BABY_WORDS+'(?!\\p{L})(?:'+BABY_AGE+')?','giu'),' ')};
}
export function childCountFromText(text=''){
  text=activeMessageText(text);
  const babies=babiesFromText(text);
  if(!babies)return childCountWithoutBabies(text);
  if(ambiguousPartyFieldsFromText(text).includes('children'))return null;
  return (childCountWithoutBabies(babies.strip(text))??0)+babies.count;
}
function childCountWithoutBabies(text=''){
  if(ambiguousPartyFieldsFromText(text).includes('children'))return null;
  if(/\b(?:nincs(?:enek)?\s+(?:gyerek|gyermek)|(?:gyermek|gyerek)(?:ek)?\s+(?:nélkül|nelkul)|(?:gyermek|gyerek)(?:ek)?\s+(?:nincs(?:enek)?|nem\s+(?:jön|jon|jönnek|jonnek|jönne|jonne|jönnének|lesz|lesznek))|(?:mégsem|megsem|nem)\s+(?:jön|jon|jönne|jonne|jönnek|jönnének|lesz|lesznek|érkez\p{L}*)\s+(?:gyerek|gyermek)|no\s+(?:children|kids)|without\s+(?:children|kids)|keine\s+kinder|ohne\s+kinder|brez\s+otrok|ni\s+otrok)\b/iu.test(text))return 0;
  const m=text.match(/\b(\d{1,2})\s*(?:gyerek\w*|gyermek\w*|children|child|kids?|kinder\w*|kind|(?:otrok|otroc)\w*)\b/iu);
  if(m) return Number(m[1]);
  const huWords={egy:1,két:2,ket:2,kettő:2,ketto:2,három:3,harom:3,négy:4,negy:4,öt:5,ot:5,hat:6};
  const hw=text.match(/\b(egy|két|ket|kettő|ketto|három|harom|négy|negy|öt|ot|hat)\s+(?:gyerek\w*|gyermek\w*)\b/iu)?.[1]?.toLocaleLowerCase('hu-HU');
  if(hw) return huWords[hw];
  const siWords={en:1,ena:1,eno:1,dva:2,dve:2,trije:3,tri:3,štirje:4,stirje:4,štiri:4,stiri:4,pet:5,šest:6,sest:6};
  const sw=text.match(/\b(en|ena|eno|dva|dve|trije|tri|štirje|stirje|štiri|stiri|pet|šest|sest)\s+(?:otrok|otroc)\w*\b/iu)?.[1]?.toLocaleLowerCase('sl-SI');
  if(sw) return siWords[sw];
  // Chat test 2026-11-24 ("zwei Erwachsene und zwei Kinder", "two adults and two kids"): German and English words.
  const dw=text.match(/(?<!\p{L})(ein|eine|einem|einen|zwei|drei|vier|fünf|fuenf|sechs)\s+kind(?:er|ern)?(?!\p{L})/iu)?.[1]?.toLowerCase();
  if(dw) return DE_CHILD_WORDS[dw];
  const ew=text.match(/\b(one|two|three|four|five|six)\s+(?:children|child|kids?)\b/iu)?.[1]?.toLowerCase();
  return ew ? EN_WORDS[ew] : null;
}
function parseDateRange(text='', now=new Date(), timeZone='Europe/Budapest'){
  // Explicit form labels are a pair, not an unlabelled date-range separator.
  // Reject incomplete/repeated labels instead of guessing a different range.
  const labelled=[...text.matchAll(/(?<!\p{L})(érkezés|erkezes|távozás|tavozas|arrival|departure|anreise|abreise|prihod|odhod)\s*(?:(?:is|on|ist|am|je)\s*)?[:：]?\s*(20\d{2})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/giu)];
  if(labelled.length){
    const arrivals=labelled.filter(m=>/^(?:érkezés|erkezes|arrival|anreise|prihod)$/iu.test(m[1]));
    const departures=labelled.filter(m=>/^(?:távozás|tavozas|departure|abreise|odhod)$/iu.test(m[1]));
    if(arrivals.length!==1||departures.length!==1)return null;
    const iso=m=>m[2]+'-'+m[3].padStart(2,'0')+'-'+m[4].padStart(2,'0');
    return {arrival:iso(arrivals[0]),departure:iso(departures[0]),inferredYear:false};
  }

  const enCrossMonth=text.match(/\b(?:from\s+)?(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(?:to|[-–])\s+(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December),?\s+(20\d{2})\b/iu);
  if(enCrossMonth){
    const m1=monthNumber(enCrossMonth[2]),m2=monthNumber(enCrossMonth[4]),year=Number(enCrossMonth[5]);
    return {arrival:`${year}-${String(m1).padStart(2,'0')}-${String(enCrossMonth[1]).padStart(2,'0')}`,departure:`${year+(m2<m1?1:0)}-${String(m2).padStart(2,'0')}-${String(enCrossMonth[3]).padStart(2,'0')}`,inferredYear:false};
  }
  // Real-world Hungarian numeric form: "2026.10.09-től 10.13.ig".
  // The year is stated once, while month/day are repeated for departure.
  const huNumericSuffix=text.match(/\b(20\d{2})[.\/-](\d{1,2})[.\/-](\d{1,2})\.?\s*-?\s*(?:től|tól|tol)\s+(?:(20\d{2})[.\/-])?(\d{1,2})[.\/-](\d{1,2})\.?\s*-?\s*ig\b/iu); // optional 2nd year: "2027.12.30-tól 2028.01.02-ig" (sweep 2)
  if(huNumericSuffix){
    const startYear=Number(huNumericSuffix[1]);
    const startMonth=Number(huNumericSuffix[2]), startDay=Number(huNumericSuffix[3]);
    const endMonth=Number(huNumericSuffix[5]), endDay=Number(huNumericSuffix[6]);
    if(startMonth<1||startMonth>12||endMonth<1||endMonth>12||startDay<1||startDay>31||endDay<1||endDay>31) return null;
    const endYear=huNumericSuffix[4]?Number(huNumericSuffix[4]):startYear+(endMonth<startMonth?1:0);
    return {
      arrival:`${startYear}-${String(startMonth).padStart(2,'0')}-${String(startDay).padStart(2,'0')}`,
      departure:`${endYear}-${String(endMonth).padStart(2,'0')}-${String(endDay).padStart(2,'0')}`,
      inferredYear:false
    };
  }
  const iso=text.match(/\b(20\d{2})[-./](\d{1,2})[-./](\d{1,2})\s*(?:[-–]|to|bis|do|és(?=\s*20\d{2}[-./]\d{1,2}[-./]))\s*(?:(?:(20\d{2})[-./])?(\d{1,2})[-./](?=\d))?(\d{1,2})\b/iu); // "2027.08.01-08.04" keeps the departure month (sweep 2026-11-11)
  if(iso) return {arrival:`${iso[1]}-${String(iso[2]).padStart(2,'0')}-${String(iso[3]).padStart(2,'0')}`,departure:`${iso[4]||iso[1]}-${String(iso[5]||iso[2]).padStart(2,'0')}-${String(iso[6]).padStart(2,'0')}`,inferredYear:false};
  const europeanNumeric=text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2})\s*(?:[-–]|to|bis|do)\s*(\d{1,2})[./-](\d{1,2})[./-](20\d{2})\b/iu);
  if(europeanNumeric){
    // "07/10/2027" is 7 Oct (EU) or 10 Jul (US): with '/' and both parts <= 12 the order is unknown -> ask (sweep 2).
    if(/\//.test(europeanNumeric[0])&&((Number(europeanNumeric[1])<=12&&Number(europeanNumeric[2])<=12&&europeanNumeric[1]!==europeanNumeric[2])||(Number(europeanNumeric[4])<=12&&Number(europeanNumeric[5])<=12&&europeanNumeric[4]!==europeanNumeric[5])))return null;
    return {
      arrival:`${europeanNumeric[3]}-${String(europeanNumeric[2]).padStart(2,'0')}-${String(europeanNumeric[1]).padStart(2,'0')}`,
      departure:`${europeanNumeric[6]}-${String(europeanNumeric[5]).padStart(2,'0')}-${String(europeanNumeric[4]).padStart(2,'0')}`,
      inferredYear:false
    };
  }
  // German/Slovene day.month with the year only at the end: "05.06.-09.06.2027", "8.6.-10.6.2027" (language test
  // 2026-11-25: read as month.day before). A Hungarian writer puts the year first ("2027.06.05-06.09").
  const euTrailingYear=text.match(/(?<![\d.])(\d{1,2})\.(\d{1,2})\.?\s*[-–—]\s*(\d{1,2})\.(\d{1,2})\.\s*(20\d{2})\b/u);
  if(euTrailingYear){
    const [startDay,startMonth,endDay,endMonth,endYear]=euTrailingYear.slice(1).map(Number);
    if(startMonth<1||startMonth>12||endMonth<1||endMonth>12||startDay<1||startDay>31||endDay<1||endDay>31)return null;
    const startYear=endYear-(endMonth<startMonth?1:0);
    return {arrival:`${startYear}-${String(startMonth).padStart(2,'0')}-${String(startDay).padStart(2,'0')}`,departure:`${endYear}-${String(endMonth).padStart(2,'0')}-${String(endDay).padStart(2,'0')}`,inferredYear:false};
  }
  // Guest month.day dates: 11.26–11.28. or 2026.11.26–28.
  const monthDayRange=text.match(/\b(?:(20\d{2})[.\/-])?(\d{1,2})[.\/-](\d{1,2})\.?\s*[-–—]\s*(?:(\d{1,2})[.\/-])?(\d{1,2})\.?(?!\d)/iu);
  if(monthDayRange){
    const startMonth=Number(monthDayRange[2]), startDay=Number(monthDayRange[3]);
    const endMonth=monthDayRange[4]?Number(monthDayRange[4]):startMonth;
    const endDay=Number(monthDayRange[5]);
    if(startMonth>=1&&startMonth<=12&&endMonth>=1&&endMonth<=12&&startDay>=1&&startDay<=31&&endDay>=1&&endDay<=31){
      const local=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now).split('-').map(Number);
      let year=monthDayRange[1]?Number(monthDayRange[1]):local[0];
      if(!monthDayRange[1]&&(startMonth<local[1]||(startMonth===local[1]&&startDay<local[2]))) year++;
      const endYear=year+(endMonth<startMonth?1:0);
      return {arrival:`${year}-${String(startMonth).padStart(2,'0')}-${String(startDay).padStart(2,'0')}`,departure:`${endYear}-${String(endMonth).padStart(2,'0')}-${String(endDay).padStart(2,'0')}`,inferredYear:!monthDayRange[1]};
    }
  }
  const europeanCompactRange=text.match(/\b(\d{1,2})\s*[./]\s*(\d{1,2})\s*[./]?\s*(?:[-–]|to|bis|do|tól|tol)\s*(\d{1,2})\s*[./]\s*(\d{1,2})(?:\s*[./]?\s*(20\d{2}))?\b/iu);
  if(europeanCompactRange){
    const local=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now).split('-').map(Number);
    const startDay=Number(europeanCompactRange[1]), startMonth=Number(europeanCompactRange[2]);
    const endDay=Number(europeanCompactRange[3]), endMonth=Number(europeanCompactRange[4]);
    if(startMonth<1||startMonth>12||endMonth<1||endMonth>12||startDay<1||startDay>31||endDay<1||endDay>31) return null;
    let startYear=europeanCompactRange[5]?Number(europeanCompactRange[5]):local[0];
    const inferred=!europeanCompactRange[5];
    if(inferred&&(startMonth<local[1]||(startMonth===local[1]&&startDay<local[2]))) startYear++;
    const endYear=startYear+(endMonth<startMonth?1:0);
    return {arrival:`${startYear}-${String(startMonth).padStart(2,'0')}-${String(startDay).padStart(2,'0')}`,departure:`${endYear}-${String(endMonth).padStart(2,'0')}-${String(endDay).padStart(2,'0')}`,inferredYear:inferred};
  }
  // Phone test 2026-12-16: „Az érkezés napja május 22-e, a távozás napja május 28-a” (spoken labels with month names)
  // was not read and the caller was asked again. One arrival and one departure label, each followed by its date.
  {const M='január|januar|február|februar|március|marcius|április|aprilis|május|majus|június|junius|július|julius|augusztus|szeptember|október|oktober|november|december';
   const D=`(?:(20\\d{2})\\.?\\s*)?(${M})\\s+(\\d{1,2})(?:\\.|-?(?:e|a|je|ja|én|án|jén|ján|ike|adika|edike))?(?![\\p{L}\\d])`;
   const L=/(?<!\p{L})(?:érkezés|erkezes|távozás|tavozas)/giu;
   if((text.match(L)||[]).length===2){
    const m=text.match(new RegExp(`(?<!\\p{L})(?:érkezés|erkezes)(?:\\s*napja)?[\\s:,]*(?:(?:a|az|pedig|lenne|lesz|is)\\s+)*${D}[^]{0,60}?(?<!\\p{L})(?:távozás|tavozas)(?:\\s*napja)?[\\s:,]*(?:(?:a|az|pedig|lenne|lesz|is)\\s+)*(?:(20\\d{2})\\.?\\s*)?(?:(${M})\\s+)?(\\d{1,2})(?:\\.|-?(?:e|a|je|ja|én|án|jén|ján|ike|adika|edike))?(?![\\p{L}\\d])`,'iu'));
    if(m){
     const sm=monthNumber(m[2]),sd=Number(m[3]),em=m[5]?monthNumber(m[5]):sm,ed=Number(m[6]);
     if(sm&&em&&sd>=1&&sd<=31&&ed>=1&&ed<=31){
      const local=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now).split('-').map(Number);
      let year=m[1]?Number(m[1]):local[0];const inferred=!m[1];
      if(inferred&&(sm<local[1]||(sm===local[1]&&sd<local[2])))year++;
      const endYear=m[4]?Number(m[4]):year+(em<sm?1:0);
      return {arrival:`${year}-${String(sm).padStart(2,'0')}-${String(sd).padStart(2,'0')}`,departure:`${endYear}-${String(em).padStart(2,'0')}-${String(ed).padStart(2,'0')}`,inferredYear:inferred};
     }}}}
  const huNaturalRange=text.match(/(?<![\p{L}\d])(?:(20\d{2})\.?\s*)?(január|januar|február|februar|március|marcius|április|aprilis|május|majus|június|junius|július|julius|augusztus|szeptember|október|oktober|november|december)\s+(\d{1,2})(?:\.|-?(?:e|a|je|ja|ike|adika|edike))?\s+(?:és|es)\s+(?:(január|januar|február|februar|március|marcius|április|aprilis|május|majus|június|junius|július|julius|augusztus|szeptember|október|oktober|november|december)\s+)?(\d{1,2})(?:\.|-?(?:e|a|je|ja|ike|adika|edike))?\s+között\b/iu);
  if(huNaturalRange){
    const month=monthNumber(huNaturalRange[2]);
    const local=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now).split('-').map(Number);
    let year=huNaturalRange[1]?Number(huNaturalRange[1]):local[0];
    const inferred=!huNaturalRange[1];
    const startDay=Number(huNaturalRange[3]), endDay=Number(huNaturalRange[5]);
    const endMonth=huNaturalRange[4]?monthNumber(huNaturalRange[4]):month;
    if(inferred&&(month<local[1]||(month===local[1]&&startDay<local[2]))) year++;
    const endYear=year+(endMonth<month?1:0);
    return {arrival:`${year}-${String(month).padStart(2,'0')}-${String(startDay).padStart(2,'0')}`,departure:`${endYear}-${String(endMonth).padStart(2,'0')}-${String(endDay).padStart(2,'0')}`,inferredYear:inferred};
  }
  const enLong=text.match(/\b(?:from\s+)?(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\s+(?:to|[-–])\s+(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/iu);
  if(enLong){
    const m1=monthNumber(enLong[2]), m2=monthNumber(enLong[5]);
    if(!m1||!m2) return null;
    return {arrival:`${enLong[3]}-${String(m1).padStart(2,'0')}-${String(enLong[1]).padStart(2,'0')}`,departure:`${enLong[6]}-${String(m2).padStart(2,'0')}-${String(enLong[4]).padStart(2,'0')}`,inferredYear:false};
  }
  const deRange=text.match(/\b(?:vom\s+)?(\d{1,2})\.?\s*(?:bis|[-–])\s*(\d{1,2})\.?\s+(Januar|Februar|März|Maerz|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)(?:\s+(20\d{2}))?\b/iu);
  const siRange=text.match(/\bod\s+(\d{1,2})\.?\s+do\s+(\d{1,2})\.?\s+(januarja|februarja|marca|aprila|maja|junija|julija|avgusta|septembra|oktobra|novembra|decembra)(?:\s+(20\d{2}))?\b/iu);
  if(siRange){
    const month=monthNumber(siRange[3]);
    const local=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now).split('-').map(Number);
    let year=siRange[4]?Number(siRange[4]):local[0];
    const inferred=!siRange[4];
    if(inferred&&(month<local[1]||(month===local[1]&&Number(siRange[1])<local[2]))) year++;
    return {arrival:`${year}-${String(month).padStart(2,'0')}-${String(siRange[1]).padStart(2,'0')}`,departure:`${year}-${String(month).padStart(2,'0')}-${String(siRange[2]).padStart(2,'0')}`,inferredYear:inferred};
  }

  if(deRange){
    const month=monthNumber(deRange[3]);
    const local=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now).split('-').map(Number);
    let year=deRange[4]?Number(deRange[4]):local[0];
    const inferred=!deRange[4];
    if(inferred&&(month<local[1]||(month===local[1]&&Number(deRange[1])<local[2]))) year++;
    return {arrival:`${year}-${String(month).padStart(2,'0')}-${String(deRange[1]).padStart(2,'0')}`,departure:`${year}-${String(month).padStart(2,'0')}-${String(deRange[2]).padStart(2,'0')}`,inferredYear:inferred};
  }
  const names='január|januar|február|februar|március|marcius|április|aprilis|május|majus|június|junius|július|julius|augusztus|szeptember|október|oktober|november|december|jan\\.?|febr\\.?|márc\\.?|marc\\.?|ápr\\.?|apr\\.?|máj\\.?|maj\\.?|jún\\.?|jun\\.?|júl\\.?|jul\\.?|aug\\.?|szept\\.?|okt\\.?|nov\\.?|dec\\.?|january|february|march|april|may|june|july|august|september|october|november|december|märz|maerz|mai|juni|juli|dezember|januarja|februarja|marec|marca|april_si|aprila|maj|maja|junij|junija|julij|julija|avgust|avgusta|septembra|oktobra|novembra|decembra';
  const monthFirstCross=text.match(new RegExp(`(?<![\\p{L}\\d])(${names})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(20\\d{2}))?\\s*(?:[-–]|to|until|through)\\s*(${names})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(20\\d{2}))?\\b`,'iu'));
  const dayFirstCross=text.match(new RegExp(`\\b(?:from\\s+|vom\\s+|od\\s+)?(\\d{1,2})\\.?\\s+(${names})(?:\\s+(20\\d{2}))?\\s*(?:[-–]|to|bis|do)\\s*(\\d{1,2})\\.?\\s+(${names})(?:\\s+(20\\d{2}))?\\b`,'iu'));
  if(monthFirstCross||dayFirstCross){
    const firstMonth=monthNumber(monthFirstCross?monthFirstCross[1]:dayFirstCross[2]);
    const secondMonth=monthNumber(monthFirstCross?monthFirstCross[4]:dayFirstCross[5]);
    const firstDay=Number(monthFirstCross?monthFirstCross[2]:dayFirstCross[1]);
    const secondDay=Number(monthFirstCross?monthFirstCross[5]:dayFirstCross[4]);
    const startExplicit=monthFirstCross?monthFirstCross[3]:dayFirstCross[3];
    const endExplicit=monthFirstCross?monthFirstCross[6]:dayFirstCross[6];
    if(firstMonth&&secondMonth){
      const local=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now).split('-').map(Number);
      const next=/\b(?:jövőre|következő évben|next year|nächstes jahr|naslednje leto)\b/iu.test(text);
      let startYear;
      let endYear;
      if(startExplicit){
        startYear=Number(startExplicit);
        endYear=endExplicit?Number(endExplicit):startYear+(secondMonth<firstMonth?1:0);
      }else if(endExplicit){
        endYear=Number(endExplicit);
        startYear=endYear-(secondMonth<firstMonth?1:0);
      }else{
        startYear=local[0]+(next?1:0);
        if(!next&&(firstMonth<local[1]||(firstMonth===local[1]&&firstDay<local[2]))) startYear++;
        endYear=startYear+(secondMonth<firstMonth?1:0);
      }
      return {arrival:`${startYear}-${String(firstMonth).padStart(2,'0')}-${String(firstDay).padStart(2,'0')}`,departure:`${endYear}-${String(secondMonth).padStart(2,'0')}-${String(secondDay).padStart(2,'0')}`,inferredYear:!startExplicit&&!endExplicit&&!next};
    }
  }
  // "vom 3. bis 7. Juni", "5-8 May", "from 5 to 8 May", "from the 5th to the 8th of May".
  const dayFirst=text.match(new RegExp(`\\b(?:vom\\s+|from\\s+(?:the\\s+)?)?(\\d{1,2})(?:st|nd|rd|th)?\\.?\\s*(?:bis|to|until|till|[-–])\\s*(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\.?\\s+(?:of\\s+)?(${names})\\b`,'iu'));
  const r=text.match(new RegExp(`(?<![\\p{L}\\d])(?:20\\d{2}\\s*[.\\/-]?\\s*)?(${names})\\.?\\s+(\\d{1,2})\\.?\\s*(?:[-–—]|to|bis|do|(?:-?(?:j?[éá]?től|j?[éá]?tól|tol)))\\s*(?:(?:(?!(?:${names})(?![\\p{L}]))\\p{L}+\\s+){1,2}(?=(?:(?:20\\d{2}\\.?\\s*)?(?:${names})\\s+)?\\d{1,2}\\.?-?j?[éá]?ig(?![\\p{L}])))?(?:(?:20\\d{2}\\.?\\s*)?(${names})\\s+)?(\\d{1,2})\\.?(?:-?j?[éá]?ig)?\\b`,'iu'));
  if(!r&&!dayFirst) return null;
  const month=monthNumber(r ? r[1] : dayFirst[3]); if(!month) return null;
  const explicit=text.match(/\b20\d{2}\b/u)?.[0];
  const next=/\b(?:jövőre|következő évben|next year|nächstes jahr|naslednje leto)\b/iu.test(text);
  const local=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now).split('-').map(Number);
  let year=explicit?Number(explicit):local[0]+(next?1:0);
  const startDay=Number(r ? r[2] : dayFirst[1]);
  const endDay=Number(r ? r[4] : dayFirst[2]);
  // Call 2026-12-06 14:13: „február 10-étől mennénk február 14-éig” – one or two words (a verb) may stand between the
  // two dates when the second one ends in „-ig”.
  // Owner's phone battery 2026-12-06: „október 29-től november 3-ig” – the second month name was dropped (departure
  // 10-03 → no dates at all). The departure month is the one said, the year rolls over after December.
  const endMonth=r&&r[3]?monthNumber(r[3]):month;if(!endMonth)return null;
  if(!explicit&&!next&&(month<local[1]||(month===local[1]&&startDay<local[2]))) year++;
  const endYear=year+(endMonth<month?1:0);
  return {arrival:`${year}-${String(month).padStart(2,'0')}-${String(startDay).padStart(2,'0')}`,departure:`${endYear}-${String(endMonth).padStart(2,'0')}-${String(endDay).padStart(2,'0')}`,inferredYear:!explicit&&!next};
}

function validIsoDate(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
  const d=new Date(value+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
// "2027.06.12-én egy éjszakára", "on 2027-06-20 for 1 night", "am 12.06.2027 für eine Nacht":
// exactly one full start date and exactly one night count (1-14) give the stay; anything else stays unknown.
const NIGHT_WORDS={egy:1,két:2,ket:2,kettő:2,három:3,harom:3,négy:4,negy:4,öt:5,ot:5,one:1,two:2,three:3,four:4,five:5,eine:1,einer:1,zwei:2,drei:3,vier:4,fünf:5,ena:1,eno:1,dve:2,tri:3,štiri:4,stiri:4,pet:5};
function singleDateWithNights(text,now=new Date()){
  const nights=[...text.matchAll(/(?<!\p{L})(\d{1,2}|egy|két|ket|kettő|három|harom|négy|negy|öt|ot|one|two|three|four|five|eine|einer|zwei|drei|vier|fünf|ena|eno|dve|tri|štiri|stiri|pet)\s+(?:éjszak\p{L}*|ejszak\p{L}*|éj(?!\p{L})|nights?(?!\p{L})|nächte\p{L}*|nacht(?!\p{L})|noč\p{L}*|noc\p{L}*)/giu)]
    .map(m=>NIGHT_WORDS[m[1].toLowerCase()]??Number(m[1]));
  // "1 vagy 2 éjszaka", "1-2 nights": an undecided length is never guessed.
  if(/(?<!\p{L})(?:\d{1,2}|egy|one|eine|ena)\s*(?:vagy|or|oder|ali|[-–\/])\s*(?:\d{1,2}|két|two|zwei|dve)\s+(?:éjszak|ejszak|night|nächt|nacht|noč|noc)/iu.test(text))return null;
  if(new Set(nights).size!==1||!(nights[0]>=1&&nights[0]<=14))return null;
  const dates=new Set([
    ...[...text.matchAll(/(?<!\d)(20\d{2})[.\/-](\d{1,2})[.\/-](\d{1,2})(?!\d)/gu)].map(m=>`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`),
    ...[...text.matchAll(/(?<!\d)(\d{1,2})\.(\d{1,2})\.(20\d{2})(?!\d)/gu)].map(m=>`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`)
  ]);
  // Month-name start dates: "2027. július 3-án", "3 July 2027", "July 3, 2027", "3. Juli 2027", "3. julija 2027".
  // Without a year the next occurrence is used and marked inferred, so the reply asks to confirm the year.
  const pad=n=>String(n).padStart(2,'0'),named=[];
  const huM='január|február|március|április|május|június|július|augusztus|szeptember|október|november|december';
  const enM='January|February|March|April|May|June|July|August|September|October|November|December';
  const deM='Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember';
  const siM='januarja|februarja|marca|aprila|maja|junija|julija|avgusta|septembra|oktobra|novembra|decembra';
  for(const m of text.matchAll(new RegExp(`(?:(20\\d{2})\\.?\\s*)?(${huM})(?!\\p{L})\\s+(\\d{1,2})(?!\\d)`,'giu')))named.push([m[1],m[2],m[3]]);
  for(const m of text.matchAll(new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th|\\.)?\\s+(?:of\\s+)?(${enM}|${deM}|${siM})(?!\\p{L})(?:,?\\s+(20\\d{2}))?`,'giu')))named.push([m[3],m[2],m[1]]);
  for(const m of text.matchAll(new RegExp(`(${enM})(?!\\p{L})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:,?\\s+(20\\d{2}))?`,'giu')))named.push([m[3],m[1],m[2]]);
  let inferredYear=false;
  for(const [year,month,day] of named){
    const mn=monthNumber(month)||monthNumber(month+'_si'),dn=Number(day);
    if(!mn||dn<1||dn>31)continue;
    let y=year?Number(year):now.getUTCFullYear();
    if(!year){inferredYear=true;if(`${y}-${pad(mn)}-${pad(dn)}`<now.toISOString().slice(0,10))y++;}
    dates.add(`${y}-${pad(mn)}-${pad(dn)}`);
  }
  if(dates.size!==1)return null;
  const arrival=[...dates][0];
  if(!validIsoDate(arrival))return null;
  const d=new Date(arrival+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+nights[0]);
  return {arrival,departure:d.toISOString().slice(0,10),inferredYear};
}
export function dateRangeFromText(text='',now=new Date(),timeZone='Europe/Budapest'){
  text=activeMessageText(text);
  const explicitDates=[...text.matchAll(/\b20\d{2}[./-]\d{1,2}[./-]\d{1,2}\b/gu)].map(m=>m[0]);
  if(new Set(explicitDates).size>2)return null;
  // Több külön időszakból soha ne válasszuk ki csendben az elsőt.
  const alternativeSeparator=/\b(?:vagy|or|oder|ali|pontosítás|pontositás|javítás|javitas|correction|korrektur|popravek)\b\s*:?[\t ]*/iu;
  const parts=alternativeSeparator.test(text)
    ? text.split(alternativeSeparator)
    : text.split(/[;\n]/u);
  const ranges=parts.map(p=>parseDateRange(p,now,timeZone)).filter(Boolean);
  if(new Set(ranges.map(r=>r.arrival+'|'+r.departure)).size>1)return null;
  let result=parseDateRange(text,now,timeZone);
  // Chat test 2026-11-16: "augusztus 10-től 3 éjszakára" was read as a day range 10→3 (invalid) and then dropped;
  // an invalid range now falls back to start date + night count.
  if(!result||!validIsoDate(result.departure)||result.departure<=result.arrival)result=singleDateWithNights(text,now)||result;
  if(!result)return null;
  if(/(?:jövőre|jovore|következő évben|next year|nächstes jahr|naslednje leto)/iu.test(text)&&result.inferredYear){
    const year=Number(new Intl.DateTimeFormat('en',{timeZone,year:'numeric'}).format(now))+1;
    const cross=result.departure.slice(0,4)!==result.arrival.slice(0,4);
    result={arrival:year+result.arrival.slice(4),departure:(year+(cross?1:0))+result.departure.slice(4),inferredYear:false};
  }
  if(!validIsoDate(result.arrival)||!validIsoDate(result.departure)||result.departure<=result.arrival)return null;
  return result;
}
export function phoneFromText(text=''){
  text=activeMessageText(text);
  const international=text.match(/\+\d(?:[ ()-]*\d){7,14}(?!\d)/u);
  if(international)return international[0].trim().replace(/\s+/g,' ');
  const labelled=text.match(/(?:telefon\p{L}*|phone|tel\.?|mobil\p{L}*)\s*[:：]?\s*((?:\d[ ()/-]*){8,15})/iu);
  if(labelled)return labelled[1].trim().replace(/[ /-]+$/u,'').replace(/\s+/g,' ');
  // Dátum és foglalási azonosító nem lehet elérhetőség.
  const scrubbed=text.replace(/\b20\d{2}[./-]\d{1,2}[./-]\d{1,2}\.?/gu,' ')
    .replace(/\b\d{1,2}[./-]\d{1,2}[./-]20\d{2}\b/gu,' ')
    .replace(/\b\d{1,2}\s*[-–]\s*\d{1,2}\s+20\d{2}\b/gu,' ')
    .replace(/(?:foglalási\s*(?:szám|azonosító)|booking\s*(?:id|number)|reservierungsnummer|številka rezervacije)\s*[:#]?\s*[\w-]+/giu,' ');
  const m=scrubbed.match(/(?<!\d)(?:0\d|\d{3})(?:[ ()-]*\d){6,11}(?!\d)/u);
  return m?m[0].trim().replace(/\s+/g,' '):null;
}
export function childAgesFromText(text=''){
  text=activeMessageText(text);
  const babies=babiesFromText(text);
  if(!babies)return childAgesWithoutBabies(text);
  return [...childAgesWithoutBabies(babies.strip(text)),...babies.ages];
}
function childAgesWithoutBabies(text=''){
  text=text.replace(/(?<!\p{L})(?:én|en|i am|ich bin|star sem)\s+\d{1,2}\s*(?:éves|eves|years? old|jahre alt|let)(?:\s+vagyok)?/giu,'');
  if(!/(?:gyerek|gyermek|child|children|kids?\b|kinder|kind\b|otrok|otroc)/iu.test(text))return [];
  const separate=[...text.matchAll(/\b(\d{1,2})\s*(?:éves|eves|years? old|jahre alt)\b/giu)];
  if(separate.length>1)return separate.map(m=>Number(m[1]));
  const ageList=text.match(/\b(?:aged|im\s+alter\s+von|star(?:a|i|e)?)\s+((?:\d{1,2})(?:\s*(?:,|and|und|in|és|es)\s*\d{1,2})*)/iu);
  if(ageList)return [...ageList[1].matchAll(/\d{1,2}/g)].map(m=>Number(m[0]));
  // Language test 2026-11-25: "The kids are 8" / "The kids are 8 and 5" / "Die Kinder sind 6" (ages given later).
  const areAges=text.match(/(?<!\p{L})(?:the\s+)?(?:kids|children|child|kid|die\s+kinder|das\s+kind|kinder)\s+(?:are|is|sind|ist)\s+((?:\d{1,2})(?:\s*(?:,|and|und)\s*\d{1,2})*)(?!\s*(?:fő|people|persons|personen))(?!\d)/iu);
  if(areAges)return [...areAges[1].matchAll(/\d{1,2}/g)].map(m=>Number(m[0]));
  const segments=[
    text.match(/\baged\s+([^.!?]{1,120})/iu)?.[1],
    text.match(/\bim\s+alter\s+von\s+([^.!?]{1,120}?)(?=\s+jahren?\b|[.!?]|$)/iu)?.[1],
    text.match(/\bstar(?:a|i|e)?\s+([^.!?]{1,120}?)(?=\s+let\b|[.!?]|$)/iu)?.[1],
    text.match(/\b(?:children|kids?|kinder|kindern|kind|gyerek\w*|gyermek\w*|(?:otrok|otroc)\w*)\b[^0-9.!?\n]{0,40}((?:\d{1,2}\s*(?:(?:,|and|und|in|és|es|meg)\s*)?){1,6})(?=\s*(?:years? old|years?|yrs?|y\.?o\.?|jahre(?:n)?(?: alt)?|évesek?|evesek?|let)\b)/iu)?.[1],
    text.match(/((?:\d{1,2}\s*(?:(?:,|és|es|meg)\s*)?){1,6})(?=\s+(?:évesek|éves|evesek|eves)\b)/iu)?.[1]
  ].filter(Boolean);
  for(const segment of segments){
    const nums=[...segment.matchAll(/\b\d{1,2}\b/gu)].map(m=>Number(m[0]));
    if(nums.length) return nums;
  }
  const m=text.match(/(?:gyerek\w*|gyermek\w*|children|kinder|(?:otrok|otroc)\w*)[^.!?\n]{0,80}?(\d{1,2})\s*(?:és|es|meg|,|and|und|in)\s*(\d{1,2})\s*(?:éves|eves|years? old|jahre alt|jahren?|let)/iu)
    || text.match(/(\d{1,2})\s*(?:és|es|meg|,|and|und|in)\s*(\d{1,2})\s*(?:éves|eves|years? old|jahre alt|jahren?|let)/iu);
  return m ? [Number(m[1]),Number(m[2])] : [];
}
export function requestedUnitsFromText(text=''){
  text=activeMessageText(text);
  const open=/\b(?:több|multiple|several|mehrere|več)\s+(?:szállás)?(?:egység\w*|faház\w*|ház\w*|apartman\w*|units?|cabins?|houses?|einheiten|enot\w*)\b/iu.test(text);
  const namedOpen=text.match(/(?<!\p{L})(?:több|multiple|several|mehrere|več)\s+(?:vip|családi|csaladi|del[uü](?:xe?|ksz)|osztott|family|familien\p{L}*|družinsk\p{L}*)\s+(?:faház\p{L}*|ház\p{L}*|apartman\p{L}*|cabins?|houses?|cottages?|hišk\p{L}*|koč\p{L}*)/iu);
  if(open||namedOpen) return {count:null,open:true,evidence:namedOpen?.[0]||text.match(/\b(?:több|multiple|several|mehrere|več)\s+(?:szállás)?(?:egység\w*|faház\w*|ház\w*|apartman\w*|units?|cabins?|houses?|einheiten|enot\w*)\b/iu)?.[0]||''};
  const values={egy:1,'1':1,két:2,kettő:2,'2':2,három:3,'3':3,négy:4,'4':4,öt:5,'5':5,hat:6,'6':6,one:1,two:2,three:3,four:4,five:5,six:6,ein:1,eine:1,zwei:2,drei:3,vier:4,'fünf':5,funf:5,sechs:6,en:1,ena:1,eno:1,dva:2,dve:2,tri:3,'štiri':4,stiri:4,pet:5,'šest':6,sest:6};
  const sized=text.match(/\b(egy|1|két|kettő|2|három|3|négy|4|one|two|three|four|ein|eine|zwei|drei|vier|en|ena|dva|dve|tri|štiri|stiri)\s*(?:db|darab)\s*(?:2|két|kettő)\s*[- ]?fős\s+(?:osztott\s+)?apartman\w*/iu);
  if(sized) return {count:values[sized[1].toLocaleLowerCase()]||0,open:false,evidence:sized[0]};
  // Codex 2026-12-21: "12 faházat szeretnék foglalni" lost the count; counts above six are kept so the central
  // decision flags them for the operator (party_or_units_out_of_range) instead of asking generically.
  const m=text.match(/(?<!(?:január|február|március|április|május|június|július|augusztus|szeptember|október|november|december|jan|febr?|márc|ápr|máj|jún|júl|aug|szept|okt|nov|dec)\.?\s{1,3})\b([1-9]\d|[7-9]|egy|1|két|kettő|2|három|3|négy|4|öt|5|hat|6|one|two|three|four|five|six|ein|eine|zwei|drei|vier|fünf|funf|sechs|en|ena|eno|dva|dve|tri|štiri|stiri|pet|šest|sest)\s+(?:külön\s*)?(?:db\s*)?(?:vip|családi|del[uü](?:xe?|ksz)|osztott|family|familien|družinsk\w*)?(?:\s*[-–]?\s*)(?:ház(?:at|ba|ban|ra|hoz)?|faház(?:at|ba|ban|ra|hoz)?|apartman(?:t|ba|ban|ra)?|egység(?:et|be)?|cabins?|houses?|units?|cottages?|häuser|hauser|einheiten|hišk\w*|hisk\w*|koč\w*|enot\w*)(?!\p{L})/iu);
  if(!m){
    // A single, specifically named cabin in singular form means one unit.
    // This must not turn a generic enquiry, a plural request or split-unit
    // combinations into an invented booking-unit count.
    const single=text.match(/(?<!\p{L})(?:vip|családi|csaladi|del[uü](?:xe?|ksz)|family|familien(?:haus|hütte)?|družinsk\p{L}*|különálló|kulonallo)\s+(?:faház(?:at|ba|ban|ra|hoz|ról)?|ház(?:at|ba|ban|ra|hoz|ról)?|apartman(?:t|ba|ban|ra)?|cabin|house|cottage|hiško|hiška|kočo|koča)(?!\p{L})/iu);
    const cabin=single?cabinFromText(text):null;
    if(single&&cabin&&!cabin.startsWith('?')&&cabin!=='Osztott')
      return {count:1,open:false,evidence:single[0]};
    return {count:0,open:false,evidence:''};
  }
  return {count:values[m[1].toLocaleLowerCase()]||Number(m[1])||0,open:false,evidence:m[0]};
}

export function pierPreferenceFromText(text=''){
  return /(?:saját|sajat|külön|kulon)\s+stég|stég\w*\s+(?:saját|sajat|külön|kulon)|(?:eigene[rmns]?|privat(?:e[rmns]?)?)\s+steg|(?:own|private)\s+(?:fishing\s+)?(?:pier|dock)|(?:lasten|zaseben)\s+pomol/iu.test(text);
}
export function languageFromText(text='',{conservative=false}={}){
  // Hungarian also uses ö/ü. Clear Hungarian words must not lose to the
  // German diacritic bonus alone (e.g. "faház ... között").
  const huScore=(text.match(/(?<!\p{L})(?:között|különbség|kemping|sátor|lakóaut|lakókocsi|jöhet|jövünk|mehet(?:ünk|nénk)|hozhat|vihet|szia|üdv|hali|lehet|van(?:nak)?(?!\p{L})|hány|hany(?!\p{L})|mennyi|érkez|erkez|horgász|horgasz|kutyá|parkol|házak|hazak|mikor|inkább|inkabb|mégis|megis|bocsi|köszi|kosz(?:i|onom)|rendben|szuper|lenne|leszünk|vagyunk|napijegy|etetőanyag|grillez|szeretn|erdekl|érdekl|faház|fahaz|szállás|szallas|felnőtt|felnott|gyermek|gyerek|fő|fo(?!\p{L})|dézsa|dezsa|mennénk|mennenk|jönnénk|jonnenk|ár|ára|mennyibe|éjszaka|jó napot|jo napot|foglal|lemond|köszön|koszon|kérem|kerem|sajnos|üdvözlettel|udvozlettel)\w*/giu)||[]).length
    // Owner 2026-12-10 camping question („Jöhetünk lakóautóval?”) was taken as German (ö/ü only): Hungarian „-hetünk/-hatunk”.
    + (/\p{L}(?:hetünk|hatunk|hetnénk|hatnánk|hetek|hatok)(?!\p{L})/iu.test(text)?1:0)
    // Owner 2026-12-21 („van-e kiadó / üres faház”): „Akad még üres ház?” was read as German (ü only).
    + (text.match(/(?<!\p{L})(?:akad|üres\p{L}*|kiadó|szabad\p{L}*|hely(?:\p{L}{0,4})(?!\p{L})|szob[aá]\p{L}*|betel\p{L}*|faház\p{L}*|ház(?!\p{L}))/giu)||[]).length
    // Owner 2026-12-23 (firewood questions): „Mivel tudunk tüzelni a dézsához?” and „Fát kell vinnünk?” were read as German (ü/á only).
    + (text.match(/(?<!\p{L})(?:mivel|kell(?:ene)?|tudunk|tudok|kapunk|vinn\p{L}*|hozn\p{L}*|dézs\p{L}*|tüzel\p{L}*|tűzif\p{L}*|fát|fával)(?!\p{L})/giu)||[]).length
    // ő and ű exist only in Hungarian among the supported languages.
    + (/[őű]/iu.test(text)?2:0);
  const deDiacritics=/[äß]/iu.test(text)||huScore===0&&/[öü]/iu.test(text)?2:0;
  const scores={
    hu:huScore,
    de:(text.match(/(?<!\p{L})(?:hallo|guten tag|servus|kostet|kosten|angel|wann|wlan|parkpl|danke|bitte|badezuber|zuber|stammgast|ist(?!\p{L})|familienhaus|haus(?!\p{L})|buchen|frei(?!\p{L})|sie(?!\p{L})|entschuldigung|lieber|wir sind|sind wir|wir möchten|haben sie|gibt|stornobeding|anzahlung|alles klar|passt|möchte|möchten|würde|würden|hätte|hätten|anfrage|unterkunft|buchung|gäste|personen|erwachsene|kinder|verfügbar|übernacht|preis|nächte|telefon|freundlichen grüßen|für|wäre|eigenem|möglich|darf|dürfen|hund|haustier|mitbringen|gibt es)\w*/giu)||[]).length
       + deDiacritics,
    en:(text.match(/(?<!\p{L})(?:is\s+(?:there|it)|what(?!\p{L})|time(?!\p{L})|the(?!\p{L})|we'?d like|apartment|hi(?!\p{L})|how much|how (?:many|long)|fishing|ticket|parking|can (?:we|i)|could (?:someone|you)|thanks|great|cool|sorry|actually|instead|kids|deposit|cancellation|we'?re|we'?ll|we are|looking for|sounds good|real person|returning|helipad|airport|would|booking|reservation|accommodation|guests|adults|children|available|availability|cabin|stay|nights?|price|please|phone|total price|thank you|aged|bring|dogs?|pets?|is there|do you)\w*/giu)||[]).length,
    si:(text.match(/(?<!\p{L})(?:dober dan|živjo|zivjo|ali(?!\p{L})|je(?!\p{L})|imate|stane|koliko|kdaj|parkirišč|parkirisc|psa(?!\p{L})|ponoči|lovi(?!\p{L})|kad(?!\p{L})|oprostite|raje|vseeno|nas je|nas bo|velja|popust|stalne|heliport|letališ|govorim|povratni|predplačil|odpoved|druzinsk|hisk|pozdravljeni|pozdrav|slovenščin|nadaljev|družinsk|hišk|masažn|nastanitev|rezervacij|oseb|odrasl|otrok|prosto|koča|ribolov|želimo|želeli|prosimo|sporočite|lahko|bivali|prihod|odhod|cena|noči|telefon|lastnim|pomolom|hvala|lep pozdrav)\w*/giu)||[]).length
       + ((text.match(/[čšž]/giu)||[]).length ? 2 : 0)
  };
  const best=Object.entries(scores).sort((a,b)=>b[1]-a[1]);
  // Conversation switching needs clearer evidence than single-message intake.
  // Mixed language signals and weak fragments keep the previous chat language.
  const lexicalScore=best[0][1]-(best[0][0]==='de'?deDiacritics:best[0][0]==='si'&&/[čšž]/iu.test(text)?2:0);
  if(conservative&&(best[1][1]>0||lexicalScore<2&&!/^(?:szia|pozdravljeni|guten tag)[!,.\s]*$/iu.test(text.trim())))return 'unknown';
  return best[0][1]>0 && best[0][1]>best[1][1] ? best[0][0] : 'unknown';
}
export function replySummary(language='hu', {arrival=null,departure=null,guests=null,adults:knownAdults=null,children=null,childAges=[],pier=false,hotTub=false,dog=false}={}){
  if(!arrival||!departure) return '';
  const fmtNumeric=iso=>{const [y,m,d]=iso.split('-');return `${d}.${m}.${y}`;};
  // Hungarian order is year.month.day. (e.g. 2026.11.13.); German and Slovene keep day.month.year.
  const fmtHungarian=iso=>{const [y,m,d]=iso.split('-');return `${y}.${m}.${d}.`;};
  const enMonths=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const fmtEnglish=iso=>{const [y,m,d]=iso.split('-');return `${Number(d)} ${enMonths[Number(m)-1]} ${y}`;};
  // Owner iPhone chat test 2026-11-15: dates known but party not yet - the reply now repeats the understood dates
  // (before, nothing showed that "December 12.-14." was understood).
  if(!guests)return {hu:`${fmtHungarian(arrival)} és ${fmtHungarian(departure)} között keresnek szállást.`,de:`Sie möchten vom ${fmtNumeric(arrival)} bis ${fmtNumeric(departure)} bei uns übernachten.`,
   en:`You would like to stay with us from ${fmtEnglish(arrival)} to ${fmtEnglish(departure)}.`,si:`Pri nas želite bivati od ${fmtNumeric(arrival)} do ${fmtNumeric(departure)}.`}[language]||'';
  const adults=Number.isInteger(knownAdults)?knownAdults:Number.isFinite(children)?Math.max(0,guests-children):null;
  const ageList=(lang)=>{
    if(!Array.isArray(childAges)||!childAges.length||childAges.length!==children) return '';
    if(childAges.length===1) return String(childAges[0]);
    const joiner={hu:' és ',de:' und ',en:' and ',si:' in '}[lang]||' and ';
    if(childAges.length===2) return childAges.join(joiner);
    return childAges.slice(0,-1).join(', ')+joiner+childAges.at(-1);
  };
  const siAdults=n=>{
    if(n===1)return '1 odrasla oseba';
    if(n===2)return '2 odrasli osebi';
    if(n===3||n===4)return `${n} odrasle osebe`;
    return `${n} odraslih oseb`;
  };
  // Slovene number agreement: 1 oseba, 2 osebi, 3-4 osebe, 5+ oseb (101/102/103-104 follow 1/2/3-4).
  const siPersons=n=>{const r=n%100;return `${n} ${r===1?'oseba':r===2?'osebi':r===3||r===4?'osebe':'oseb'}`;};
  const siChildren=n=>{
    if(n===1)return '1 otrok';
    if(n===2)return '2 otroka';
    if(n===3||n===4)return `${n} otroci`;
    return `${n} otrok`;
  };
  const packs={
    hu:{
      people:()=>children?`${guests} fő (${adults} felnőtt és ${children} gyermek${ageList('hu')?`, ${ageList('hu')} ${children===1?'éves':'évesek'}`:''})`:`${guests} fő${adults!==null?` (${adults} felnőtt)`:''}`,
      base:p=>`${fmtHungarian(arrival)} és ${fmtHungarian(departure)} között ${p} részére keresnek szállást.`,
      pier:'Ha lehetséges, saját / külön stéget kérnek.',
      hotTub:'Dézsát is szeretnének.',
      dog:'Kutyát is hoznának.'
    },
    de:{
      people:()=>children?`${guests} Personen (${adults} Erwachsene und ${children} ${children===1?'Kind':'Kinder'}${ageList('de')?` im Alter von ${ageList('de')} ${ageList('de')==='1'?'Jahr':'Jahren'}`:''})`:`${guests} Personen`,
      base:p=>`Sie möchten vom ${fmtNumeric(arrival)} bis ${fmtNumeric(departure)} mit ${p} bei uns übernachten.`,
      pier:'Wenn möglich, wünschen Sie ein Haus mit eigenem Steg.',
      hotTub:'Außerdem wünschen Sie ein Badefass / einen Whirlpool.',
      dog:'Sie möchten einen Hund mitbringen.'
    },
    en:{
      people:()=>children?`${guests} guests (${adults} adults and ${children} ${children===1?'child':'children'}${ageList('en')?`, aged ${ageList('en')}`:''})`:`${guests} guests`,
      base:p=>`You would like to stay with us from ${fmtEnglish(arrival)} to ${fmtEnglish(departure)} with ${p}.`,
      pier:'If possible, you would like a cabin with its own fishing pier.',
      hotTub:'You would also like a hot tub.',
      dog:'You would like to bring a dog.'
    },
    si:{
      people:()=>children?`${siPersons(guests)} (${siAdults(adults)} in ${siChildren(children)}${ageList('si')?`; starost ${children===1?'otroka':'otrok'}: ${ageList('si')} let`:''})`:siPersons(guests),
      base:p=>`Pri nas želite bivati od ${fmtNumeric(arrival)} do ${fmtNumeric(departure)}, skupaj ${p}.`,
      pier:'Če je mogoče, želite hiško z lastnim pomolom.',
      hotTub:'Želite tudi masažno / vročo kad.',
      dog:'S seboj želite pripeljati psa.'
    }
  };
  const pack=packs[language]||packs.hu;
  const extras=[pier?pack.pier:null,hotTub?pack.hotTub:null,dog?pack.dog:null].filter(Boolean).join(' ');
  return `${pack.base(pack.people())}${extras?' '+extras:''}`;
}

export function replyQuestions(language='hu', {needDates=false,needAdults=false,needChildStatus=false,needPhone=false,needCabin=false,needChildAge=false,guests=null}={}){
  const q={
    hu:{dates:'Kérjük, írja meg a pontos érkezési és távozási dátumot.',adults:'Kérjük, írja meg, hány felnőtt érkezik.',childStatus:'Kérjük, írja meg, érkezik-e gyermek is. Ha igen, kérjük, adja meg a gyermek(ek) életkorát is.',phone:'Megírna egy telefonszámot, amelyen elérhetjük?',cabin:'Melyik háztípust szeretné: VIP, Családi, Deluxe vagy Osztott?',cabinTwo:'Melyik háztípust szeretné: VIP, Családi, Deluxe, Osztott vagy Különálló 2 fős?',child:'Kérjük, írja meg a gyermek életkorát, több gyermek esetén mindegyikét.'},
    de:{dates:'Könnten Sie uns bitte das genaue An- und Abreisedatum nennen?',adults:'Wie viele Erwachsene reisen an?',childStatus:'Reisen auch Kinder mit? Falls ja, wie alt sind sie?',phone:'Könnten Sie uns bitte noch eine Telefonnummer mitteilen, unter der wir Sie erreichen können?',cabin:'Welchen Haustyp wünschen Sie: VIP, Familienhaus, Deluxe oder geteiltes Haus?',cabinTwo:'Welchen Haustyp wünschen Sie: VIP, Familienhaus, Deluxe, geteiltes Haus oder freistehende Hütte für 2 Personen?',child:'Wie alt sind die mitreisenden Kinder?'},
    en:{dates:'Could you please confirm the exact arrival and departure dates?',adults:'Could you please tell us how many adults will be staying?',childStatus:'Will any children be staying with you? If so, please let us know their ages.',phone:'Could you please send us a phone number where we can reach you?',cabin:'Which cabin type would you like: VIP, Family cabin, Deluxe or Split cabin?',cabinTwo:'Which cabin type would you like: VIP, Family cabin, Deluxe, Split cabin or the standalone 2-person cabin?',child:"Could you please tell us the children's ages?"},
    si:{dates:'Prosimo, sporočite točen datum prihoda in odhoda.',adults:'Prosimo, sporočite, koliko odraslih oseb bo prišlo.',childStatus:'Prosimo, sporočite, ali bodo z vami tudi otroci. Če bodo z vami otroci, prosimo navedite tudi njihovo starost.',phone:'Prosimo, sporočite telefonsko številko, na kateri ste dosegljivi.',cabin:'Kateri tip hiške želite: VIP, Družinska hiška, Deluxe ali Deljena hiška?',cabinTwo:'Kateri tip hiške želite: VIP, Družinska hiška, Deluxe, Deljena hiška ali samostojna hiška za 2 osebi?',child:'Prosimo, sporočite starost otrok.'}
  }[language]||null;
  if(!q) return [];
  const cabinQuestion=Number(guests)===2?q.cabinTwo:q.cabin;
  return [needDates&&q.dates,needAdults&&q.adults,needChildStatus&&q.childStatus,needChildAge&&q.child,needPhone&&q.phone,needCabin&&cabinQuestion].filter(Boolean);
}


function bookingQuestionFlags(text=''){
  const general=/(?:foglalási\s+(?:feltételek|szabályok)|hogyan\s+(?:lehet|tudok|tudunk)\s+foglalni|booking\s+(?:conditions|terms)|buchungsbedingungen|reservierungsbedingungen|rezervacijski\s+pogoji|pogoji\s+rezervacije)/iu.test(text);
  const depositAmount=general||/(?:mekkora(?:\s+az|\s+a)?|mennyi(?:\s+az|\s+a)?|hány\s*%)\s*(?:előleg|foglaló)|(?:előleg|foglaló)[^.!?\n]{0,80}(?:mekkora|mennyi|hány\s*%)|(?:how\s+much|what\s+percentage)[^.!?\n]{0,80}(?:deposit)|(?:deposit)[^.!?\n]{0,80}(?:how\s+much|what\s+percentage)|(?:wie\s+hoch|wie\s+viel)[^.!?\n]{0,80}(?:anzahlung)|(?:anzahlung)[^.!?\n]{0,80}(?:wie\s+hoch|wie\s+viel)|(?:kolikšno|koliko)[^.!?\n]{0,80}(?:predplačilo)|(?:predplačilo)[^.!?\n]{0,80}(?:kolikšno|koliko)/iu.test(text);
  const depositDeadline=general||/(?:hány\s+nap|mennyi\s+(?:nap|idő))[^.!?\n]{0,100}(?:előleg|foglaló)|(?:előleg|foglaló)[^.!?\n]{0,120}(?:mikor|meddig|határidő|hány\s+nap|mennyi\s+idő|befizet|átutal)|(?:when|how\s+soon)[^.!?\n]{0,100}(?:deposit)[^.!?\n]{0,60}(?:paid|due)?|(?:deposit)[^.!?\n]{0,100}(?:when|due|paid)|(?:wann|bis\s+wann)[^.!?\n]{0,100}(?:anzahlung)|(?:anzahlung)[^.!?\n]{0,100}(?:wann|fällig|bezahlt)|(?:kdaj|do\s+kdaj)[^.!?\n]{0,100}(?:predplačilo)|(?:predplačilo)[^.!?\n]{0,100}(?:kdaj|rok|plač)/iu.test(text);
  const cancellation=general||/(?:lemondási\s+(?:feltétel|szabály|határidő)|meddig[^.!?\n]{0,60}lemond|hány\s+nap[^.!?\n]{0,60}lemond|cancellation\s+(?:conditions|terms|deadline)|stornierungsbedingungen|stornofrist|pogoji\s+odpovedi|odpovedn(?:i|e)\s+pogoji)/iu.test(text);
  // Broader, accent-insensitive understanding (owner 2026-11-05): within one sentence a topic word and a
  // question/cue word in any order; slang and missing accents ("eloleg", "foglalot utalni") included.
  const sentences=foldText(text).split(/(?<=[.!?\n])/u);
  const has=(topic,cue)=>sentences.some(x=>topic.test(x)&&cue.test(x));
  const depositWord=/(?:eloleg\w*|foglalo\w*|elore\s+(?:kell\s+)?(?:fizet|utal)\w*|deposit|down\s*payment|anzahl\w*|predplacil\w*|akontacij\w*|placa\w*\s+ar[aoe]\b)/u;
  const amountCue=/(?:mekkora|mennyi(?!\s+ido)\w*|hany\s*(?:%|szazalek)|(?:^|\s)kell(?:-e)?\s+(?:\w+\s+)?(?:eloleg|foglalo)|szukseges|how\s+much|what\s+percentage|do\s+(?:we|i)\s+(?:need|have)\s+to|is\s+there|wie\s+(?:hoch|viel)|\bmuss\w*|koliko|kolik\w*|ali\s+je\s+treba)/u;
  const deadlineCue=/(?:meddig|mikorra|mikor\b|hatarid\w*|hany\s+nap\w*|mennyi\s+ido\w*|\bwhen\b|deadline|how\s+soon|by\s+when|bis\s+wann|\bwann\b|\bfrist|kdaj|\brok\b)/u;
  const cancelWord=/(?:lemond\w*|\ble\s+(?:\w+\s+){0,2}mond\w*|storn\w*|cancel\w*|odpoved\w*|visszakap\w*|visszajar\w*|refund\w*|ruckerstatt\w*)/u;
  const cancelCue=/(?:feltetel\w*|szabaly\w*|hatarid\w*|\bha\b|eseten|mi\s+van|lehet\w*|ingyenes\w*|mennyi\s+ido\w*|policy|terms|conditions|\bfree\b|\bif\b|\bback\b|bedingung\w*|kostenlos|\bfrist|pogoj\w*|brezplac\w*|\?)/u;
  return {general,
   depositAmount:depositAmount||has(depositWord,amountCue),
   depositDeadline:depositDeadline||has(depositWord,deadlineCue)||has(/(?:utal\w*|befizet\w*|fizet\w*)/u,/(?:meddig|mikorra|hatarid)/u)&&has(depositWord,/./u),
   cancellation:cancellation||has(cancelWord,cancelCue)};
}
// Lower-case, accents removed: "Előleg" -> "eloleg", "Dézsa" -> "dezsa", "plačati" -> "placati".
export function foldText(text=''){return String(text).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();}
function bookingPolicyLines(language='hu',original='',guests=null,rules=null){
  if(!rules) return [];
  const q=bookingQuestionFlags(original), lines=[];
  const lang=['hu','de','en','si'].includes(language)?language:'hu';
  if(q.depositAmount){
    const g=Number(guests);
    const knownGuests=Number.isSafeInteger(g)&&g>0;
    const validPercent=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>0&&Number(v)<=100;
    const underRaw=rules.depositPctUnder15Guests ?? rules.depositPct;
    const fromRaw=rules.depositPctFrom15Guests ?? rules.depositPct;
    const under15=validPercent(underRaw)?Number(underRaw):NaN;
    const from15=validPercent(fromRaw)?Number(fromRaw):NaN;
    const pct=knownGuests?(isLargeDepositGroup(g,rules)?from15:under15):null;
    const minLarge=Number.isSafeInteger(rules.depositLargeGroupMinGuests)?rules.depositLargeGroupMinGuests:16;
    // Owner-approved wording (2026-11-05).
    if(Number.isFinite(pct)) lines.push({
      hu:`Az előleg a szállásdíj ${pct}%-a.`,
      de:`Die Anzahlung beträgt ${pct}% des Übernachtungspreises.`,
      en:`The deposit is ${pct}% of the accommodation price.`,
      si:`Predplačilo znaša ${pct}% cene nastanitve.`
    }[lang]);
    else if(Number.isFinite(under15)&&Number.isFinite(from15)&&under15!==from15) lines.push({
      hu:`Az előleg ${minLarge-1} főig a szállásdíj ${under15}%-a, ${minLarge} főtől ${from15}%-a.`,
      de:`Die Anzahlung beträgt bis ${minLarge-1} Personen ${under15}% und ab ${minLarge} Personen ${from15}% des Übernachtungspreises.`,
      en:`The deposit is ${under15}% of the accommodation price for up to ${minLarge-1} guests and ${from15}% from ${minLarge} guests.`,
      si:`Predplačilo znaša do ${minLarge-1} oseb ${under15}%, od ${minLarge} oseb naprej pa ${from15}% cene nastanitve.`
    }[lang]);
  }
  if(q.depositDeadline&&rules.depositExactBoundaryRequiresReview===true)lines.push({
    hu:'A fizetési határidő az érkezésig hátralévő időtől függ: 14 napnál korábbi foglalásnál 7 nap, 14 napnál rövidebb időnél 24 óra. Pontosan 14 nap esetén külön emberi egyeztetés szükséges; a konkrét beérkezési határidőt visszaigazoljuk.',
    de:'Die Zahlungsfrist hängt vom Abstand zur Anreise ab: bei mehr als 14 Tagen 7 Tage, bei weniger als 14 Tagen 24 Stunden. Bei genau 14 Tagen ist eine gesonderte menschliche Prüfung erforderlich; den konkreten Zahlungseingangstermin bestätigen wir separat.',
    en:'The payment window depends on the time until arrival: 7 days when it is more than 14 days, and 24 hours when it is fewer than 14 days. Exactly 14 days requires separate human review; we confirm the exact receipt deadline separately.',
    si:'Rok plačila je odvisen od časa do prihoda: pri več kot 14 dneh je 7 dni, pri manj kot 14 dneh pa 24 ur. Pri natanko 14 dneh je potreben ločen človeški pregled; točen rok prejema plačila potrdimo posebej.'
  }[lang]);
  if(q.depositDeadline&&rules.depositExactBoundaryRequiresReview===false){
    const days=Math.round(Number(rules.depositNormalWindowHours)/24),hours=Number(rules.depositShortWindowHours),lead=Number(rules.depositLeadDaysBoundary);
    if([days,hours,lead].every(n=>Number.isFinite(n)&&n>0))lines.push({
      hu:`Az előleget a visszaigazolástól számított ${days} napon belül kell befizetni; ha az érkezésig legfeljebb ${lead} nap van hátra, ${hours} órán belül.`,
      de:`Die Anzahlung ist innerhalb von ${days} Tagen nach der Bestätigung zu zahlen; sind es bis zur Anreise höchstens ${lead} Tage, innerhalb von ${hours} Stunden.`,
      en:`The deposit is due within ${days} days of the confirmation; if arrival is at most ${lead} days away, within ${hours} hours.`,
      si:`Predplačilo je treba plačati v ${days} dneh od potrditve; če je do prihoda največ ${lead} dni, v ${hours} urah.`
    }[lang]);
  }
  if(q.depositDeadline&&rules.depositDueDays!==null&&rules.depositDueDays!==undefined&&rules.depositDueDays!==''&&Number.isFinite(Number(rules.depositDueDays))&&Number(rules.depositDueDays)>0){
    const days=Number(rules.depositDueDays);
    lines.push({
      hu:`Az előleget a foglalási szándék rögzítésétől számított ${days} napon belül kell befizetni; késedelem esetén munkatársunk tájékoztat a további lépésekről.`,
      de:`Die Anzahlung muss innerhalb von ${days} Tagen nach Erfassung der Buchungsabsicht eingehen; bei Verspätung informiert unser Team über die nächsten Schritte.`,
      en:`The deposit must be paid within ${days} days after the booking request is recorded; if it is late, our team will advise on next steps.`,
      si:`Predplačilo mora biti poravnano v ${days} dneh po evidentiranju namere rezervacije; ob zamudi vas bo naša ekipa obvestila o nadaljnjih korakih.`
    }[lang]);
  }
  if(q.general)lines.push({hu:'A foglalás az előleg beérkezése után válik véglegessé.',de:'Die Buchung wird erst nach Eingang der Anzahlung verbindlich.',en:'The booking becomes final once the deposit has been received.',si:'Rezervacija postane dokončna po prejemu predplačila.'}[lang]);
  // Owner-approved general cancellation sentence (2026-11-05); individual handling stays with the operator.
  if(q.cancellation&&rules.cancellationAutomaticPolicyVerified===false){
    const days=Number(rules.cancellationDaysUnder15Guests);
    if(Number.isFinite(days)&&days>0&&days===Number(rules.cancellationDaysFrom15Guests))lines.push({
      hu:`Az érkezés előtt legalább ${days} nappal történő lemondásnál az előleg nem vész el.`,
      de:`Bei einer Stornierung mindestens ${days} Tage vor der Anreise verfällt die Anzahlung nicht.`,
      en:`If you cancel at least ${days} days before arrival, the deposit is not forfeited.`,
      si:`Pri odpovedi najmanj ${days} dni pred prihodom predplačilo ne zapade.`
    }[lang]);
  }
  if(q.cancellation&&rules.cancellationAutomaticPolicyVerified!==false&&guests!==null&&guests!==undefined&&Number(guests)>0){
    const g=Number(guests);
    const days=g<15?Number(rules.cancellationDaysUnder15Guests):Number(rules.cancellationDaysFrom15Guests);
    if(rules[g<15?'cancellationDaysUnder15Guests':'cancellationDaysFrom15Guests']!==null&&rules[g<15?'cancellationDaysUnder15Guests':'cancellationDaysFrom15Guests']!==undefined&&rules[g<15?'cancellationDaysUnder15Guests':'cancellationDaysFrom15Guests']!==''&&Number.isFinite(days)&&days>=0){
      lines.push({
        hu:`${g<15?'15 fő alatti':'legalább 15 fős'} foglalásnál a lemondási határidő az érkezés előtt ${days} nap.`,
        de:`Bei Buchungen ${g<15?'mit weniger als 15 Personen':'mit mindestens 15 Personen'} beträgt die Stornierungsfrist ${days} Tage vor der Anreise.`,
        en:`For bookings ${g<15?'of fewer than 15 guests':'of at least 15 guests'}, the cancellation deadline is ${days} days before arrival.`,
        si:`Pri rezervacijah ${g<15?'za manj kot 15 oseb':'za najmanj 15 oseb'} je rok za odpoved ${days} dni pred prihodom.`
      }[lang]);
    }
  }
  return lines;
}


function operationalTopicLines(language='hu',original='',rules=null,caseContext=null){
  if(!rules||!original) return [];
  const lang=['hu','de','en','si'].includes(language)?language:'hu';
  const asks={
    electricity:/(?:áram|villany|mérőóra|electricity|power\s+consumption|strom|stromverbrauch|elektrik|elektrika)/iu.test(original),
    firewood:/(?:tűzifa|tüzifa|firewood|brennholz|drva)/iu.test(original),
    parking:/(?:parkol|parking|parkplatz|parkplätze|parkiriš|parkiris|\b(?:cars?|vehicles?)\b|\bautos?\b|\bvozil\w*\b)/iu.test(original),
    arrival:/(?:érkez|check[- ]?in|arriv|ankunft|anreise|prihod)/iu.test(original),
    departure:/(?:távoz|kijelentkez|check[- ]?out|what\s+time[^.!?\n]{0,40}(?:leave|departure)|abreise|abreisen|odhod)/iu.test(original),
    returning:/(?:törzsvend|visszatérő|korábban[^.!?\n]{0,80}(?:száll|járt)|returning\s+guest|stayed[^.!?\n]{0,100}(?:before|ago)|previous\s+stay|stammgast|schon[^.!?\n]{0,80}(?:bei\s+ihnen|übernachtet)|povratn|že[^.!?\n]{0,80}bivali)/iu.test(original),
    // Answer the pet fee when a pet is wanted or asked about, not when the guest explicitly declines one
    // ("we will not bring a dog"); the shared negation-aware request flag decides, a question always counts.
    pet:/(?:kuty|háziállat|macsk|cic[aá]|négylábú|dog|pets?\b|cats?\b|hund|katze|haustier|pes|ps(?:a|u|om|i|ov|oma)\b|mačk)/iu.test(original)&&(requestFlagsFromText(original).petRequested||
     /(?:kuty|háziállat|macsk|cic[aá]|négylábú|dog|pets?\b|cats?\b|hund|katze|haustier|pes|ps(?:a|u|om|i|ov|oma)\b|mačk)[^.!?\n]*\?/iu.test(original)),
    // Owner 2026-11-05: answer the hot tub only when the guest asks about it (a question in the tub
    // sentence or a price word), not when the tub is merely requested ("dézsát is szeretnénk").
    hotTub:foldText(original).split(/(?<=[.!?\n])/u).some(sentence=>/(?:dezs\w*|furdodezs\w*|hot[ -]?tub|whirlpool|jacuzzi|jakuzzi|badefass|badezuber|vroc\w*\s*kad|masaz\w*\s*kad)/u.test(sentence)
      &&(/\?/u.test(sentence)||/(?:mennyi|mennyibe|\bar[a]?\b|dij|price|cost|how\s+much|preis|kost|koliko|cena)/u.test(sentence)))
  };
  const lines=[];
  // Owner 2026-11-05: piers and adjacent cabins, one sentence each; never internal house numbers.
  // A named cabin's own jetty answer (cabin-descriptions.mjs, #9 7362405568) replaces the general pier line.
  if(/(?:steg\w*|stege\b|pier|dock|jetty|landing\s+stage|pomol\w*)/u.test(foldText(original))&&rules.pierPerHouse==='own'&&!cabinFactAnswers(original,lang).covers.has('pier'))lines.push({
    hu:'Minden faházhoz saját stég tartozik; az osztott apartmanoknál az emeleti C egységnek saját stégje van, az A és a B egység pedig egy stéget oszt meg.',
    de:'Zu jedem Haus gehört ein eigener Steg; bei den geteilten Apartments hat die obere Einheit C einen eigenen Steg, die Einheiten A und B teilen sich einen Steg.',
    en:'Every cabin has its own pier; in the split apartments the upstairs unit C has its own pier, and units A and B share one pier.',
    si:'Vsaka hiška ima svoj pomol; pri deljenih apartmajih ima zgornja enota C svoj pomol, enoti A in B pa si delita en pomol.'
  }[lang]);
  if(/(?:egymas\s+mell\w*|szomszedos\w*|kozel\w*\s+(?:egymashoz|legy\w*)|nebeneinander|benachbart|next\s+to\s+each\s+other|adjacent|neighbou?ring|side\s+by\s+side|drug\s+ob\s+drugem|poleg\s+drug\w*|sosednj\w*)/u.test(foldText(original))
    // not when the guest says it is NOT needed (sweep 2026-11-12: "nem szükséges, hogy egymás mellett legyenek")
    &&!/(?:nem\s+(?:szukseges|kell|kerjuk|baj|fontos)|not\s+(?:required|necessary|important)|do not need|doesn.t matter|nicht\s+(?:erforderlich|notig|noetig|wichtig)|ni\s+(?:potrebno|pomembno))[^.!?]{0,65}(?:egymas\s*mell|szomszed|kulon\s+haz|adjacent|next to|separate|nebeneinander|getrennt|sosed|drug\s+ob)/u.test(foldText(original)))lines.push({
    hu:'A szomszédos elhelyezést külön ellenőrizzük.',
    de:'Eine Unterbringung nebeneinander prüfen wir gesondert.',
    en:'We will check separately whether adjacent cabins are possible.',
    si:'Sosednjo namestitev preverimo posebej.'
  }[lang]);
  if(asks.electricity&&rules.electricitySettlement==='metered_separate') lines.push({
    hu:'Az áramfogyasztás külön fizetendő a tényleges fogyasztás alapján; a pontos végösszeg a mérőállás után állapítható meg.',
    de:'Der Stromverbrauch wird separat nach dem tatsächlichen Verbrauch berechnet; der genaue Betrag steht erst nach dem Ablesen des Zählers fest.',
    en:'Electricity is charged separately according to actual consumption; the exact amount can only be determined after the meter is read.',
    si:'Elektrika se obračuna posebej glede na dejansko porabo; natančen znesek je mogoče določiti šele po odčitku števca.'
  }[lang]);
  if(asks.firewood&&rules.firewood==='surcharge_price_unverified') lines.push({
    hu:'Tűzifa elérhető felár ellenében; a pontos díjat még kezelői ellenőrzéssel kell megerősíteni.',
    de:'Brennholz ist gegen Aufpreis erhältlich; der genaue Preis muss noch vom Betreiber bestätigt werden.',
    en:'Firewood is available for an additional charge; the exact fee still needs to be confirmed by the operator.',
    si:'Drva so na voljo z doplačilom; natančno ceno mora še potrditi upravljavec.'
  }[lang]);
  // Answered unless the case itself already holds a parking line (sweep 2026-11-12: email path never answered it).
  if(!caseContext?.extraLines?.some(l=>/(?:parkol|parking|parkpl|parkir)/iu.test(String(l)))&&asks.parking&&rules.parking==='available_large_group_review') lines.push({
    hu:'Parkolási lehetőség biztosított; több autó esetén a rendelkezésre álló helyet külön ellenőrizzük.',
    de:'Parkmöglichkeiten sind vorhanden; bei mehreren Fahrzeugen prüfen wir die verfügbaren Stellplätze separat.',
    en:'Parking is available; for several vehicles we will confirm the available spaces separately.',
    si:'Parkiranje je na voljo; pri več vozilih posebej preverimo razpoložljiva parkirna mesta.'
  }[lang]);
  const arrivalMatch=
    original.match(/(?:érkez|check[- ]?in|arriv|ankunft|anreise|prihod)[^!?\n]{0,80}?(?<!\d)((?:[01]?\d|2[0-3])[:.][0-5]\d)(?!\d)(?:\s*(AM|PM)\b)?/iu)
    || original.match(/(?<!\d)((?:[01]?\d|2[0-3])[:.][0-5]\d)(?!\d)(?:\s*(AM|PM)\b)?[^!?\n]{0,40}(?:érkez|check[- ]?in|arriv|ankunft|anreise|prihod)/iu);
  let arrivalTime=arrivalMatch?.[1];
  if(arrivalTime&&arrivalMatch[2]){
    const [h,m]=arrivalTime.split(/[:.]/u).map(Number);
    if(h>=1&&h<=12)arrivalTime=String(h%12+(arrivalMatch[2].toUpperCase()==='PM'?12:0)).padStart(2,'0')+':'+String(m).padStart(2,'0');
    else arrivalTime=null;
  }
  if(asks.arrival&&rules.reception24h&&arrivalTime) lines.push({
    hu:`Az érkezés ${arrivalTime}-kor megoldható; 24 órás portaszolgálat működik.`,
    de:`Eine Anreise gegen ${arrivalTime} ist möglich; es gibt einen 24-Stunden-Portierdienst.`,
    en:`Arrival at around ${arrivalTime} is possible; there is 24-hour reception/porter service.`,
    si:`Prihod okoli ${arrivalTime} je mogoč; na voljo je 24-urna receptorska/portirska služba.`
  }[lang]);
  else if(asks.arrival&&rules.checkinFrom) lines.push({
    hu:`A szállás elfoglalása az érkezés napján ${rules.checkinFrom}-tól lehetséges.`,
    de:`Am Anreisetag ist der Check-in ab ${rules.checkinFrom} Uhr möglich.`,
    en:`On the day of arrival, check-in is available from ${rules.checkinFrom}.`,
    si:`Na dan prihoda je prijava mogoča od ${rules.checkinFrom} dalje.`
  }[lang]);
  if(asks.departure&&rules.checkoutBy) lines.push({
    hu:`A szállást a távozás napján ${rules.checkoutBy}-ig kell elhagyni.`,
    de:`Am Abreisetag ist die Unterkunft bis ${rules.checkoutBy} Uhr zu verlassen.`,
    en:`On the day of departure, the accommodation must be vacated by ${rules.checkoutBy}.`,
    si:`Na dan odhoda je treba nastanitev zapustiti do ${rules.checkoutBy}.`
  }[lang]);
  if(asks.returning&&Number.isFinite(Number(rules.returningGuestDiscountPct))&&Number.isFinite(Number(rules.returningGuestLookbackDays))){
    const pct=Number(rules.returningGuestDiscountPct),days=Number(rules.returningGuestLookbackDays);
    lines.push({
      hu:`A visszatérő vendég kedvezmény lehetséges mértéke ${pct}%, ha az előző tartózkodás utolsó napja ${days} napon belül volt és a vendég szerepel a vendégkönyvben. Ezt a korábbi foglalás alapján külön ellenőrizni kell; a kedvezményt most nem alkalmazzuk automatikusan.`,
      de:`Für wiederkehrende Gäste kann ein Rabatt von ${pct}% gelten, wenn der letzte Aufenthalt höchstens ${days} Tage zurückliegt und der Gast im Gästebuch geführt wird. Dies muss anhand der früheren Buchung separat geprüft werden; der Rabatt wird nicht automatisch angewendet.`,
      en:`A returning-guest discount of ${pct}% may apply if the last day of the previous stay was within ${days} days and the guest is recorded in the guest book. This must be checked against the previous booking; the discount is not applied automatically.`,
      si:`Za povratne goste je lahko na voljo ${pct}% popust, če je bil zadnji dan prejšnjega bivanja v zadnjih ${days} dneh in je gost vpisan v knjigo gostov. To je treba posebej preveriti po prejšnji rezervaciji; popust se ne uporabi samodejno.`
    }[lang]);
  }
  if(asks.pet&&rules.petAllowedForFee){
    const petFee=Number(rules.petFeeHufPerPetPerDay);
    const hasVerifiedPetFee=rules.petFeeVerified&&Number.isFinite(petFee)&&petFee>=0;
    const feeText=hasVerifiedPetFee?String(petFee).replace(/\B(?=(\d{3})+(?!\d))/g,' '):null;
    // Owner 2026-11-29: the central pet sentence (terms + 2026/2027 fee), the same in every channel.
    lines.push(hasVerifiedPetFee?guestFact('pets',lang):{hu:'Háziállat hozható térítés ellenében; a pontos díjat kezelői ellenőrzéssel kell megerősíteni.',de:'Haustiere sind gegen Aufpreis erlaubt; die genaue Gebühr muss vom Betreiber bestätigt werden.',en:'Pets are allowed for an additional charge; the exact fee must be confirmed by the operator.',si:'Hišni ljubljenčki so dovoljeni z doplačilom; natančno pristojbino mora potrditi upravljavec.'}[lang]);
  }
  // The detailed console adds its own case-specific tub line (availability, approved fee); do not repeat it.
  const caseTubLine=caseContext?.extraLines?.some(line=>/(?:dézs|badefass|hot tub|masažn)/iu.test(line));
  if(!caseTubLine&&asks.hotTub&&rules.hotTubAvailabilityRequiresCheck){
    lines.push(hotTubSentence(lang,rules.hotTubFeeVerified===true));
  }
  return lines;
}


function pricingTopicLines(language='hu',original='',arrival=null,departure=null,rules=null){
  const lang=['hu','de','en','si'].includes(language)?language:'hu';
  const lines=[];
  const asksSeason=/(?:szezonfelár|főszezon|seasonal\s+surcharge|high[- ]season|saisonaufschlag|hoch saison|sezonsk\w*\s+doplačil)/iu.test(original);
  const asksTax=/(?:idegenforgalmi\s+adó|ifa\b|tourist\s+tax|tourism\s+tax|kurtaxe|turističn\w*\s+tak)/iu.test(original);
  const asksAlternative=/(?:ha[^.!?\n]{0,80}nem[^.!?\n]{0,80}(?:elérhető|szabad)|if[^.!?\n]{0,80}not\s+available|alternative\s+(?:cabin|accommodation)|another\s+suitable|alternative\s+unterkunft|falls[^.!?\n]{0,80}nicht\s+verfügbar|druga\s+nastanitev|alternativn\w*\s+nastanitev)/iu.test(original);
  if(asksSeason&&rules&&Number.isFinite(Number(rules.highSeasonSurchargePct))){
    const pct=Number(rules.highSeasonSurchargePct);
    let overlaps=null;
    if(/^\d{4}-\d{2}-\d{2}$/.test(arrival||'')&&/^\d{4}-\d{2}-\d{2}$/.test(departure||'')&&rules.highSeasonStart&&rules.highSeasonEnd){
      const year=arrival.slice(0,4);
      const start=`${year}-${rules.highSeasonStart}`, end=`${year}-${rules.highSeasonEnd}`;
      overlaps=arrival<=end && departure>start;
    }
    if(overlaps===false) lines.push({
      hu:`A megadott időszak nem esik a ${pct}%-os főszezoni felár időszakába.`,
      de:`Der angegebene Zeitraum liegt nicht im Zeitraum des ${pct}%-Saisonaufschlags.`,
      en:`The requested dates are outside the period with the ${pct}% high-season surcharge.`,
      si:`Izbrani termin je zunaj obdobja ${pct}% sezonskega doplačila.`
    }[lang]);
    else if(overlaps===true) lines.push({
      hu:`A megadott időszak érinti a ${pct}%-os főszezoni felár időszakát; ez a szállásdíjra vonatkozik, a dézsára nem.`,
      de:`Der angegebene Zeitraum überschneidet sich mit dem ${pct}%-Saisonaufschlag; dieser gilt für die Unterkunft, nicht für das Badefass.`,
      en:`The requested dates overlap the ${pct}% high-season surcharge period; it applies to accommodation, not to the hot tub.`,
      si:`Izbrani termin se prekriva z obdobjem ${pct}% sezonskega doplačila; velja za nastanitev, ne za vročo kad.`
    }[lang]);
    else lines.push({
      hu:`A főszezoni felár ${pct}%; a pontos alkalmazását a megadott dátumok alapján ellenőrizzük.`,
      de:`Der Saisonaufschlag beträgt ${pct}%; die genaue Anwendung prüfen wir anhand der Reisedaten.`,
      en:`The high-season surcharge is ${pct}%; its exact application will be checked against the requested dates.`,
      si:`Sezonsko doplačilo znaša ${pct}%; natančno uporabo preverimo glede na izbrane datume.`
    }[lang]);
  }
  if(asksTax&&rules&&Number.isFinite(Number(rules.tourismTaxAdultNightlyHuf))){
    const tax=Number(rules.tourismTaxAdultNightlyHuf).toLocaleString('hu-HU');
    lines.push({
      hu:`Az idegenforgalmi adó jelenlegi beállított összege ${tax} Ft / felnőtt / éjszaka; a végösszegben ezt is külön ellenőrizzük.`,
      de:`Die aktuell hinterlegte Kurtaxe beträgt ${tax} Ft pro Erwachsenem und Nacht; sie wird in der Gesamtsumme separat geprüft.`,
      en:`The currently configured tourist tax is ${tax} HUF per adult per night; it will also be checked separately in the final total.`,
      si:`Trenutno nastavljena turistična taksa je ${tax} HUF na odraslo osebo na noč; posebej jo preverimo tudi v končnem znesku.`
    }[lang]);
  }
  if(asksAlternative) lines.push({
    hu:'Ha a kért háztípus nem elérhető, másik megfelelő faházat vagy több apartmanból álló elhelyezést is javasolhatunk az adott időpontban elérhető lehetőségek közül.',
    de:'Falls der gewünschte Haustyp nicht verfügbar ist, prüfen wir auch einen passenden anderen Haustyp oder eine Kombination mehrerer Einheiten; einen Vorschlag machen wir erst anhand der tatsächlichen Verfügbarkeit.',
    en:'If the requested cabin type is unavailable, we will also check another suitable cabin type or a combination of units; any suggestion will be based on actual availability.',
    si:'Če želeni tip hiške ni na voljo, preverimo tudi drug primeren tip ali kombinacijo več enot; predlog podamo šele na podlagi dejanske razpoložljivosti.'
  }[lang]);
  return lines;
}

function cabinDisplayName(cabin,language='hu'){
  const lang=['hu','de','en','si'].includes(language)?language:'hu';
  const names={
    'Családi':{hu:'Családi',de:'Familienhaus',en:'Family cabin',si:'Družinska hiška'},
    'Osztott':{hu:'Osztott',de:'Geteiltes Haus',en:'Split cabin',si:'Deljena hiška'},
    'Különálló 2 fős':{hu:'Különálló 2 fős',de:'Freistehende Hütte für 2 Personen',en:'Standalone 2-person cabin',si:'Samostojna hiška za 2 osebi'}
  };
  return names[cabin]?.[lang]||cabin;
}

// Whole houses only. A split (A+C, B+C, A+B+C) or several houses is never offered up front for a
// single-house request: alternatives need verified unavailability first (AGENTS.md). 9+ guests: null.
export function capacityOptionText(guests,language='hu'){
  const lang=['hu','de','en','si'].includes(language)?language:'hu';
  const g=Number(guests);
  const family=cabinDisplayName('Családi',lang);
  if(g<=6)return `Deluxe, ${family}, VIP`;
  if(g===7)return `${family}, VIP`;
  if(g===8)return family;
  return null;
}

// One short hot-tub sentence for every channel (owner principle 2026-11-04). The tariff comes only from
// BUSINESS.hotTubRentalRules (owner 2026-12-06: the hot tub fee is paid on site); without the confirmation flag no amount is ever stated.
export function hotTubSentence(lang='hu',priced=BUSINESS.operationalRules.hotTubFeeVerified===true){
  const t=BUSINESS.hotTubRentalRules,ft=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' Ft';
  const l=['hu','de','en','si'].includes(lang)?lang:'hu';
  return (priced?{
    hu:`Dézsa külön bérelhető: ${ft(t.baseHufPer24Hours)}/24 óra ${t.includedPeople} főig, felette +${ft(t.extraPersonHufPer24Hours)}/fő, a díjat a helyszínen kell rendezni; a szabad időpontot külön ellenőrizzük.`,
    de:`Das Badefass kann separat gemietet werden: ${ft(t.baseHufPer24Hours)}/24 Stunden bis ${t.includedPeople} Personen, darüber +${ft(t.extraPersonHufPer24Hours)}/Person, zahlbar vor Ort; den freien Termin prüfen wir gesondert.`,
    en:`The hot tub can be rented separately: ${ft(t.baseHufPer24Hours)}/24 hours for up to ${t.includedPeople} guests, then +${ft(t.extraPersonHufPer24Hours)} per person, payable on site; we will check the free time slot separately.`,
    si:`Masažno kad lahko najamete posebej: ${ft(t.baseHufPer24Hours)}/24 ur za največ ${t.includedPeople} oseb, nato +${ft(t.extraPersonHufPer24Hours)}/osebo, plačljivo na kraju samem; prost termin preverimo posebej.`
  }:{
    hu:'Dézsa külön bérelhető; a szabad időpontot és a díjat külön ellenőrizzük.',
    de:'Das Badefass kann separat gemietet werden; freien Termin und Preis prüfen wir gesondert.',
    en:'The hot tub can be rented separately; we will check the free time slot and the charge separately.',
    si:'Masažno kad lahko najamete posebej; prost termin in ceno preverimo posebej.'
  })[l];
}

export function buildReplyDraft({language='hu',name=null,original='',arrival=null,departure=null,guests=null,adults=null,children=null,childAges=[],phone=null,cabin='? – emberi döntésre vár',pier=false,hotTub=false,dog=false,intent='booking_request',brandName='Sárberki Horgásztó',bookingRules=null,operationalRules=null,pricingRules=null,knowledgeLines=[],caseContext=null,approvedPaymentContext=null,approvedCancellationContext=null}={}){
  original=activeMessageText(original);
  const lang=['hu','de','en','si'].includes(language)?language:'hu';
  const flags=requestFlagsFromText(original);
  if(/kuty|dog|hund|\\bpes\\b|\\bpsa\\b/iu.test(original)) dog=flags.petRequested;
  if(/dézs|dezsa|hot.?tub|badefass|whirlpool/iu.test(original)) hotTub=flags.hotTubRequested;

  const resolvedName=name?.trim()||nameFromText(original);
  const nameParts=resolvedName?.replace(/^["']|["']$/gu,'').split(/\s+/u).filter(Boolean)||[];
  const lastNamePart=nameParts.at(-1)||'';
  // A signed test name such as "Teszt Vendég" must not become "Kedves Vendég!".
  // Preserve a meaningful full salutation when the final token is a generic label.
  // A family signature ("Familie Müller", "Nagy család", "Smith family") keeps the whole name.
  const familySigned=nameParts.length>1&&nameParts.some(part=>/^(?:család|csalad|familie|family|družina|druzina)$/iu.test(part));
  // Hungarian name order (family name first) only for a Hungarian guest: the Hungarian operator copy of an
  // English/German/Slovene letter keeps the given name ("John Smith" -> "Kedves John!").
  const hungarianOrder=lang==='hu'&&!['en','de','si'].includes(languageFromText(original,{conservative:true}));
  const first=nameParts.length?(familySigned||lang==='hu'&&/^(?:vendég(?:ünk)?|érdeklődő)$/iu.test(lastNamePart)?nameParts.join(' '):(hungarianOrder?lastNamePart:nameParts[0])):null;
  // Owner 2026-11-24: Hungarian letters greet everyone with „Tisztelt” – with the full name for a Hungarian guest
  // ("Tisztelt Kovács Anna!"), never a gender guess.
  const huName=first&&hungarianOrder&&nameParts.length>1?nameParts.join(' '):first;
  const greetings={hu:huName?`Tisztelt ${huName}!`:'Tisztelt Vendégünk!',de:first?`Guten Tag, ${first}!`:'Guten Tag!',en:first?`Dear ${first},`:'Dear Guest,',si:first?`Pozdravljeni, ${first}!`:'Pozdravljeni!'};
  const intros={hu:'Köszönjük érdeklődését.',de:'Vielen Dank für Ihre Anfrage.',en:'Thank you for your enquiry.',si:'Hvala za vaše povpraševanje.'};
  const closings={hu:'Üdvözlettel:',de:'Mit freundlichen Grüßen',en:'Kind regards,',si:'Lep pozdrav'};
  const titles={
    hu:{stay:'Szállás',extras:'Kiegészítő információk',price:'Ár és díjak',fishing:'Horgászat',booking:'Foglalási feltételek',missing:'Az ajánlathoz még szükségünk van'},
    de:{stay:'Unterkunft',extras:'Weitere Informationen',price:'Preis und Gebühren',fishing:'Angeln',booking:'Buchungsbedingungen',missing:'Noch benötigte Angaben'},
    en:{stay:'Accommodation',extras:'Additional information',price:'Price and charges',fishing:'Fishing',booking:'Booking terms',missing:'Details still needed'},
    si:{stay:'Nastanitev',extras:'Dodatne informacije',price:'Cena in doplačila',fishing:'Ribolov',booking:'Pogoji rezervacije',missing:'Podatki za dopolnitev'}
  }[lang];

  if(intent==='cancellation_request'||intent==='modification_request'){
    const action={hu:intent==='cancellation_request'?'lemondási':'foglalásmódosítási',de:intent==='cancellation_request'?'Stornierungs':'Änderungs',en:intent==='cancellation_request'?'cancellation':'booking change',si:intent==='cancellation_request'?'odpovedi':'spremembe rezervacije'}[lang]||'foglalási';
    const received={hu:`Megkaptuk a ${action} kérelmét. Hamarosan pontos visszajelzést adunk.`,de:`Wir haben Ihre ${action}anfrage erhalten und prüfen sie.`,en:`We have received your ${action} request and will review it.`,si:`Prejeli smo vašo zahtevo za ${action} in jo bomo preverili.`}[lang];
    let approvedCancellationLine='';
    if(intent==='cancellation_request' && approvedCancellationContext?.ownerApproved===true && approvedCancellationContext?.bookingConfirmed===true && approvedCancellationContext?.depositReceived===true){
      const assessment=shortNoticeCancellationAssessment({
        bookingDate:approvedCancellationContext.bookingDate,
        arrivalDate:approvedCancellationContext.arrivalDate,
        cancellationDate:approvedCancellationContext.cancellationDate,
        depositPct:approvedCancellationContext.depositPct
      });
      if(assessment.status==='policy_applies'){
        approvedCancellationLine=(assessment.depositForfeitedOnCancellation?{
          hu:'A tulajdonos által jóváhagyott tájékoztatás szerint a befizetett előleg a lemondási feltételek alapján nem jár vissza. A lemondás feldolgozása külön történik.',
          de:'Laut der vom Eigentümer freigegebenen Auskunft wird die geleistete Anzahlung gemäß den Stornobedingungen nicht erstattet. Die Stornierung wird gesondert bearbeitet.',
          en:'According to the owner-approved information, the deposit already received is non-refundable under the cancellation terms. The cancellation is processed separately.',
          si:'V skladu z informacijami, ki jih je odobril lastnik, se že prejeto predplačilo po pogojih odpovedi ne vrača. Odpoved se obravnava ločeno.'
        }:{
          hu:'A tulajdonos által jóváhagyott tájékoztatás szerint a legalább 14 nappal az érkezés előtti lemondás miatt a befizetett előleg nem vész el. A lemondás és az esetleges visszafizetés külön feldolgozást igényel; ez a tájékoztatás nem igazol végrehajtott visszafizetést vagy foglalástörlést.',
          de:'Laut der vom Eigentümer freigegebenen Auskunft verfällt die geleistete Anzahlung bei einer Stornierung mindestens 14 Tage vor der Anreise nicht. Stornierung und eine etwaige Erstattung werden gesondert bearbeitet; diese Auskunft bestätigt weder eine ausgeführte Erstattung noch eine erfolgte Stornierung.',
          en:'According to the owner-approved information, the deposit already received is not forfeited when cancellation is at least 14 days before arrival. Cancellation and any refund require separate processing; this information does not confirm an executed refund or reservation cancellation.',
          si:'V skladu z informacijami, ki jih je odobril lastnik, že prejeto predplačilo pri odpovedi najmanj 14 dni pred prihodom ne zapade. Odpoved in morebitno vračilo se obravnavata ločeno; to obvestilo ne potrjuje izvedenega vračila ali odpovedi rezervacije.'
        })[lang];
      }
    }
    return `${greetings[lang]}\n\n${received}${approvedCancellationLine?'\n\n'+approvedCancellationLine:''}\n\n${closings[lang]}\n${brandName}`;
  }

  const mismatch=Number.isInteger(guests)&&Number.isInteger(adults)&&Number.isInteger(children)&&guests!==adults+children;
  const summary=mismatch?'':replySummary(lang,{arrival,departure,guests,adults,children,childAges,pier,hotTub,dog});
  const needCabin=!cabin||String(cabin).startsWith('?')||cabinFromText(String(cabin)).startsWith('?');
  const needDates=!arrival||!departure;
  const mustClarifyCabin=needCabin&&cabinClarificationRequired(original,guests);
  const canRecommendByCapacity=needCabin&&!mustClarifyCabin&&!needDates&&Number.isInteger(Number(guests))&&Number(guests)>0;
  const derivedAdults=(children!==null&&children!==undefined&&children!==''&&Number.isInteger(Number(guests))&&Number.isInteger(Number(children))&&Number(children)>=0&&Number(guests)>=Number(children)&&!mismatch)?Number(guests)-Number(children):null;
  const effectiveAdults=(Number.isInteger(Number(adults))&&Number(adults)>0)?Number(adults):derivedAdults;
  const needAdults=!(Number.isInteger(effectiveAdults)&&effectiveAdults>0);
  const childStatusKnown=children!==null&&children!==undefined&&children!==''&&Number.isInteger(Number(children))&&Number(children)>=0;
  const needChildStatus=!childStatusKnown && needAdults;
  const needChildAge=childStatusKnown&&Number(children)>0&&childAges.length<Number(children);
  const questions=replyQuestions(lang,{needDates,needAdults,needChildStatus,needPhone:!phone,needCabin:needCabin&&!canRecommendByCapacity,needChildAge,guests});
  if(needChildAge&&childAges.length){
    const count=Number(children)-childAges.length;
    const replacement={hu:`A már megadott életkorokat rögzítettük. Kérjük, írja meg még a fennmaradó ${count} gyermek életkorát.`,de:`Die genannten Altersangaben sind erfasst. Bitte nennen Sie noch das Alter der übrigen ${count} Kinder.`,en:`We have recorded the ages provided. Please tell us the ages of the remaining ${count} children.`,si:`Navedene starosti smo zabeležili. Prosimo, navedite še starost preostalih ${count} otrok.`}[lang];
    const childQuestion=replyQuestions(lang,{needChildAge:true})[0];const index=questions.indexOf(childQuestion);if(index>=0)questions[index]=replacement;
  }
  if(mismatch) questions.unshift({hu:'Kérjük, pontosítsa a létszámot: az összlétszám eltér a megadott felnőttek és gyermekek összegétől.',de:'Bitte klären Sie die Personenzahl: Die Gesamtzahl stimmt nicht mit der Zahl der Erwachsenen und Kinder überein.',en:'Please clarify the party size: the total differs from the number of adults and children.',si:'Prosimo, pojasnite število gostov: skupno število se ne ujema s številom odraslih in otrok.'}[lang]);

  const stayLines=[];
  let provisionalStayLine=null;
  if(summary) stayLines.push(summary);
  if(!needCabin){
    const displayCabin=cabinDisplayName(cabin,lang);
    stayLines.push({hu:`A kért háztípus: ${displayCabin}.`,de:`Gewünschter Haustyp: ${displayCabin}.`,en:`Requested cabin type: ${displayCabin}.`,si:`Želeni tip hiške: ${displayCabin}.`}[lang]);
  }else if(canRecommendByCapacity){
    const options=capacityOptionText(guests,lang);
    if(options===null)stayLines.push({
      hu:`${guests} fő egy házban nem fér el; több ház együttes foglalásával tudjuk elhelyezni Önöket. Kérjük, jelezze, ha ez megfelel; a szabad lehetőségeket a kért időszakra ellenőrizzük.`,
      de:`${guests} Personen passen nicht in ein Haus; wir können Sie in mehreren Häusern zusammen unterbringen. Bitte teilen Sie uns mit, ob das für Sie passt; die freien Möglichkeiten prüfen wir für den gewünschten Zeitraum.`,
      en:`${guests} guests cannot stay in a single cabin; we can accommodate you in several cabins booked together. Please let us know if this suits you; we will check what is available for your dates.`,
      si:`${guests} oseb ne more bivati v eni hiški; namestimo vas lahko v več hiškah skupaj. Prosimo, sporočite, ali vam to ustreza; proste možnosti za vaš termin preverimo.`
    }[lang]);
    else stayLines.push({
      hu:`A megadott létszám alapján ezek az elhelyezések jöhetnek szóba: ${options}. A ténylegesen szabad lehetőségeket a kért időszakra ellenőrizzük.`,
      de:`Für die angegebene Personenzahl kommen folgende Unterkünfte infrage: ${options}. Die tatsächlich freien Möglichkeiten prüfen wir für den gewünschten Zeitraum.`,
      en:`For the stated party size, these accommodation options can work: ${options}. We will check which of them are actually available for the requested dates.`,
      si:`Za navedeno število gostov pridejo v poštev naslednje možnosti: ${options}. Za izbrani termin preverimo, katere so dejansko proste.`
    }[lang]);
    provisionalStayLine=stayLines.at(-1);
  }

  const asksAvailability=/(?:szabad|elérhető|van[- ]?e .*szállás|van.*hely|available|frei|prosto|verfügbar|razpolož)/iu.test(original)||AVAILABILITY_RE.test(original);
  const cabinNamed=typeof cabin==='string'&&cabin.trim()!==''&&!cabin.trim().startsWith('?');
  const asksPrice=/(?:mennyi|mennyibe|ár|ára|árat|price|cost|kosten|preis|cena)/iu.test(original);
  if(asksAvailability&&!canRecommendByCapacity) stayLines.push({
    hu:'A kért faház elérhetőségét külön visszaigazoljuk.',
    de:'Wir bestätigen die Verfügbarkeit des gewünschten Hauses gesondert.',
    en:'We will confirm availability of your requested cabin separately.',
    si:'Razpoložljivost želene hiške bomo potrdili posebej.'
  }[lang]);
  // No cabin was named: do not speak of "the requested cabin".
  if(asksAvailability&&!canRecommendByCapacity&&!cabinNamed){
    const generic={hu:'Az elérhetőséget külön ellenőrizzük és visszaigazoljuk.',de:'Die Verfügbarkeit prüfen und bestätigen wir gesondert.',
     en:'We will check and confirm availability separately.',si:'Razpoložljivost bomo preverili in potrdili posebej.'}[lang];
    stayLines[stayLines.length-1]=generic;provisionalStayLine=generic;
  }
  if(asksAvailability&&!canRecommendByCapacity) provisionalStayLine=stayLines.at(-1);

  const operationalLines=operationalTopicLines(lang,original,operationalRules,caseContext);
  if(caseContext) operationalLines.push(...caseContext.extraLines);
  const pricingLines=pricingTopicLines(lang,original,arrival,departure,pricingRules);
  if(asksPrice&&!caseContext?.priceApproved) pricingLines.push({
    hu:'A teljes árat a ténylegesen szabad lehetőség alapján adjuk meg.',
    de:'Den Gesamtpreis nennen wir anhand der tatsächlich verfügbaren Möglichkeit.',
    en:'We will quote the total price for the option that is actually available.',
    si:'Skupno ceno navedemo za možnost, ki je dejansko na voljo.'
  }[lang]);

  const fishingAsked=/(?:horgász|horgasz|angeln|fish(?:ing)?|ribolov|ribe)/iu.test(original);
  // Verified knowledge lines come only from the fishing module, which already decided that the guest asked
  // (e.g. 'napijegy' without the word 'horgász'); they are kept even without a fishing keyword.
  const allKnowledge=Array.isArray(knowledgeLines)?knowledgeLines.filter(Boolean):[];
  const fishingLines=allKnowledge.filter(l=>!GUEST_FACT_TEXTS.has(l)),guestFactLines=[...new Set([...allKnowledge.filter(l=>GUEST_FACT_TEXTS.has(l)),...guestFactAnswers(original,lang,{staying:Boolean(arrival||departure||guests||adults)})])]; // every draft path answers the central guest facts
  if(caseContext) pricingLines.push(...caseContext.priceLines);
  // The central reply context always carries a (possibly empty) case context; only case-specific booking
  // lines from the detailed console replace the approved general policy answers.
  const bookingLines=caseContext?.bookingLines?.length?[...caseContext.bookingLines]:bookingPolicyLines(lang,original,guests,bookingRules);
  if(approvedPaymentContext?.operatorApproved===true && approvedPaymentContext?.bookingConfirmed===true && !mismatch && arrival && Number.isInteger(guests) && guests>0){
    const payment=depositReceiptDeadline({guestCount:guests,bookingAt:approvedPaymentContext.bookingAt,arrivalDate:arrival});
    if(payment.status==='calculated'){
      const when=new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',dateStyle:'short',timeStyle:'short'}).format(new Date(payment.receiptDeadlineUtc));
      bookingLines.push({
        hu:`Jóváhagyott fizetési tájékoztatás: ${payment.depositPct}% előlegnek ${when}-ig be kell érkeznie (magyarországi idő).`,
        de:`Freigegebene Zahlungsinformation: ${payment.depositPct}% Anzahlung muss bis ${when} eingehen (Ortszeit Ungarn).`,
        en:`Approved payment information: ${payment.depositPct}% deposit must be received by ${when} (Hungary time).`,
        si:`Odobreno plačilo: ${payment.depositPct}% predplačilo mora prispeti do ${when} (čas na Madžarskem).`
      }[lang]);
    }else if(payment.status==='manual_review'){
      bookingLines.push({hu:'A pontosan 14 napos határ miatt a fizetési feltételt külön egyeztetjük; automatikus határidőt nem igazolunk vissza.',de:'Wegen der Grenze von genau 14 Tagen klären wir die Zahlungsbedingung gesondert; eine automatische Frist bestätigen wir nicht.',en:'The exact 14-day boundary requires separate clarification of the payment terms; we do not confirm an automatic deadline.',si:'Meja natanko 14 dni zahteva ločeno uskladitev plačilnih pogojev; samodejnega roka ne potrjujemo.'}[lang]);
    }
  }
  if(caseContext?.availabilityLines?.length) {
    // Remove only the provisional statement, never an unrelated stay detail.
    if(provisionalStayLine!==null){
      const index=stayLines.indexOf(provisionalStayLine);
      if(index>=0)stayLines.splice(index,1);
    }
    stayLines.push(...caseContext.availabilityLines);
  }
  const blocks=[];
  const add=(title,lines)=>{const clean=lines.filter(Boolean);if(clean.length)blocks.push([title,...clean].join('\n'));};
  add(titles.stay,stayLines);
  add(titles.extras,[...new Set([...operationalLines,...guestFactLines])]);
  add(titles.price,pricingLines);
  add(titles.fishing,fishingLines);
  add(titles.booking,bookingLines);
  // An offered set of types is not a guest selection. Ask for the decision
  // in the same reply, even when the guest did not explicitly ask for prices.
  const largeGroup=canRecommendByCapacity&&capacityOptionText(guests,lang)===null;
  if(!largeGroup&&(canRecommendByCapacity || (needCabin && caseContext?.availabilityLines?.length > 0)) && !caseContext?.selectedCabinConfirmed){
    questions.push({
      hu:'Kérjük, válaszoljon erre az e-mailre, és írja meg, melyik felajánlott faháztípust választja.',
      de:'Bitte antworten Sie auf diese E-Mail und teilen Sie uns mit, welchen der angebotenen Haustypen Sie wählen.',
      en:'Please reply to this email and tell us which of the offered cabin types you would like to choose.',
      si:'Prosimo, odgovorite na to e-pošto in nam sporočite, katero od ponujenih vrst hišk izberete.'
    }[lang]);
  }
  add(titles.missing,questions);
  if(['booking_request','availability_request','price_request'].includes(intent)){
    blocks.push([{hu:'Foglalás állapota',de:'Reservierungsstatus',en:'Booking status',si:'Status rezervacije'}[lang],{
      hu:'Ez az érdeklődés még nem visszaigazolt foglalás. A szükséges adatok és a választott faház egyeztetése, valamint az aktuális elérhetőség ellenőrzése után tudjuk a foglalást visszaigazolni.',
      de:'Diese Anfrage ist noch keine bestätigte Buchung. Erst nach Klärung der erforderlichen Angaben und des gewählten Hauses sowie erneuter Verfügbarkeitsprüfung können wir die Buchung bestätigen.',
      en:'This enquiry is not a confirmed booking. We can confirm a booking only after clarifying the required details and selected cabin and rechecking availability.',
      si:'To povpraševanje še ni potrjena rezervacija. Rezervacijo lahko potrdimo šele po uskladitvi potrebnih podatkov in izbrane hiške ter ponovnem preverjanju razpoložljivosti.'
    }[lang]].join('\n'));
  }

  return `${greetings[lang]}\n\n${intros[lang]}${blocks.length?'\n\n'+blocks.join('\n\n'):''}\n\n${closings[lang]}\n${brandName}`;
}

// Preserve explicitly labelled requests without interpreting them as booking facts.
export function specialRequestsFromText(text='') {
  const requests=[];
  const pattern=/(?:^|[.!?\n]\s*)(?:külön\s+kérés|kulon\s+keres|special\s+requests?|besondere(?:r|s)?\s+w(?:u|ü)nsch(?:e)?|posebn(?:a|e)\s+(?:želja|zelja|zahteva))\s*:\s*([^\n.!?]+)/giu;
  for(const match of text.matchAll(pattern)) if(match[1].trim()) requests.push(match[1].trim());
  return requests;
}


/**
 * Calculates the owner's deposit policy without using the server clock.
 * The caller must supply a verified booking timestamp and arrival date.
 * No automatic payment collection or reservation confirmation is performed.
 */
// Single deposit threshold for every channel (owner 2026-11-06: 80% from 16 guests).
export function isLargeDepositGroup(guestCount,rules=BUSINESS.bookingRules){
  const min=Number.isSafeInteger(rules?.depositLargeGroupMinGuests)?rules.depositLargeGroupMinGuests:16;
  return Number(guestCount)>=min;
}
export function depositPercentForGuestCount(guestCount,rules=BUSINESS.bookingRules){
  if(!Number.isSafeInteger(guestCount)||guestCount<1)return null;
  const value=rules?.[isLargeDepositGroup(guestCount,rules)?'depositPctFrom15Guests':'depositPctUnder15Guests'];
  return typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=100?value:null;
}

export function depositPolicyForBooking({guestCount,bookingAt,arrivalDate,bookingRules=BUSINESS.bookingRules}={}){
  if(!Number.isInteger(guestCount)||guestCount<1) return {status:'unverified',reason:'guest_count'};
  if(typeof bookingAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/u.test(bookingAt)||!Number.isFinite(Date.parse(bookingAt))||typeof arrivalDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/u.test(arrivalDate)) return {status:'unverified',reason:'dates'};
  const rawBookingDay=bookingAt.slice(0,10),rawBookingDate=new Date(rawBookingDay+'T00:00:00Z');
  if(!Number.isFinite(rawBookingDate.getTime())||rawBookingDate.toISOString().slice(0,10)!==rawBookingDay)return {status:'unverified',reason:'invalid_date'};
  // Calendar lead time belongs to the property's timezone, not an arbitrary
  // sender offset or the server timezone. Elapsed receipt hours remain UTC.
  const offsetAware=/(?:Z|[+-]\d{2}:\d{2})$/u.test(bookingAt);
  const bookingParts=offsetAware?Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:BUSINESS.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(bookingAt)).map(x=>[x.type,x.value])):null;
  const bookingDay=bookingParts?`${bookingParts.year}-${bookingParts.month}-${bookingParts.day}`:bookingAt.slice(0,10);
  const bookingDate=new Date(bookingDay+'T00:00:00Z');
  const arrival=new Date(arrivalDate+'T00:00:00Z');
  if(!Number.isFinite(bookingDate.getTime())||!Number.isFinite(arrival.getTime())||bookingDate.toISOString().slice(0,10)!==bookingDay||arrival.toISOString().slice(0,10)!==arrivalDate)return {status:'unverified',reason:'invalid_date'};
  const daysUntilArrival=Math.round((arrival-bookingDate)/86400000);
  if(daysUntilArrival<0)return {status:'unverified',reason:'past_arrival'};
  const depositPct=depositPercentForGuestCount(guestCount,bookingRules);
  if(depositPct===null)return {status:'unverified',reason:'deposit_percentage',requiresHumanReview:true};
  const boundary=bookingRules.depositLeadDaysBoundary;
  if(!Number.isSafeInteger(boundary)||boundary<1)return {status:'unverified',reason:'payment_policy',requiresHumanReview:true};
  if(daysUntilArrival===boundary&&bookingRules.depositExactBoundaryRequiresReview!==false)return {status:'manual_review',reason:'exact_14_day_boundary',depositPct,daysUntilArrival,requiresHumanReview:true};
  const paymentWindowHours=daysUntilArrival>boundary?bookingRules.depositNormalWindowHours:bookingRules.depositShortWindowHours;
  if(!Number.isSafeInteger(paymentWindowHours)||paymentWindowHours<1)return {status:'unverified',reason:'payment_policy',requiresHumanReview:true};
  return {status:'calculated',depositPct,paymentWindowHours,daysUntilArrival,paymentMustBeReceived:true};
}


/**
 * Exact payment receipt deadline, expressed in UTC.
 * Requires an offset-aware booking timestamp to avoid silent timezone assumptions.
 * Uses elapsed 24-hour periods (24h / 168h), not local wall-clock day addition.
 * Informational only: no payment status, cancellation, or booking confirmation.
 */
export function depositReceiptDeadline({guestCount,bookingAt,arrivalDate}={}){
  if(typeof bookingAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/u.test(bookingAt)){
    return {status:'unverified',reason:'timezone_required'};
  }
  const policy=depositPolicyForBooking({guestCount,bookingAt,arrivalDate});
  if(policy.status!=='calculated')return policy;
  const parsed=Date.parse(bookingAt);
  if(!Number.isFinite(parsed))return {status:'unverified',reason:'invalid_booking_timestamp'};
  const receiptDeadline=new Date(parsed+policy.paymentWindowHours*3600000);
  if(!Number.isFinite(receiptDeadline.getTime()))return {status:'unverified',reason:'invalid_deadline'};
  return {...policy,receiptDeadlineUtc:receiptDeadline.toISOString(),receiptDeadlineBasis:'booking_timestamp',receiptConfirmed:false};
}


/**
 * Advisory-only cancellation assessment measured from cancellation to arrival.
 * Does not cancel reservations, charge guests, or decide exceptions.
 */
export function shortNoticeCancellationAssessment({bookingDate,arrivalDate,cancellationDate,depositPct}={}){
  const parseDay=value=>{
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/u.test(value))return null;
    const parsed=new Date(value+'T00:00:00Z');
    return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value?parsed.getTime():null;
  };
  const booked=parseDay(bookingDate),arrival=parseDay(arrivalDate),cancelled=parseDay(cancellationDate);
  if(booked===null||arrival===null||cancelled===null)return {status:'unverified',reason:'dates'};
  if(booked>cancelled||cancelled>=arrival||booked>=arrival)return {status:'manual_review',reason:'chronology'};
  const cancellationLeadDays=Math.round((arrival-cancelled)/86400000);
  const threshold=BUSINESS.bookingRules.cancellationDaysUnder15Guests;
  if(!Number.isInteger(threshold)||threshold<1||threshold!==BUSINESS.bookingRules.cancellationDaysFrom15Guests)return {status:'manual_review',reason:'cancellation_policy_unverified',requiresHumanReview:true};
  if(depositPct!==50&&depositPct!==80)return {status:'manual_review',reason:'deposit_percentage'};
  const depositForfeitedOnCancellation=cancellationLeadDays<threshold;
  return {status:'policy_applies',depositForfeitedOnCancellation,depositOutcome:depositForfeitedOnCancellation?'forfeited':'not_forfeited',depositPct,cancellationLeadDays,thresholdDays:threshold,leadTimeBasis:'cancellation_to_arrival',requiresHumanReview:true,refundExecuted:false,reservationCancelled:false};
}


/**
 * Prepare a structured audit event for an owner-approved cancellation notice.
 * This function only returns data; persistence must be performed by an authorized writer.
 * Never include guest names, email addresses, phone numbers or payment credentials.
 */
export function cancellationNoticeAuditEvent({caseId,revision,approvedBy,approvedAt,context}={}){
  if(typeof caseId!=='string'||!/^[-_a-zA-Z0-9]{1,100}$/u.test(caseId)
    ||!Number.isInteger(revision)||revision<1
    ||typeof approvedBy!=='string'||!/^[-_a-zA-Z0-9]{1,100}$/u.test(approvedBy)
    ||typeof approvedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/u.test(approvedAt)
    ||!Number.isFinite(Date.parse(approvedAt))
    ||context?.ownerApproved!==true||context?.bookingConfirmed!==true||context?.depositReceived!==true){
    return {status:'blocked',reason:'missing_verified_approval'};
  }
  const policy=shortNoticeCancellationAssessment({
    bookingDate:context.bookingDate,
    arrivalDate:context.arrivalDate,
    cancellationDate:context.cancellationDate,
    depositPct:context.depositPct
  });
  if(policy.status!=='policy_applies')return {status:'blocked',reason:'policy_unverified'};
  return {
    status:'ready_for_persistence',
    event:{
      eventType:'cancellation_notice_owner_approved',
      caseId,revision,approvedBy,approvedAt:new Date(approvedAt).toISOString(),
      policyVersion:'cancellation_14_day_v2_20261022',
      bookingDate:context.bookingDate,
      arrivalDate:context.arrivalDate,
      cancellationDate:context.cancellationDate,
      depositPct:policy.depositPct,
      cancellationLeadDays:policy.cancellationLeadDays,
      leadTimeBasis:policy.leadTimeBasis,
      thresholdDays:policy.thresholdDays,
      depositOutcome:policy.depositOutcome,
      depositForfeitedOnCancellation:policy.depositForfeitedOnCancellation,
      depositReceivedVerified:true,
      refundExecuted:false,
      reservationCancelled:false,
      emailSent:false
    }
  };
}


/**
 * Compare a prepared cancellation audit event against an independently read-back
 * record. This is a pure check, not a database write or proof of persistence.
 */
export function verifyCancellationAuditReadback(prepared,stored){
  if(prepared?.status!=='ready_for_persistence'||!prepared.event||!stored||typeof stored!=='object')
    return {status:'unverified',reason:'missing_event'};
  const keys=['eventType','caseId','revision','approvedBy','approvedAt','policyVersion','bookingDate','arrivalDate','cancellationDate','depositPct','cancellationLeadDays','leadTimeBasis','thresholdDays','depositOutcome','depositForfeitedOnCancellation','depositReceivedVerified','refundExecuted','reservationCancelled','emailSent'];
  // Reject unexpected fields: a read-back audit record must not silently carry guest PII.
  for(const key of Object.keys(stored)){
    if(!keys.includes(key))return {status:'mismatch',field:key};
  }
  for(const key of keys){
    if(!Object.prototype.hasOwnProperty.call(stored,key)||stored[key]!==prepared.event[key])
      return {status:'mismatch',field:key};
  }
  return {status:'matches',fieldsChecked:keys.length,persistenceIndependentlyVerified:false};
}
