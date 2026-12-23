// Owner 2026-12-21 („Mi történik, ha valaki le akarja mondani?” → „Igen”): a guest who wants to CANCEL on the chat or
// the phone no longer hears only the cancellation terms. The request reaches the staff in the daily view (chat: a short
// contact form; phone: the caller's line number), and a person cancels. Nothing is cancelled automatically, no Previo
// write, no message to the guest, no Pushover (the owner's Pushover rule covers booking requests only).
// A question ABOUT cancelling („Mik a lemondási feltételek?”, „Ha lemondom…?”) is not a request: stayCancellationFromText.
import {stayCancellationFromText} from '../sarberki-core.mjs';

// Owner 2026-12-23 („mindenféle nyelvi formáját értelmezze … minden ezzel kapcsolatos variációt”): beyond the strict
// core rule, the chat and phone also recognise „Vissza szeretném mondani…”, „töröljék a foglalásomat”, „Mégsem jövünk”,
// „Can I cancel my booking?”, „Wir müssen leider absagen”, „Žal ne moremo priti…”. A question about the TERMS, a
// conditional („Ha lemondom…”), a negation („Nem szeretném lemondani”) or an extra („the hot tub”) is not a request.
const sentences=t=>String(t||'').replace(/[ \t]*\n(?![ \t]*\n)[ \t]*/gu,' ').split(/(?<=[!?]|(?<!\d)\.)\s+|\n+/u);
const STAY_OBJECT=/(?:foglalás\p{L}*|foglalas\p{L}*|szállás\p{L}*|szallas\p{L}*|booking\p{L}*|reservation\p{L}*|(?<!\p{L})stay(?!\p{L})|buchung\p{L}*|reservierung\p{L}*|aufenthalt\p{L}*|rezervacij\p{L}*|nastanitev\p{L}*|bivanj\p{L}*)/iu;
const CANCEL_HU=/(?<!\p{L})(?:lemond(?!ási|asi|ható|hato(?!m))\p{L}*|le\s+(?:\p{L}+\s+){0,2}mond(?!ási|ható|hato(?!m))\p{L}*|mond\p{L}*\s+le(?!\p{L})|visszamond(?!ási|ható|hato(?!m))\p{L}*|vissza\s+(?:\p{L}+\s+){0,2}mond(?!ási|ható|hato(?!m))\p{L}*|töröl\p{L}*|törlés\p{L}*|torol\p{L}*|torles\p{L}*|sztornó\p{L}*|sztorno\p{L}*)/iu;
const CANCEL_OTHER=/(?<!\p{L})(?:cancel(?!lation)\p{L}*|storn(?!o?bedingung|o?gebühr|o?frist|ierungsbeding)\p{L}*|absag\p{L}*|abzusagen|odpoved(?!i(?!\p{L}))\p{L}*|odpovej\p{L}*|prekli[cč]\p{L}*)/iu;
const NOT_COMING=/(?<!\p{L})(?:(?:mégsem|megsem|nem)\s+(?:tudunk\s+|tudok\s+|fogunk\s+|tudnánk\s+)?(?:jönni|jönnénk|jövünk|jövök|eljönni|menni|megyünk|megyek|elmenni|érkezni|érkezünk)|can(?:not|['’]t|\s+not)\s+(?:come|make\s+it|attend)|won['’]t\s+be\s+(?:able\s+to\s+come|coming)|(?:können|kann)\s+(?:leider\s+)?nicht\s+kommen|ne\s+(?:moremo|morem)\s+priti)/iu;
const POLICY=/meddig|mikorig|(?<!\p{L})until(?!\p{L})|bis\s+wann|do\s+kdaj|feltétel|feltetel|policy|terms|conditions|bedingung|stornogeb|pogoj|kérdez|kerdez|mennyibe|mennyit|how\s+much|wie\s+viel|koliko|(?<!\p{L})díj|(?<!\p{L})fee(?!\p{L})|gebühr/iu;
const CONDITIONAL=/(?<!\p{L})(?:ha|amennyiben|if|unless|falls|wenn|če|ce)(?!\p{L})/iu;
const NEG_CANCEL=/(?<!\p{L})(?:nem|ne|not|don['’]t|nicht|kein\p{L}*)\s+(?:\p{L}+\s+){0,2}(?:le\s*mond|lemond|vissza\s*mond|visszamond|töröl|cancel|stornier|absag|odpoved|prekli)/iu;
const EXTRA=/dézs|dezs|hot\s*tub|badezuber|badefass|whirlpool|jacuzzi|(?<!\p{L})kad|reggeli|breakfast|frühstück|zajtrk|vacsor|dinner|abendessen|večerj|transfer|horgászjegy|ticket|e-?mail|hírlevél|newsletter/iu;
const REQUEST_CUE=/(?<!\p{L})(?:kérem|kérjük|please|bitte|prosim|müssen|have\s+to|must|need\s+to|szeretné\p{L}*|would\s+like|möchte\p{L}*|rad[ai]?\s+bi|želim\p{L}*|leider|sajnos|unfortunately|žal)(?!\p{L})/iu;
// „Nem tudunk jönni pénteken, csak szombaton” is a change (see isModificationRequest); „Lemondtam a másik szállást,
// ezért önöknél foglalnék” is a new booking.
const ALTERNATIVE=/(?<!\p{L})(?:csak|hanem|helyett|inkább|only|instead|rather|nur|sondern|statt|lieber|samo|namesto|raje)(?!\p{L})/iu;
const OTHER_OR_NEW=/(?<!\p{L})(?:másik|masik|other|another|anderen?|anderes|drug\p{L}*)\s+\p{L}+|foglaln[áéa]\p{L}*|foglalni\s+szeret\p{L}*|(?:like|want)\s+to\s+book|buchen\s+möchte\p{L}*|möchte\p{L}*\s+(?:\p{L}+\s+){0,3}buchen|rezervirati|rezerviral\p{L}*\s+bi/iu;
export const notComingButAnotherTime=x=>NOT_COMING.test(x)&&ALTERNATIVE.test(x)&&!CONDITIONAL.test(x);
function extraCancellation(text){
 return sentences(text).some(x=>{
  if(CONDITIONAL.test(x)||POLICY.test(x)||NEG_CANCEL.test(x)||EXTRA.test(x)||OTHER_OR_NEW.test(x)||ALTERNATIVE.test(x)&&NOT_COMING.test(x))return false;
  if(NOT_COMING.test(x))return true;
  if(CANCEL_HU.test(x))return STAY_OBJECT.test(x);
  return CANCEL_OTHER.test(x)&&(STAY_OBJECT.test(x)||REQUEST_CUE.test(x));
 });
}
export const isCancellationRequest=text=>stayCancellationFromText(String(text||''))&&!OTHER_OR_NEW.test(String(text||''))||extraCancellation(text);
// Owner 2026-12-22 („Igen, csináld meg”): a request to CHANGE an existing booking („Szeretnék módosítani a foglalásomon.”,
// „Módosítanám a foglalást, 3 helyett 4 fő jönne.”) is handled the same way – the staff change it. A booking word and a
// change verb in one sentence; a negated sentence is not a request. A question („Lehet módosítani a foglalást?”) also
// gets the staff route: the answer is the same (our team changes bookings).
const BOOKING_WORD=/(?:foglalás\p{L}*|foglalas\p{L}*|szállás\p{L}*|szallas\p{L}*|booking\p{L}*|reservation\p{L}*|buchung\p{L}*|reservierung\p{L}*|rezervacij\p{L}*)/iu;
const CHANGE_VERB=/(?<!\p{L})(?:módosít\p{L}*|modosit\p{L}*|változtat\p{L}*|valtoztat\p{L}*|megváltoztat\p{L}*|megvaltoztat\p{L}*|átír\p{L}*|atir\p{L}*|áttesz\p{L}*|átten\p{L}*|átteh\p{L}*|atteh\p{L}*|átrak\p{L}*|cserél\p{L}*|cserel\p{L}*|(?:move|moving|push|shift|postpone)(?!\p{L})|elhalaszt\p{L}*|halaszt\p{L}*|change|changing|modify|modif\p{L}*|amend\p{L}*|reschedul\p{L}*|änder\p{L}*|aender\p{L}*|umbuch\p{L}*|verschieb\p{L}*|spremen\p{L}*|spremin\p{L}*|prestav\p{L}*|át\s+(?:\p{L}+\s+){0,2}(?:ten\p{L}*|tesz\p{L}*|tegy\p{L}*|rak\p{L}*|ír\p{L}*))/iu;
const NEGATED=/(?<!\p{L})(?:nem|ne|not|don['’]t|nicht|kein\p{L}*)(?!\p{L})/iu;
// Bug hunt 2026-12-23: „A foglalásunkat egy nappal később szeretnénk kezdeni” has no change verb – an own booking
// (our/my booking) moved earlier or later is a modification too. A new stay („később érkeznénk”) has no own booking.
const OWN_BOOKING=/(?<!\p{L})(?:foglalás(?:unk|om|aink|aim)\p{L}*|foglalas(?:unk|om)\p{L}*|(?:our|my)\s+(?:booking|reservation|stay)|(?:unsere|meine)\s+(?:buchung|reservierung)|(?:naš|moj)\p{L}*\s+rezervacij\p{L}*)/iu;
const SHIFT=/(?<!\p{L})(?:később|kesobb|korábban|korabban|hamarabb|előbb|elobb|later|earlier|später|spaeter|früher|frueher|kasneje|prej|pozneje)(?!\p{L})/iu;
// Owner 2026-12-23: the same change said without the word „booking” – a day count, earlier/later and an arrival or
// departure verb in the first person („Egy nappal később érkeznénk”, „We would like to leave a day early”, „Wir möchten
// einen Tag später anreisen”, „Prišli bi dan kasneje”); new dates („Módosítani szeretném az időpontot”, „Can we change our
// dates?”); a longer stay („Még egy éjszakát maradnánk”, „podaljšati bivanje”); a different party size („Eggyel többen
// leszünk”). A new date given at once („Módosítanám a dátumot július 12-re”) is the guest correcting a new stay.
// „Hánykor lehet legkésőbb érkezni?” and „Késő este érkeznénk” are not changes.
const SHIFT2=/(?<!\p{L})(?:később|kesobb|későbbre|kesobbre|korábban|korabban|korábbra|korabbra|hamarabb|előbb|elobb|előbbre|elobbre|tovább|tovabb|longer|länger|dlje|later|earlier|early|später|spaeter|früher|frueher|kasneje|prej|pozneje|back)(?!\p{L})/iu;
const DAY_AMOUNT=/(?<!\p{L})(?:(?:egy|két|ket|kettő|három|harom|négy|negy|öt|hat|\d+)\s*(?:nappal|éjszakával|ejszakaval|héttel|hettel)|(?:a|one|two|three|\d)\s+(?:day|night|week)s?|(?:einen|ein|eine|zwei|drei|\d)\s+(?:tag|tage|nacht|nächte|woche)|(?:en|eno|dva|dve|tri|\d)?\s*(?:dan|dni|noč|noci|teden))(?!\p{L})/iu;
const STAY_VERB=/(?:érkez|erkez|jön|jon|jöv|jov|kezd|men|távoz|tavoz|indul|marad|ten|tesz|teh|tegy|hoz|rak)(?:n\p{L}*|ü\p{L}*|u\p{L}*|ek|ök|em)(?!\p{L})|(?<!\p{L})(?:arriv\p{L}*|come|coming|leave|leaving|depart\p{L}*|check\s*(?:in|out)|start|anreis\p{L}*|abreis\p{L}*|komm\p{L}*|ankomm\p{L}*|prišl\p{L}*|prisl\p{L}*|prišel|pridem\p{L}*|odpotoval\p{L}*|odšl\p{L}*|ostal\p{L}*)/iu;
const DATE_WORD=/(?:időpont\p{L}*|idopont\p{L}*|dátum\p{L}*|datum\p{L}*|(?<!\p{L})dates?(?!\p{L})|érkezés\p{L}*|erkezes\p{L}*|távozás\p{L}*|tavozas\p{L}*|(?<!\p{L})anreise|abreise|termin\p{L}*)/iu;
const EXTEND=/(?<!\p{L})(?:meghosszabbít\p{L}*|meghosszabbit\p{L}*|hosszabbít\p{L}*|hosszabbit\p{L}*|extend\p{L}*|verlänger\p{L}*|verlaenger\p{L}*|podaljš\p{L}*|podaljs\p{L}*)|még\s+(?:egy|1)\s+éjszak\p{L}*|meg\s+(?:egy|1)\s+ejszak\p{L}*|tovább\s+marad\p{L}*|(?:(?:one|1)\s+more|another|an\s+extra)\s+night|stay\s+longer|(?:nacht|nächte|tag|tage)\s+länger|länger\s+bleiben|(?:noč|dan)\s+dlje|dlje\s+ostal\p{L}*|(?:noč|nočitev)\s+več/iu;
const PARTY_CHANGE=/eggyel\s+(?:többen|tobben|kevesebben)|(?:többen|tobben|kevesebben)\s+(?:leszünk|leszunk|jönnénk|jonnenk|jövünk|jovunk|érkezünk|érkeznénk)|(?:one|1)\s+(?:more|less|fewer)\s+(?:person|guest|adult|child)|(?:eine|ein)\s+person\s+(?:mehr|weniger)|ena\s+oseba\s+(?:več|manj)/iu;
const changeWithoutBookingWord=x=>DAY_AMOUNT.test(x)&&SHIFT2.test(x)&&STAY_VERB.test(x)||DATE_WORD.test(x)&&CHANGE_VERB.test(x)&&!/\d/.test(x)||EXTEND.test(x)||PARTY_CHANGE.test(x);
export function isModificationRequest(text){
 const t=String(text||'').replace(/[ \t]*\n(?![ \t]*\n)[ \t]*/gu,' ');
 if(isCancellationRequest(t))return false;
 return t.split(/(?<=[!?]|(?<!\d)\.)\s+|\n+/u).some(x=>(BOOKING_WORD.test(x)&&CHANGE_VERB.test(x)||OWN_BOOKING.test(x)&&SHIFT.test(x)||changeWithoutBookingWord(x))&&!NEGATED.test(x)||notComingButAnotherTime(x));
}

const VALID='A lemondás munkatársunk visszaigazolásával érvényes.';
export const CANCEL_TEXT={
 // Chat with the contact form below the message.
 chatForm:{hu:'Megkaptuk a lemondási kérését. A lemondást munkatársunk intézi: kérjük, adja meg alább azt a nevet és e-mail-címet, amellyel a foglalás készült, így megtaláljuk a foglalását, és felvesszük Önnel a kapcsolatot. '+VALID,
  de:'Wir haben Ihren Stornierungswunsch erhalten. Die Stornierung erledigt unser Team: Bitte geben Sie unten den Namen und die E-Mail-Adresse an, mit denen gebucht wurde – so finden wir Ihre Buchung und melden uns bei Ihnen. Die Stornierung gilt erst nach unserer Bestätigung.',
  en:'We have received your cancellation request. Our team handles cancellations: please enter below the name and e-mail address the booking was made with, so we can find your booking and contact you. The cancellation is valid once our team confirms it.',
  si:'Prejeli smo vašo zahtevo za odpoved. Odpoved uredi naša ekipa: spodaj vpišite ime in e-poštni naslov, s katerima je bila rezervacija opravljena, da najdemo vašo rezervacijo in vas kontaktiramo. Odpoved velja šele po potrditvi naše ekipe.'},
 // Chat without the request service, or the phone without the saving switch: the guest is told how to reach the staff.
 noForm:{hu:'A lemondást munkatársunk intézi. Kérjük, írja meg a lemondási kérését e-mailben a foglaló nevével és a foglalás dátumával, vagy hívjon minket. '+VALID,
  de:'Die Stornierung erledigt unser Team. Bitte senden Sie Ihren Stornierungswunsch per E-Mail mit dem Namen der Buchung und dem Reisedatum, oder rufen Sie uns an. Die Stornierung gilt erst nach unserer Bestätigung.',
  en:'Our team handles cancellations. Please send your cancellation request by e-mail with the booking name and the dates, or give us a call. The cancellation is valid once our team confirms it.',
  si:'Odpoved uredi naša ekipa. Zahtevo za odpoved nam pošljite po e-pošti z imenom rezervacije in datumom, ali nas pokličite. Odpoved velja šele po potrditvi naše ekipe.'},
 chatSent:{hu:'Köszönjük, a lemondási kérését továbbítottuk munkatársunknak, aki hamarosan felveszi Önnel a kapcsolatot. '+VALID,
  de:'Vielen Dank, Ihr Stornierungswunsch wurde an unser Team weitergeleitet; wir melden uns in Kürze. Die Stornierung gilt erst nach unserer Bestätigung.',
  en:'Thank you, your cancellation request has been passed to our team, who will contact you soon. The cancellation is valid once our team confirms it.',
  si:'Hvala, vašo zahtevo za odpoved smo posredovali naši ekipi, ki vas bo kmalu kontaktirala. Odpoved velja šele po potrditvi naše ekipe.'},
 formTitle:{hu:'Lemondási kérés',de:'Stornierungswunsch',en:'Cancellation request',si:'Zahteva za odpoved'},
 // Owner 2026-12-23: the name and e-mail the booking was made with (the staff find the booking by them); phone optional.
 formName:{hu:'Név, amelyre a foglalás szól',de:'Name, auf den gebucht wurde',en:'Name the booking is under',si:'Ime, na katero je rezervacija'},
 formEmail:{hu:'E-mail-cím, amellyel foglalt',de:'E-Mail-Adresse der Buchung',en:'E-mail address used for the booking',si:'E-poštni naslov rezervacije'},
 formPhone:{hu:'Telefonszám (nem kötelező)',de:'Telefonnummer (optional)',en:'Phone number (optional)',si:'Telefonska številka (neobvezno)'},
 needBooking:{hu:'Kérjük, adja meg a nevet és az e-mail-címet, amellyel a foglalás készült.',de:'Bitte geben Sie den Namen und die E-Mail-Adresse der Buchung an.',en:'Please enter the name and e-mail address the booking was made with.',si:'Prosimo, vpišite ime in e-poštni naslov rezervacije.'},
 formSend:{hu:'Lemondási kérés elküldése',de:'Stornierungswunsch senden',en:'Send cancellation request',si:'Pošlji zahtevo za odpoved'},
 // Phone, when the request cannot be saved here (saving switch off): the caller is told to write.
 phoneNoSave:{hu:'A lemondást munkatársunk intézi. Kérem, írja meg a lemondási kérését e-mailben a foglaló nevével és a foglalás dátumával. '+VALID,
  de:'Die Stornierung erledigt unser Team. Bitte senden Sie Ihren Stornierungswunsch per E-Mail mit dem Namen der Buchung und dem Reisedatum. Die Stornierung gilt erst nach unserer Bestätigung.',
  en:'Our team handles cancellations. Please send your cancellation request by e-mail with the booking name and the dates. The cancellation is valid once our team confirms it.',
  si:'Odpoved uredi naša ekipa. Zahtevo za odpoved nam pošljite po e-pošti z imenom rezervacije in datumom. Odpoved velja šele po potrditvi naše ekipe.'},
 // Phone: said after the request is saved with the caller's line number.
 phoneSaved:{hu:'Rendben, a lemondási kérését felírtam munkatársunknak, aki ezen a számon visszahívja Önt. '+VALID,
  de:'In Ordnung, ich habe Ihren Stornierungswunsch für unser Team notiert; wir rufen Sie unter dieser Nummer zurück. Die Stornierung gilt erst nach unserer Bestätigung.',
  en:'All right, I have noted your cancellation request for our team, who will call you back on this number. The cancellation is valid once our team confirms it.',
  si:'V redu, vašo zahtevo za odpoved sem zabeležila za našo ekipo, ki vas bo poklicala nazaj na to številko. Odpoved velja šele po potrditvi naše ekipe.'},
 phoneFailed:{hu:'Elnézést, a lemondási kérését most nem sikerült rögzítenem. Kérem, írja meg e-mailben a foglaló nevével és a foglalás dátumával, vagy hívjon minket később.',
  de:'Entschuldigung, ich konnte Ihren Stornierungswunsch gerade nicht notieren. Bitte senden Sie ihn per E-Mail mit dem Namen der Buchung und dem Reisedatum, oder rufen Sie später an.',
  en:'Sorry, I could not note your cancellation request just now. Please send it by e-mail with the booking name and the dates, or call us later.',
  si:'Oprostite, vaše zahteve za odpoved trenutno nisem mogla zabeležiti. Pošljite jo po e-pošti z imenom rezervacije in datumom, ali nas pokličite pozneje.'}
};
const MVALID='A módosítás munkatársunk visszaigazolásával érvényes.';
export const MODIFY_TEXT={
 chatForm:{hu:'Megkaptuk a foglalás módosítására vonatkozó kérését. A módosítást munkatársunk intézi: kérjük, adja meg alább azt a nevet és e-mail-címet, amellyel a foglalás készült, így megtaláljuk a foglalását, és felvesszük Önnel a kapcsolatot. '+MVALID,
  de:'Wir haben Ihren Änderungswunsch erhalten. Buchungsänderungen erledigt unser Team: Bitte geben Sie unten den Namen und die E-Mail-Adresse an, mit denen gebucht wurde – so finden wir Ihre Buchung und melden uns bei Ihnen. Die Änderung gilt erst nach unserer Bestätigung.',
  en:'We have received your request to change your booking. Our team handles booking changes: please enter below the name and e-mail address the booking was made with, so we can find your booking and contact you. The change is valid once our team confirms it.',
  si:'Prejeli smo vašo zahtevo za spremembo rezervacije. Spremembe uredi naša ekipa: spodaj vpišite ime in e-poštni naslov, s katerima je bila rezervacija opravljena, da najdemo vašo rezervacijo in vas kontaktiramo. Sprememba velja šele po potrditvi naše ekipe.'},
 noForm:{hu:'A foglalás módosítását munkatársunk intézi. Kérjük, írja meg e-mailben a foglaló nevével, a foglalás dátumával és a kívánt változtatással, vagy hívjon minket. '+MVALID,
  de:'Buchungsänderungen erledigt unser Team. Bitte senden Sie uns per E-Mail den Namen der Buchung, das Reisedatum und die gewünschte Änderung, oder rufen Sie uns an. Die Änderung gilt erst nach unserer Bestätigung.',
  en:'Our team handles booking changes. Please e-mail us the booking name, the dates and the change you would like, or give us a call. The change is valid once our team confirms it.',
  si:'Spremembe rezervacij uredi naša ekipa. Po e-pošti nam pošljite ime rezervacije, datum in želeno spremembo, ali nas pokličite. Sprememba velja šele po potrditvi naše ekipe.'},
 chatSent:{hu:'Köszönjük, a módosítási kérését továbbítottuk munkatársunknak, aki hamarosan felveszi Önnel a kapcsolatot. '+MVALID,
  de:'Vielen Dank, Ihr Änderungswunsch wurde an unser Team weitergeleitet; wir melden uns in Kürze. Die Änderung gilt erst nach unserer Bestätigung.',
  en:'Thank you, your change request has been passed to our team, who will contact you soon. The change is valid once our team confirms it.',
  si:'Hvala, vašo zahtevo za spremembo smo posredovali naši ekipi, ki vas bo kmalu kontaktirala. Sprememba velja šele po potrditvi naše ekipe.'},
 formTitle:{hu:'Foglalás módosítása',de:'Änderungswunsch',en:'Booking change request',si:'Zahteva za spremembo'},
 formName:CANCEL_TEXT.formName,formEmail:CANCEL_TEXT.formEmail,formPhone:CANCEL_TEXT.formPhone,needBooking:CANCEL_TEXT.needBooking,
 formSend:{hu:'Módosítási kérés elküldése',de:'Änderungswunsch senden',en:'Send change request',si:'Pošlji zahtevo za spremembo'},
 phoneNoSave:{hu:'A foglalás módosítását munkatársunk intézi. Kérem, írja meg e-mailben a foglaló nevével, a foglalás dátumával és a kívánt változtatással. '+MVALID,
  de:'Buchungsänderungen erledigt unser Team. Bitte senden Sie uns per E-Mail den Namen der Buchung, das Reisedatum und die gewünschte Änderung. Die Änderung gilt erst nach unserer Bestätigung.',
  en:'Our team handles booking changes. Please e-mail us the booking name, the dates and the change you would like. The change is valid once our team confirms it.',
  si:'Spremembe rezervacij uredi naša ekipa. Po e-pošti nam pošljite ime rezervacije, datum in želeno spremembo. Sprememba velja šele po potrditvi naše ekipe.'},
 phoneSaved:{hu:'Rendben, a módosítási kérését felírtam munkatársunknak, aki ezen a számon visszahívja Önt. '+MVALID,
  de:'In Ordnung, ich habe Ihren Änderungswunsch für unser Team notiert; wir rufen Sie unter dieser Nummer zurück. Die Änderung gilt erst nach unserer Bestätigung.',
  en:'All right, I have noted your change request for our team, who will call you back on this number. The change is valid once our team confirms it.',
  si:'V redu, vašo zahtevo za spremembo sem zabeležila za našo ekipo, ki vas bo poklicala nazaj na to številko. Sprememba velja šele po potrditvi naše ekipe.'},
 phoneFailed:{hu:'Elnézést, a módosítási kérését most nem sikerült rögzítenem. Kérem, írja meg e-mailben a foglaló nevével, a foglalás dátumával és a kívánt változtatással, vagy hívjon minket később.',
  de:'Entschuldigung, ich konnte Ihren Änderungswunsch gerade nicht notieren. Bitte senden Sie ihn per E-Mail mit dem Namen der Buchung, dem Reisedatum und der gewünschten Änderung, oder rufen Sie später an.',
  en:'Sorry, I could not note your change request just now. Please e-mail it with the booking name, the dates and the change, or call us later.',
  si:'Oprostite, vaše zahteve za spremembo trenutno nisem mogla zabeležiti. Pošljite jo po e-pošti z imenom rezervacije, datumom in želeno spremembo, ali nas pokličite pozneje.'}
};
const TEXTS={cancellation:CANCEL_TEXT,modification:MODIFY_TEXT};
export const cancelText=(key,lang='hu',kind='cancellation')=>{const T=TEXTS[kind]||CANCEL_TEXT;return T[key]?.[lang]||T[key]?.hu||'';};
// Owner 2026-12-23 (phone): before saving, the caller gives the booking's name and e-mail; the address is read back
// (the part before @ letter by letter, owner rule 2026-12-15) and saved only after a „yes”.
export const PHONE_CONTACT_TEXT={
 ask:{hu:'Rendben, ezt munkatársunk intézi. Kérem, mondja meg, milyen névre szól a foglalás, és melyik e-mail-címmel foglalt; az e-mail-címet lassan, tagoltan.',
  de:'Gerne, das erledigt unser Team. Bitte nennen Sie den Namen, auf den gebucht wurde, und die E-Mail-Adresse der Buchung – die Adresse bitte langsam und deutlich.',
  en:'Certainly, our team will handle this. Please tell me the name the booking is under and the e-mail address you booked with – the address slowly and clearly, please.',
  si:'Seveda, to uredi naša ekipa. Prosim, povejte ime, na katero je rezervacija, in e-poštni naslov rezervacije – naslov počasi in razločno.'},
 askName:{hu:'Kérem, mondja meg azt a nevet is, amelyre a foglalás szól.',de:'Bitte nennen Sie auch den Namen, auf den gebucht wurde.',en:'Please also tell me the name the booking is under.',si:'Prosim, povejte še ime, na katero je rezervacija.'},
 askMail:{hu:'Kérem, mondja meg azt az e-mail-címet is, amellyel foglalt, lassan és tagoltan.',de:'Bitte nennen Sie auch die E-Mail-Adresse der Buchung, langsam und deutlich.',en:'Please also tell me the e-mail address you booked with, slowly and clearly.',si:'Prosim, povejte še e-poštni naslov rezervacije, počasi in razločno.'},
 spell:{hu:'Kérem, betűzze az e-mail-cím kukac előtti részét, betűnként.',de:'Bitte buchstabieren Sie den Teil der E-Mail-Adresse vor dem At-Zeichen.',en:'Please spell the part of the e-mail address before the at sign, letter by letter.',si:'Prosim, črkujte del e-poštnega naslova pred afno.'},
 readBack:{hu:(n,m)=>`Felírtam: a foglalás neve ${n}, az e-mail-cím ${m}. Ha ez így helyes, mondja, hogy igen.`,de:(n,m)=>`Ich habe notiert: Name ${n}, E-Mail-Adresse ${m}. Wenn das stimmt, sagen Sie bitte ja.`,
  en:(n,m)=>`I have noted: the name ${n}, the e-mail address ${m}. If that is correct, please say yes.`,si:(n,m)=>`Zapisal sem: ime ${n}, e-poštni naslov ${m}. Če je pravilno, recite da.`}};
export const phoneContactText=(key,lang='hu')=>PHONE_CONTACT_TEXT[key]?.[lang]||PHONE_CONTACT_TEXT[key]?.hu;

// The kind of staff request in a message (cancellation first), or null.
export const staffRequestKind=text=>isCancellationRequest(text)?'cancellation':isModificationRequest(text)?'modification':null;

// The phone request: one daily-view case per call (the caller's line number, the call's transcript), like a call-back.
export async function voiceCancellation({phone,conversationId,language='hu',createFn,clock=()=>new Date(),kind='cancellation',contact=null,shift=null}){
 const mod=kind==='modification',T=(k,l)=>cancelText(k,l,mod?'modification':'cancellation');
 const l=['hu','de','en','si'].includes(language)?language:'hu';
 const id=String(conversationId??'').trim();
 if(!phone||!/^[A-Za-z0-9_-]{6,100}$/.test(id)||typeof createFn!=='function')return {ok:false,status:'FAILED',reply:T('phoneFailed',l)};
 const when=new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',dateStyle:'short',timeStyle:'short'}).format(clock());
 const summary=mod?`MÓDOSÍTÁSI KÉRÉS telefonon (${when}). A hívó módosítani szeretné a foglalását; hívd vissza ezen a számon, azonosítsd a foglalást, és a módosítást te intézd. A rendszer semmit nem módosított.`:`LEMONDÁSI KÉRÉS telefonon (${when}). A hívó le szeretné mondani a foglalását; hívd vissza ezen a számon, azonosítsd a foglalást, és a lemondást te intézd. A rendszer semmit nem mondott le.`;
 try{
  const who=contact?.name&&contact?.email?{name:String(contact.name).slice(0,80),email:String(contact.email).slice(0,254)}:{};
  const head=(who.name?`A foglalás neve (a hívó szerint): ${who.name}; e-mail-cím: ${who.email} (visszaolvasva, a hívó igennel megerősítette).\n`:'')+(mod&&shift?`🗓️ Kért változás: ${shiftText(shift)} (a hívó szavai alapján – ellenőrizd).\n`:'');
  const r=await createFn({externalId:(mod?'change_':'cancel_')+id,facts:{phone,language:l,...who},summary:head+summary,shift:mod?shift:null});
  return r?{ok:true,status:'SAVED',reply:T('phoneSaved',l),caseId:r.caseId}:{ok:false,status:'FAILED',reply:T('phoneFailed',l)};
 }catch(error){
  return error?.code==='ALREADY_RECORDED'?{ok:true,status:'ALREADY_SAVED',reply:T('phoneSaved',l)}:{ok:false,status:'FAILED',reply:T('phoneFailed',l)};
 }
}

// Owner 2026-12-23: the requested change in numbers, for the staff (daily view, Pushover): how many days, which way and
// which part of the stay – „Egy nappal később érkeznénk” → arrival +1; „3 nappal tovább maradnánk” → departure +3;
// „Egy héttel későbbre tennénk” → the whole stay +7. Null when the words do not say it clearly; the staff read the request.
const NUM={egy:1,one:1,a:1,an:1,ein:1,einen:1,eine:1,en:1,eno:1,két:2,ket:2,kettő:2,two:2,zwei:2,dva:2,dve:2,három:3,harom:3,three:3,drei:3,tri:3,négy:4,negy:4,four:4,vier:4,öt:5,five:5,fünf:5,hat:6,six:6,sechs:6};
const AMOUNT=/(?<!\p{L})(\d{1,2}|egy|két|ket|kettő|három|harom|négy|negy|öt|hat|one|a|an|two|three|four|five|six|ein|einen|eine|zwei|drei|vier|fünf|sechs|en|eno|dva|dve|tri)\s*(nappal|nap|éjszakával|ejszakaval|éjszaká\p{L}*|ejszaka\p{L}*|héttel|hettel|days?|nights?|weeks?|tag|tage|tagen|nacht|nächte|woche|wochen|dan|dni|noč|noči|teden|tedna)(?!\p{L})/iu;
const LATER=/(?<!\p{L})(?:később|kesobb|későbbre|kesobbre|tovább|tovabb|later|longer|back|postpone\p{L}*|später|spaeter|länger|kasneje|pozneje|dlje)(?!\p{L})|még\s+(?:egy|1|\d)|one\s+more|another|an\s+extra|extend\p{L}*|verlänger\p{L}*|podaljš\p{L}*|meghosszabb\p{L}*/iu;
const EARLIER=/(?<!\p{L})(?:korábban|korabban|korábbra|korabbra|hamarabb|előbb|elobb|előbbre|elobbre|earlier|early|früher|frueher|prej)(?!\p{L})/iu;
const EXTEND_PART=/tovább\s+(?:\p{L}+\s+)?marad|tovabb\s+(?:\p{L}+\s+)?marad|marad\p{L}*\s+tovább|még\s+(?:egy|1|\d+)\s+éjszak|one\s+more\s+night|another\s+night|an\s+extra\s+night|stay\s+longer|extend|verlänger|länger\s+bleiben|(?:nacht|nächte|tag|tage)\s+länger|podaljš|dlje|meghosszabb/iu;
const DEPART_PART=/hazamen\p{L}*|(?<!\p{L})men\p{L}*\s+haza|haza\s+(?:\p{L}+\s+)?men\p{L}*|távoz\p{L}*|tavoz\p{L}*|elutaz\p{L}*|(?<!\p{L})(?:leave|leaving|depart\p{L}*|check\s*out|abreis\p{L}*|odpotoval\p{L}*|odšl\p{L}*|odide\p{L}*)(?!\p{L})/iu;
// „3 nappal később szeretnénk menni” = we go TO you later (arrival); „hazamennénk” = going home (departure).
const ARRIVE_PART=/(?<!\p{L})men(?:ni|nénk|nék|jünk|ünk|nek)(?!\p{L})|érkez\p{L}*|erkez\p{L}*|(?<!\p{L})(?:jön|jönn|jöv|jon|jov)\p{L}*|kezd\p{L}*|(?<!\p{L})(?:arriv\p{L}*|come|coming|check\s*in|start\p{L}*|anreis\p{L}*|ankomm\p{L}*|komm\p{L}*|prišl\p{L}*|prisl\p{L}*|pridem\p{L}*)(?!\p{L})/iu;
export function requestedShift(text){
 const t=String(text||'').replace(/\s+/g,' ');
 const m=AMOUNT.exec(t)||/(?<!\p{L})()(dan|noč)(?!\p{L})/iu.exec(t);if(!m)return null;
 const n=!m[1]?1:/^\d+$/.test(m[1])?Number(m[1]):NUM[m[1].toLowerCase()];
 const week=/^(?:hét|het|week|woche|teden|tedn)/iu.test(m[2]);
 const days=n*(week?7:1);if(!Number.isInteger(days)||days<1||days>60)return null;
 const later=LATER.test(t),earlier=EARLIER.test(t);if(later===earlier)return null;
 const part=EXTEND_PART.test(t)?'departure':DEPART_PART.test(t)?'departure':ARRIVE_PART.test(t)?'arrival':'whole';
 return {days:later?days:-days,part};
}
const PART_HU={arrival:'érkezés',departure:'távozás',whole:'a teljes foglalás'};
export function shiftText(shift){
 if(!shift)return '';
 const d=Math.abs(shift.days),dir=shift.days>0?'később':'korábban';
 return `${PART_HU[shift.part]} ${d%7===0&&d>=7?d/7+' héttel':d+' nappal'} ${dir}`+(shift.part==='departure'&&shift.days>0?' (hosszabbítás)':shift.part==='departure'?' (rövidítés)':'');
}
// A booking's dates moved by the shift (YYYY-MM-DD); null when not computable.
export function shiftedDates({arrival,departure}={},shift){
 const ok=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||''));
 if(!shift||!ok(arrival)||!ok(departure))return null;
 const add=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
 const a=shift.part==='departure'?arrival:add(arrival,shift.days),dep=shift.part==='arrival'?departure:add(departure,shift.days);
 return a<dep?{arrival:a,departure:dep}:null;
}

// Owner 2026-12-23 (phone): the name the booking is under, as the caller says it („Kovács Anna névre”, „A nevem Teszt
// Elek”, „Kovács Anna vagyok”, „Kovács Anna, az e-mail …”). Capitalised words only (the speech service writes names so).
const NAME=String.raw`(\p{Lu}[\p{Ll}'’]+(?:[ -]\p{Lu}[\p{Ll}'’]+){1,3})`;
const NAME_PATTERNS=[
 new RegExp(String.raw`(?:[Nn]evem|[Nn]év|[Nn]eve|[Nn]ame\s+is|[Nn]ame\s+ist|heiße|heisse|[Ii]me\s+je|[Ii]me)\s*[:,]?\s*(?:a\s+|az\s+)?`+NAME,'u'),
 new RegExp(NAME+String.raw`\s+(?:névre|néven|nevére|nevemre|vagyok|here|speaking|am\s+apparat|tukaj)(?!\p{L})`,'u'),
 new RegExp(String.raw`(?:under|on)\s+(?:the\s+name\s+(?:of\s+)?)?`+NAME,'u'),
 new RegExp(String.raw`(?:auf\s+(?:den\s+namen\s+)?|unter\s+(?:dem\s+namen\s+)?)`+NAME,'iu'),
 new RegExp(String.raw`^\s*`+NAME+String.raw`\s*(?:[,.]|$|\s+(?:az\s+|the\s+|die\s+)?(?:e-?mail|imél|cím))`,'u')];
const NOT_NAME=/^(?:Jó|Igen|Nem|Szia|Hello|Hallo|Dober|Köszönöm|Rendben|Az|Egy|The|Die|Der|Das)\b/u;
export function bookingNameFromText(text){
 const t=String(text||'').trim();
 for(const re of NAME_PATTERNS){const m=re.exec(t);if(m&&!NOT_NAME.test(m[1]))return m[1].trim();}
 return null;
}
