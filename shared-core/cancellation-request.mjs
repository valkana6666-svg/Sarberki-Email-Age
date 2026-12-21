// Owner 2026-12-21 („Mi történik, ha valaki le akarja mondani?” → „Igen”): a guest who wants to CANCEL on the chat or
// the phone no longer hears only the cancellation terms. The request reaches the staff in the daily view (chat: a short
// contact form; phone: the caller's line number), and a person cancels. Nothing is cancelled automatically, no Previo
// write, no message to the guest, no Pushover (the owner's Pushover rule covers booking requests only).
// A question ABOUT cancelling („Mik a lemondási feltételek?”, „Ha lemondom…?”) is not a request: stayCancellationFromText.
import {stayCancellationFromText} from '../sarberki-core.mjs';

export const isCancellationRequest=text=>stayCancellationFromText(String(text||''));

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
export const cancelText=(key,lang='hu')=>CANCEL_TEXT[key]?.[lang]||CANCEL_TEXT[key]?.hu||'';

// The phone request: one daily-view case per call (the caller's line number, the call's transcript), like a call-back.
export async function voiceCancellation({phone,conversationId,language='hu',createFn,clock=()=>new Date()}){
 const l=['hu','de','en','si'].includes(language)?language:'hu';
 const id=String(conversationId??'').trim();
 if(!phone||!/^[A-Za-z0-9_-]{6,100}$/.test(id)||typeof createFn!=='function')return {ok:false,status:'FAILED',reply:cancelText('phoneFailed',l)};
 const when=new Intl.DateTimeFormat('hu-HU',{timeZone:'Europe/Budapest',dateStyle:'short',timeStyle:'short'}).format(clock());
 const summary=`LEMONDÁSI KÉRÉS telefonon (${when}). A hívó le szeretné mondani a foglalását; hívd vissza ezen a számon, azonosítsd a foglalást, és a lemondást te intézd. A rendszer semmit nem mondott le.`;
 try{
  const r=await createFn({externalId:'cancel_'+id,facts:{phone,language:l},summary});
  return r?{ok:true,status:'SAVED',reply:cancelText('phoneSaved',l),caseId:r.caseId}:{ok:false,status:'FAILED',reply:cancelText('phoneFailed',l)};
 }catch(error){
  return error?.code==='ALREADY_RECORDED'?{ok:true,status:'ALREADY_SAVED',reply:cancelText('phoneSaved',l)}:{ok:false,status:'FAILED',reply:cancelText('phoneFailed',l)};
 }
}
