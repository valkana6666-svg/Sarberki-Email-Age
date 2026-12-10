// Sárberki-only knowledge. Never combine these prices with accommodation totals.
export const fishing = Object.freeze({
  namespace: 'sarberki_specific.fishing',
  source: 'https://sarberkito.hu/horgaszat/',
  rulesSource: 'https://sarberkito.hu/sarberki-horgaszto-horgaszati-szabalyai/',
  verifiedAt: '2026-09-28', validFrom: '2026-01-01', currency: 'HUF',
  tickets: {
    normal: {adult: {hours12:5000,hours24:7500,week:32500,year:86000,half1:43000,half2:53000}, child:{hours12:2500,hours24:3750,week:16250,year:43000,half1:21500,half2:26500}},
    record: {adult: {hours12:7500,hours24:11250,week:48750,year:129000,half1:64500,half2:80000}, child:{hours12:3750,hours24:5650,week:24500,year:64500,half1:32250,half2:39750}}
  },
  fishPerKg: {zander:4500,pike:4500,catfish:1500,catfishNonAngler:3500,carpUnder5Kg:2000,grassCarpUnder5Kg:2000,bream:1350,crucian:1350},
  extrasPerDay: {cradle:1000,cart:600},
  minimumCm: {zander:30,pike:40,carp:30,grassCarp:40,catfish:50}
});

// Owner iPhone chat test 2026-11-15 ("a horgászati szabályokat kérdeztem … nem küldött rá jó választ"): a rules
// question gets the general conditions, the minimum sizes and the link to the full rules page (same approved facts).
export function fishingRulesSummary(language='hu'){
 const lang=['hu','de','en','si'].includes(language)?language:'hu';
 const min={hu:'Minimum méretek: süllő 30 cm, csuka 40 cm, ponty 30 cm, amur 40 cm, harcsa 50 cm.',de:'Mindestmaße: Zander 30 cm, Hecht 40 cm, Karpfen 30 cm, Graskarpfen 40 cm, Wels 50 cm.',
  en:'Minimum sizes: zander 30 cm, pike 40 cm, carp 30 cm, grass carp 40 cm, catfish 50 cm.',si:'Najmanjše mere: smuč 30 cm, ščuka 40 cm, krap 30 cm, amur 40 cm, som 50 cm.'}[lang];
 const link={hu:'A teljes horgászati szabályzat: ',de:'Die vollständige Angelordnung: ',en:'Full fishing rules: ',si:'Celoten ribiški red: '}[lang]+fishing.rulesSource;
 return [FISHING_GENERAL_TEXT[lang],min,link].join('\n');
}

// Single source of the general fishing rules sentence (email, chatbot and public reply panel).
export const FISHING_GENERAL_TEXT=Object.freeze({
      hu:'A horgászathoz Magyarországra érvényes állami horgászjegy szükséges. Csak szakáll nélküli, legfeljebb 6-os méretű horog használható. Kötelező felszerelés a pontybölcső, merítőháló, sebfertőtlenítő és pontyzsák. A választott tóhoz és időtartamhoz tartozó Sárberki horgászjegyet külön kell kiválasztani.',
      de:'Zum Angeln ist ein in Ungarn gültiger staatlicher Angelschein erforderlich. Es dürfen nur widerhakenlose Haken bis maximal Größe 6 verwendet werden. Abhakmatte, Kescher, Wunddesinfektionsmittel und Karpfensack sind erforderlich. Die Sárberki-Angelkarte wird je nach See und Gültigkeitsdauer separat gewählt.',
      en:'Fishing requires a state fishing licence valid in Hungary. Only barbless hooks up to size 6 may be used. A carp cradle/unhooking mat, landing net, wound disinfectant and carp sack are required. The Sárberki fishing ticket is selected separately according to the lake and duration.',
      si:'Za ribolov je potrebna državna ribolovna dovolilnica, veljavna na Madžarskem. Dovoljeni so le trnki brez zalusti do največ velikosti 6. Potrebni so podloga za krape, podmetalka, razkužilo za rane in vreča za krape. Ribolovna karta Sárberki se izbere posebej glede na jezero in trajanje.'
    });

const PASSES_NAMED={hu:'Éves és féléves bérlet is van; ha kéri, elmondom az árukat.',de:'Es gibt auch Jahres- und Halbjahreskarten; auf Wunsch nenne ich die Preise.',
 en:'There are also yearly and half-year passes; I can tell you their prices if you like.',si:'Na voljo sta tudi letna in polletna karta; če želite, vam povem ceni.'};
export function fishingQuestion(text='', language='hu', {told=null}={}) {
  // Gyakori ékezet nélküli magyar levél; a díjakat és szabályokat nem változtatja.
  text=String(text).replace(/horgasz/giu,'horgász').replace(/szabaly/giu,'szabály').replace(/szakall/giu,'szakáll');
  // Ticket words without a fishing word ('napijegy', 'hetijegy', 'a jegy a tóra') still mean a fishing ticket.
  const ticketOnly=/(?:napi\s*jegy|heti\s*jegy|gyer(?:e|me)k\s*jegy|felnőtt\s*jegy|horgász\s*jegy|horgász\s*engedély(?!ez)|faházvendég\p{L}*[^.!?\n]{0,40}jegy|jegy\w*[^.!?\n]{0,15}t[oó]ra|(?:éves|fél\s*éves|félév\S*|horgász)\s*bérlet|(?:fél\s*éves|féléves|éves)\s*jegy|(?:\bmás\S*|egyéb\S*|további)\s+(?:\S+\s+){0,2}?\S*jegy)/iu.test(text);
  // Owner 2026-11-28: „ha valaki csónakot kérdez … csónakot nem lehet használni, de robot etetőhajót igen”.
  const wantsBoat=/(?:csónak|csonak|ladik|etetőhaj|etetohaj|\bboats?\b|bait\s*boat|\bboot(?:e|en)?\b|futterboot|čoln|coln)/iu.test(text);
  if (!ticketOnly && !wantsBoat && !/horgász|hal(?:at|at fog|elvitel|ár)|ponty|csuka|süllő|harcsa|hor(?:og|got|gok)|szakállas|normál\s*tó|rekord\s*tó|angeln|angel(?:karte|schein)|fishing|\bfish\b|fish(?:ing)? ticket|barbed|hook|haken|widerhaken|mindestmaß|min(?:imum)?\s+(?:fish\s+)?size|ribolov|ribišk|ribisk|lovili\s+ribe|loviti\s+ribe|trnek|trnki|zalust/iu.test(text)) return null;
  const lang=['hu','de','en','si'].includes(language)?language:'hu';
  const wantsHook=/(?:szakállas|szakáll nélküli|hor(?:og|got|gok)|barbed\s+hooks?|barbless\s+hooks?|haken|widerhaken|trnek|trnki|zalust)/iu.test(text);
  const wantsGeneral=/(?:horgászat(?:nak)?[^.!?\n]{0,80}(?:feltétel|szabály)|milyen[^.!?\n]{0,80}(?:horgászati|horgászat)[^.!?\n]{0,40}(?:feltétel|szabály)|horgász(?:ni|nánk|nénk|nék)|fishing[^.!?\n]{0,80}(?:conditions|rules|requirements)|(?:would|want|like)[^.!?\n]{0,40}(?:to\s+)?fish|angeln[^.!?\n]{0,80}(?:bedingungen|regeln|voraussetzungen)|möcht(?:e|en)[^.!?\n]{0,40}angeln|ribolov[^.!?\n]{0,80}(?:pogoji|pravila)|(?:želel|želeli|radi)[^.!?\n]{0,50}(?:ribolov|loviti|lovili\s+ribe))/iu.test(text);
  const wantsNormal24=/(?:normál(?:\s*tó)?|normal\s+lake|normalteich|normal\s+see|normalno\s+jezero)/iu.test(text)
    && /(?:24\s*(?:ór|h|hour|stunden|ur)|24-hour|napijegy|day\s*ticket|tageskarte)/iu.test(text);
  const wantsChild=/(?:gyermek|gyerek|child|children|kinder|otrok)/iu.test(text) && /(?:jegy|ticket|karte|vstopnic|ribolov)/iu.test(text);
  const wantsMinimum=/(?:minimum|minimális|legkisebb|méretkorlát|minimum\s+(?:fish\s+)?size|minimum size|mindestmaß|mindestgr|najmanjša\s+mera|minimalna\s+mera)/iu.test(text);
  const wantsTakeaway=/(?:elvihető|elvitel|hazavi|fish[^.!?\n]{0,50}(?:take[- ]?away|take\s+home)|takeaway|mitnehmen|entnahme|odnes|odvzem)/iu.test(text)
    && /(?:ár|price|cost|preis|cena|kg)/iu.test(text);
  const asksTicket=/(?:jegy|engedély(?!ez)|ticket|karte|kart[ae]\b|dovolilnic|vstopnic)/iu.test(text)||wantsNormal24||wantsChild||ticketOnly
   ||/(?:mennyi\p{L}*|mibe\s+kerül|mennyibe|ár[aá]?\b|price|cost|how\s+much|kostet|preis|koliko|cena)/iu.test(text)&&/(?:horgász|angel|fishing|ribolov|ribari|ribišk|ribisk)/iu.test(text);
  const answers=[];
  if(wantsBoat) answers.push({hu:'Csónakot nem lehet használni, de robot etetőhajót igen.',de:'Boote dürfen nicht benutzt werden, ein ferngesteuertes Futterboot ist aber erlaubt.',
    en:'Boats may not be used, but a remote-controlled bait boat is allowed.',si:'Čolnov ni dovoljeno uporabljati, robotski čoln za hranjenje pa je dovoljen.'}[lang]);
  if(wantsGeneral){
    answers.push(FISHING_GENERAL_TEXT[lang]);
  }
  // Tickets (owner 2026-12-08, replaces 11-05): a general ticket question lists the 12-hour, 24-hour and weekly
  // tickets of both lakes (adult / child); a specific question lists only what was asked. The yearly and the
  // first/second half-year passes are given only when the guest asks for other tickets or for these passes.
  // Cabin guests cannot buy a 12-hour ticket; they buy the 24-hour one.
  let spoken=null,saidTickets=[];
  if(asksTicket){
   const t=fishing.tickets,money=n=>({hu:String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' Ft',de:String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.')+' Ft',en:String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',')+' HUF',si:String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.')+' HUF'})[lang];
   const want24=/(?:24\s*(?:ór|h\b|hour|stunden|ur\b)|24-hour|napi(?:jegy)?|day\s*ticket|tageskarte|dnevn)/iu.test(text);
   const wantWeek=/(?:heti|week(?:ly)?|woche|wochen|tedensk)/iu.test(text);
   const want12=/12\s*(?:ór|h\b|hour|stunden|ur\b)|12-hour/iu.test(text);
   const wantHalf=/(?:fél\s*év|félév|half[\s-]*year|halbjahr|polletn)/iu.test(text);
   const wantYear=!wantHalf&&/(?:éves|\byear(?:ly)?\b|annual|jahres|\bletn)/iu.test(text)||/(?:egész\s+év|egy\s+év)/iu.test(text);
   const otherWord=/(?:\bmás\S*|egyéb\S*|további|other|another|andere|weitere|sonstige|drug\S*)\s+(?:\S+\s+){0,2}?\S*(?:jegy|ticket|karte|kart[ae]\b|dovolilnic|vstopnic|bérlet)/iu.test(text);
   const passWord=!wantYear&&!wantHalf&&/(?:bérlet(?!i\s*díj)|\bpass(?:es)?\b|saisonkarte)/iu.test(text);
   // Owner's call 2026-12-10 (phone, `told` = the tickets already said in the call): „Van még másfajta jegy?” after the
   // day ticket got all yearly and half-year passes (12 amounts) and no 12-hour or weekly ticket. On the phone „other”
   // means the short tickets not said yet, and the passes only named; when every short ticket was said, the passes.
   const restShort=Array.isArray(told)&&otherWord&&!passWord&&!/bérlet/iu.test(text)?['hours12','hours24','week'].filter(d=>!told.includes(d)):[];
   const wantOther=otherWord&&!restShort.length||passWord;
   const specific=restShort.length?[...restShort,...[want12&&'hours12',want24&&'hours24',wantWeek&&'week'].filter(d=>d&&!restShort.includes(d))]:[want12&&'hours12',want24&&'hours24',wantWeek&&'week',(wantYear||wantOther)&&'year',(wantHalf||wantOther)&&'half1',(wantHalf||wantOther)&&'half2'].filter(Boolean);
   const durations=specific.length?specific:['hours12','hours24','week'];
   const askedMissing=/(?:havi|hónap|month|monat|mesečn|mesecn|két\s*het|kéthet|2\s*het|two[\s-]*week|2[\s-]*week|zwei\s*woch|14\s*nap|14\s*day|14\s*tag)/iu.test(text);
   const normal=/(?:normál|normal)/iu.test(text),record=/(?:rekord|record)/iu.test(text);
   const lakes=normal!==record?[normal?'normal':'record']:['normal','record'];
   const W={hu:{head:'Horgászjegyek (felnőtt / gyermek):',none:'Havi vagy kéthetes jegy nincs.',normal:'Normál tó',record:'Rekord tó',hours12:'12 órás',hours24:'24 órás',week:'heti',year:'éves bérlet',half1:'első féléves bérlet',half2:'második féléves bérlet',valid:'A rekord tavi jegy a normál tóra is érvényes.',no12:'Faházvendégeknek 12 órás jegy nem váltható; nekik 24 órás jegyet kell váltani.'},
    de:{head:'Angelkarten (Erwachsene / Kinder):',none:'Monats- oder Zweiwochenkarten gibt es nicht.',normal:'Normal-See',record:'Rekord-See',hours12:'12 Stunden',hours24:'24 Stunden',week:'Woche',year:'Jahreskarte',half1:'Karte für das erste Halbjahr',half2:'Karte für das zweite Halbjahr',valid:'Die Karte für den Rekord-See gilt auch am Normal-See.',no12:'Hausgäste können keine 12-Stunden-Karte kaufen; für sie gilt die 24-Stunden-Karte.'},
    en:{head:'Fishing tickets (adult / child):',none:'There is no monthly or two-week ticket.',normal:'Normal lake',record:'Record lake',hours12:'12-hour',hours24:'24-hour',week:'weekly',year:'yearly pass',half1:'first half-year pass',half2:'second half-year pass',valid:'The record-lake ticket is also valid at the normal lake.',no12:'Cabin guests cannot buy a 12-hour ticket; they need the 24-hour ticket.'},
    si:{head:'Ribolovne karte (odrasli / otroci):',none:'Mesečne ali dvotedenske karte ni.',normal:'Normalno jezero',record:'Rekordno jezero',hours12:'12-urna',hours24:'24-urna',week:'tedenska',year:'letna karta',half1:'karta za prvo polletje',half2:'karta za drugo polletje',valid:'Karta za rekordno jezero velja tudi na normalnem jezeru.',no12:'Gostje hišk ne morejo kupiti 12-urne karte; zanje velja 24-urna karta.'}}[lang];
   const rows=lakes.map(lake=>'– '+W[lake]+': '+durations.map(d=>W[d]+' '+money(t[lake].adult[d]).replace(/ (Ft|HUF)$/,'')+' / '+money(t[lake].child[d])).join('; ')+'.');
   const notes=[(lakes.includes('record'))&&!(Array.isArray(told)&&told.includes('valid'))&&W.valid,(durations.includes('hours24')||durations.includes('hours12'))&&!(Array.isArray(told)&&told.includes('no12'))&&W.no12,askedMissing&&W.none].filter(Boolean);
   answers.push([W.head,...rows,...notes].join('\n'));
   // Spoken form (phone, owner 2026-12-08): lake by lake, each ticket with the adult and the child price by name –
   // no „5 000 / 2 500” pairs, which were read out as one jumble.
   const AC={hu:['jegy','felnőtteknek','gyermekeknek'],de:['','Erwachsene','Kinder'],en:['ticket','adults','children'],si:['','odrasli','otroci']}[lang];
   const named=d=>W[d]+(AC[0]&&!/bérlet|pass/.test(W[d])?' '+AC[0]:'');
   spoken=[...lakes.map(lake=>W[lake]+': '+durations.map(d=>named(d)+' '+AC[1]+' '+money(t[lake].adult[d])+', '+AC[2]+' '+money(t[lake].child[d])).join('; ')+'.'),...notes].join(' ');
   if(restShort.length)spoken+=' '+PASSES_NAMED[lang];
   saidTickets=[...durations,...(notes.includes(W.valid)?['valid']:[]),...(notes.includes(W.no12)?['no12']:[])];
  }
  if(wantsHook) answers.push({
    hu:'Szakállas horog nem használható; kizárólag szakáll nélküli, legfeljebb 6-os méretű horog engedélyezett.',
    de:'Haken mit Widerhaken sind nicht erlaubt; zulässig sind nur widerhakenlose Haken bis maximal Größe 6.',
    en:'Barbed hooks are not allowed; only barbless hooks up to size 6 may be used.',
    si:'Trnki z zalustjo niso dovoljeni; dovoljeni so le trnki brez zalusti do največ velikosti 6.'
  }[lang]);
  if(wantsMinimum) answers.push({
    hu:'Minimum méretek: süllő 30 cm, csuka 40 cm, ponty 30 cm, amur 40 cm, harcsa 50 cm.',
    de:'Mindestmaße: Zander 30 cm, Hecht 40 cm, Karpfen 30 cm, Graskarpfen 40 cm, Wels 50 cm.',
    en:'Minimum sizes: zander 30 cm, pike 40 cm, carp 30 cm, grass carp 40 cm, catfish 50 cm.',
    si:'Najmanjše mere: smuč 30 cm, ščuka 40 cm, krap 30 cm, amur 40 cm, som 50 cm.'
  }[lang]);
  if(wantsTakeaway) answers.push({
    hu:'Elvihető hal ára kilogrammonként: süllő 4 500 Ft, csuka 4 500 Ft, harcsa 1 500 Ft, 5 kg alatti ponty 2 000 Ft, 5 kg alatti amur 2 000 Ft, keszeg 1 350 Ft, kárász 1 350 Ft.',
    de:'Preis für entnommenen Fisch pro kg: Zander 4.500 Ft, Hecht 4.500 Ft, Wels 1.500 Ft, Karpfen unter 5 kg 2.000 Ft, Graskarpfen unter 5 kg 2.000 Ft, Brasse 1.350 Ft, Karausche 1.350 Ft.',
    en:'Take-away fish prices per kg: zander 4,500 HUF, pike 4,500 HUF, catfish 1,500 HUF, carp under 5 kg 2,000 HUF, grass carp under 5 kg 2,000 HUF, bream 1,350 HUF, crucian carp 1,350 HUF.',
    si:'Cena odnesenih rib na kg: smuč 4.500 HUF, ščuka 4.500 HUF, som 1.500 HUF, krap pod 5 kg 2.000 HUF, amur pod 5 kg 2.000 HUF, ploščič 1.350 HUF, koreselj 1.350 HUF.'
  }[lang]);
  if(!answers.length) answers.push({
    hu:'A horgászati kérdés tó, jegytípus és korcsoport szerint ellenőrizendő.',
    de:'Die Angelanfrage muss nach See, Kartentyp und Altersgruppe geprüft werden.',
    en:'The fishing question needs to be checked by lake, ticket type and age group.',
    si:'Ribolovno vprašanje je treba preveriti glede na jezero, vrsto karte in starostno skupino.'
  }[lang]);
  const kind=answers.length>1?'combined':wantsGeneral?'general_conditions':wantsHook||wantsBoat?'rule':asksTicket?'tickets':'review';
  return {namespace:fishing.namespace,kind,answer:answers.join(' '),spokenTickets:kind==='tickets'?spoken:null,saidTickets:kind==='tickets'?saidTickets:[],
    source:wantsHook||wantsMinimum?fishing.rulesSource:fishing.source,verifiedAt:fishing.verifiedAt,validFrom:fishing.validFrom,
    accommodationTotalAffected:false};
}

if (typeof document !== 'undefined') {
  const panel=document.getElementById('fishing_panel');
  const show=()=>{
    const original=document.getElementById('gmail_record')?.classList.contains('hidden') ? document.getElementById('message')?.value : document.getElementById('gmail_original')?.textContent;
    const result=fishingQuestion(original||'');
    panel.hidden=!result;
    if(result) panel.textContent=`Horgászati modul · ${result.answer} Forrás: ${result.source} · Ellenőrizve: ${result.verifiedAt} · Érvényes: ${result.validFrom}. A szállásárhoz nem adtuk hozzá.`;
  };
  document.getElementById('prepare_price')?.addEventListener('click',show);
  document.addEventListener('sarberki:record-loaded',show);
  document.getElementById('load_gmail_record')?.addEventListener('click',show);
  document.getElementById('analyze')?.addEventListener('click',show);
  document.getElementById('message')?.addEventListener('input',show);
}
