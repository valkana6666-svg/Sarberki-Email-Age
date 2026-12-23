// Owner 2026-12-21 („Mi történik, ha valaki le akarja mondani?” → „Igen”): a guest who wants to CANCEL on the chat or
// the phone no longer hears only the cancellation terms. The request reaches the staff in the daily view (chat: a short
// contact form; phone: the caller's line number), and a person cancels. Nothing is cancelled automatically, no Previo
// write, no message to the guest, no Pushover (the owner's Pushover rule covers booking requests only).
// A question ABOUT cancelling („Mik a lemondási feltételek?”, „Ha lemondom…?”) is not a request: stayCancellationFromText.
import {stayCancellationFromText} from '../sarberki-core.mjs';

export const isCancellationRequest=text=>stayCancellationFromText(String(text||''));
// Owner 2026-12-22 („Igen, csináld meg”): a request to CHANGE an existing booking („Szeretnék módosítani a foglalásomon.”,
// „Módosítanám a foglalást, 3 helyett 4 fő jönne.”) is handled the same way – the staff change it. A booking word and a
// change verb in one sentence; a negated sentence is not a request. A question („Lehet módosítani a foglalást?”) also
// gets the staff route: the answer is the same (our team changes bookings).
const BOOKING_WORD=/(?:foglalás\p{L}*|foglalas\p{L}*|szállás\p{L}*|szallas\p{L}*|booking\p{L}*|reservation\p{L}*|buchung\p{L}*|reservierung\p{L}*|rezervacij\p{L}*)/iu;
const CHANGE_VERB=/(?<!\p{L})(?:módosít\p{L}*|modosit\p{L}*|változtat\p{L}*|valtoztat\p{L}*|megváltoztat\p{L}*|megvaltoztat\p{L}*|átír\p{L}*|atir\p{L}*|áttesz\p{L}*|átten\p{L}*|átrak\p{L}*|elhalaszt\p{L}*|halaszt\p{L}*|change|changing|modify|modif\p{L}*|amend\p{L}*|reschedul\p{L}*|änder\p{L}*|aender\p{L}*|umbuch\p{L}*|verschieb\p{L}*|spremen\p{L}*|spremin\p{L}*|prestav\p{L}*|át\s+(?:\p{L}+\s+){0,2}(?:ten\p{L}*|tesz\p{L}*|tegy\p{L}*|rak\p{L}*|ír\p{L}*))/iu;
const NEGATED=/(?<!\p{L})(?:nem|ne|not|don['’]t|nicht|kein\p{L}*)(?!\p{L})/iu;
// Bug hunt 2026-12-23: „A foglalásunkat egy nappal később szeretnénk kezdeni” has no change verb – an own booking
// (our/my booking) moved earlier or later is a modification too. A new stay („később érkeznénk”) has no own booking.
const OWN_BOOKING=/(?<!\p{L})(?:foglalás(?:unk|om|aink|aim)\p{L}*|foglalas(?:unk|om)\p{L}*|(?:our|my)\s+(?:booking|reservation|stay)|(?:unsere|meine)\s+(?:buchung|reservierung)|(?:naš|moj)\p{L}*\s+rezervacij\p{L}*)/iu;
const SHIFT=/(?<!\p{L})(?:később|kesobb|korábban|korabban|hamarabb|előbb|elobb|later|earlier|später|spaeter|früher|frueher|kasneje|prej|pozneje)(?!\p{L})/iu;
export function isModificationRequest(text){
 const t=String(text||'').replace(/[ \t]*\n(?![ \t]*\n)[ \t]*/gu,' ');
 if(isCancellationRequest(t))return false;
 return t.split(/(?<=[!?]|(?<!\d)\.)\s+|\n+/u).some(x=>(BOOKING_WORD.test(x)&&CHANGE_VERB.test(x)||OWN_BOOKING.test(x)&&SHIFT.test(x))&&!NEGATED.test(x));
}

const VALID='A lemondás munkatársunk visszaigazolásával érvényes.';
export const CANCEL_TEXT={
 // Chat with the contact form below the message.
 chatForm:{hu:'Megkaptuk a lemondási kérését. A lemondást munkatársunk intézi: kérjük, adja meg alább a nevét és a telefonszámát vagy az e-mail-címét, és felvesszük Önnel a kapcsolatot. '+VALID,
  de:'Wir haben Ihren Stornierungswunsch erhalten. Die Stornierung erledigt unser Team: Bitte geben Sie unten Ihren Namen und Ihre Telefonnummer oder E-Mail-Adresse an, wir melden uns bei Ihnen. Die Stornierung gilt erst nach unserer Bestätigung.',
  en:'We have received your cancellation request. Our team handles cancellations: please enter your name and your phone number or e-mail address below, and we will contact you. The cancellation is valid once our team confirms it.',
  si:'Prejeli smo vašo zahtevo za odpoved. Odpoved uredi naša ekipa: spodaj vpišite svoje ime in telefonsko številko ali e-poštni naslov, pa vas bomo kontaktirali. Odpoved velja šele po potrditvi naše ekipe.'},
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
 formEmail:{hu:'E-mail-cím',de:'E-Mail-Adresse',en:'E-mail address',si:'E-poštni naslov'},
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
 chatForm:{hu:'Megkaptuk a foglalás módosítására vonatkozó kérését. A módosítást munkatársunk intézi: kérjük, adja meg alább a nevét és a telefonszámát vagy az e-mail-címét, és felvesszük Önnel a kapcsolatot. '+MVALID,
  de:'Wir haben Ihren Änderungswunsch erhalten. Buchungsänderungen erledigt unser Team: Bitte geben Sie unten Ihren Namen und Ihre Telefonnummer oder E-Mail-Adresse an, wir melden uns bei Ihnen. Die Änderung gilt erst nach unserer Bestätigung.',
  en:'We have received your request to change your booking. Our team handles booking changes: please enter your name and your phone number or e-mail address below, and we will contact you. The change is valid once our team confirms it.',
  si:'Prejeli smo vašo zahtevo za spremembo rezervacije. Spremembe uredi naša ekipa: spodaj vpišite svoje ime in telefonsko številko ali e-poštni naslov, pa vas bomo kontaktirali. Sprememba velja šele po potrditvi naše ekipe.'},
 noForm:{hu:'A foglalás módosítását munkatársunk intézi. Kérjük, írja meg e-mailben a foglaló nevével, a foglalás dátumával és a kívánt változtatással, vagy hívjon minket. '+MVALID,
  de:'Buchungsänderungen erledigt unser Team. Bitte senden Sie uns per E-Mail den Namen der Buchung, das Reisedatum und die gewünschte Änderung, oder rufen Sie uns an. Die Änderung gilt erst nach unserer Bestätigung.',
  en:'Our team handles booking changes. Please e-mail us the booking name, the dates and the change you would like, or give us a call. The change is valid once our team confirms it.',
  si:'Spremembe rezervacij uredi naša ekipa. Po e-pošti nam pošljite ime rezervacije, datum in želeno spremembo, ali nas pokličite. Sprememba velja šele po potrditvi naše ekipe.'},
 chatSent:{hu:'Köszönjük, a módosítási kérését továbbítottuk munkatársunknak, aki hamarosan felveszi Önnel a kapcsolatot. '+MVALID,
  de:'Vielen Dank, Ihr Änderungswunsch wurde an unser Team weitergeleitet; wir melden uns in Kürze. Die Änderung gilt erst nach unserer Bestätigung.',
  en:'Thank you, your change request has been passed to our team, who will contact you soon. The change is valid once our team confirms it.',
  si:'Hvala, vašo zahtevo za spremembo smo posredovali naši ekipi, ki vas bo kmalu kontaktirala. Sprememba velja šele po potrditvi naše ekipe.'},
 formTitle:{hu:'Foglalás módosítása',de:'Änderungswunsch',en:'Booking change request',si:'Zahteva za spremembo'},
 formEmail:CANCEL_TEXT.formEmail,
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
// The kind of staff request in a message (cancellation first), or null.
export const staffRequestKind=text=>isCancellationRequest(text)?'cancellation':isModificationRequest(text)?'modification':null;

// The phone request: one daily-view case per call (the caller's line number, the call's transcript), like a call-back.
export async function voiceCancellation({phone,conversationId,language='hu',createFn,clock=()=>new Date(),kind='cancellation'}){
 const mod=kind==='modification',T=(k,l)=>cancelText(k,l,mod?'modification':'cancellation');
 const l=['hu','de','en','si'].includes(language)?language:'hu';
 const id=String(conversationId??'').trim();
 if(!phone||!/^[A-Za-z0-9_-]{6,100}$/.test(id)||typeof createFn!=='function')return {ok:false,status:'FAILED',reply:T('phoneFailed',l)};
 const when=new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',dateStyle:'short',timeStyle:'short'}).format(clock());
 const summary=mod?`MÓDOSÍTÁSI KÉRÉS telefonon (${when}). A hívó módosítani szeretné a foglalását; hívd vissza ezen a számon, azonosítsd a foglalást, és a módosítást te intézd. A rendszer semmit nem módosított.`:`LEMONDÁSI KÉRÉS telefonon (${when}). A hívó le szeretné mondani a foglalását; hívd vissza ezen a számon, azonosítsd a foglalást, és a lemondást te intézd. A rendszer semmit nem mondott le.`;
 try{
  const r=await createFn({externalId:(mod?'change_':'cancel_')+id,facts:{phone,language:l},summary});
  return r?{ok:true,status:'SAVED',reply:T('phoneSaved',l),caseId:r.caseId}:{ok:false,status:'FAILED',reply:T('phoneFailed',l)};
 }catch(error){
  return error?.code==='ALREADY_RECORDED'?{ok:true,status:'ALREADY_SAVED',reply:T('phoneSaved',l)}:{ok:false,status:'FAILED',reply:T('phoneFailed',l)};
 }
}
