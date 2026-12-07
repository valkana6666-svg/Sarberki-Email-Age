// Owner 2026-12-07: on the phone line the caller can reach a staff member – by pressing 0 or by asking for one – between
// 08:00 and 20:00 (Europe/Budapest); outside those hours a call-back is offered instead. The hours are decided HERE (tested
// server code), never by the language model: the agent transfers only when this answer says transfer:true. OFF unless
// STAFF_TRANSFER=test-only (the staff number and the Telnyx transfer must exist first). No number is kept in the code.
export const STAFF_HOURS={from:8,to:20,timeZone:'Europe/Budapest'};
// A bare „0” / „nulla” is an answer („hány gyerek?” – „nulla”), never the keypad: the agent sends the key as „0-s gomb”.
// „Munkatárssal szeretnék beszélni”, „kapcsoljon egy kollégát”, „élő embert kérek”, the keypad 0 (the agent passes it as
// „0-s gomb”); a question ABOUT the staff („mikor küldi a munkatársuk a levelet?”) is not a request.
const ASK=/(?:munkatárs|kolléga|személyzet|ügyintéz|recepci|élő\s+(?:ember|személy|vonal)|valódi\s+ember|emberrel|operátor|staff|human|real\s+person|someone|mitarbeiter|menschen|kollege|rezeption|osebj|človek|operater)/iu;
const VERB=/(?:beszél|kapcsol|kér|ad(?:j|jon|na)|hív|szeretn|akar|tud(?:ok|nék)\s+beszél|speak|talk|transfer|connect|put\s+me|sprechen|verbind|möcht|govori|povež|želi)/iu;
const KEY=/(?<![\p{L}\d])(?:0-?s\s+gomb|nullás\s+gomb|nulla\s+gomb|gomb\s*:?\s*0|dtmf\s*:?\s*0|taste\s*0|key\s*0|tipka\s*0)(?![\p{L}\d])/iu;
export function isStaffRequest(text){const t=String(text||'');return KEY.test(t)||ASK.test(t)&&VERB.test(t);}
export function withinStaffHours(date=new Date(),hours=STAFF_HOURS){
 const h=Number(new Intl.DateTimeFormat('en-GB',{timeZone:hours.timeZone,hour:'2-digit',hourCycle:'h23'}).format(date));
 return h>=hours.from&&h<hours.to;
}
const NOW_TEXT={hu:'Kapcsolom a munkatársunkat, kérem, tartsa a vonalat.',de:'Ich verbinde Sie mit unserem Mitarbeiter, bitte bleiben Sie dran.',
 en:'I am putting you through to our colleague, please hold the line.',si:'Povezujem vas z našim sodelavcem, prosim, počakajte.'};
const LATER_TEXT={hu:'Munkatársunk reggel 8 és este 8 között érhető el. Szívesen felírom, hogy visszahívjuk ezen a számon; kéri a visszahívást?',
 de:'Unser Team ist zwischen 8 und 20 Uhr erreichbar. Gern notiere ich einen Rückruf an diese Nummer; möchten Sie zurückgerufen werden?',
 en:'Our team is available between 8 am and 8 pm. I can note a call-back to this number; would you like us to call you back?',
 si:'Naša ekipa je dosegljiva med 8. in 20. uro. Z veseljem zabeležim povratni klic na to številko; želite, da vas pokličemo nazaj?'};
// The answer for a staff request: {reply, transfer, callbackOffer}.
export function staffAnswer(lang='hu',date=new Date()){
 const l=NOW_TEXT[lang]?lang:'hu';
 return withinStaffHours(date)?{reply:NOW_TEXT[l],transfer:true,callbackOffer:false}:{reply:LATER_TEXT[l],transfer:false,callbackOffer:true};
}
// Owner 2026-12-07 („Minden legyen előkészítve az utolsó pillanatos bekötésig”): outside the hours the caller may ask for a
// call-back; it is saved as a phone case in the daily view (the caller's line number, the call's transcript). One per call.
// No Pushover yet (owner's decision pending); nothing is sent to the caller.
const CALLBACK_SAVED={hu:'Rendben, felírtam: munkatársunk reggel 8 óra után visszahívja ezen a számon. Köszönjük a hívást!',
 de:'In Ordnung, ich habe es notiert: Unser Team ruft Sie nach 8 Uhr morgens unter dieser Nummer zurück. Danke für Ihren Anruf!',
 en:'All right, I have noted it: our team will call you back on this number after 8 am. Thank you for calling!',
 si:'V redu, zabeležil sem: naša ekipa vas bo po 8. uri zjutraj poklicala nazaj na to številko. Hvala za klic!'};
const CALLBACK_NUMBER={hu:'A hívószáma nem látszik. Kérem, mondja meg a telefonszámát, amelyen visszahívhatjuk.',
 de:'Ihre Nummer ist nicht sichtbar. Bitte nennen Sie mir die Telefonnummer für den Rückruf.',
 en:'Your number is not visible. Please tell me the phone number we should call you back on.',
 si:'Vaša številka ni vidna. Prosim, povejte mi telefonsko številko za povratni klic.'};
const CALLBACK_FAILED={hu:'Elnézést, a visszahívást most nem sikerült felírnom. Kérem, hívjon minket reggel 8 és este 8 között, vagy írjon e-mailben.',
 de:'Entschuldigung, den Rückruf konnte ich gerade nicht notieren. Bitte rufen Sie zwischen 8 und 20 Uhr an oder schreiben Sie eine E-Mail.',
 en:'Sorry, I could not note the call-back right now. Please call us between 8 am and 8 pm or send us an e-mail.',
 si:'Oprostite, povratnega klica zdaj nisem mogel zabeležiti. Pokličite nas med 8. in 20. uro ali nam pišite po e-pošti.'};
// phone: the caller's line number (or the number said when the line shows none); createFn({externalId,facts,summary}).
export async function voiceCallback({phone,conversationId,language='hu',createFn,clock=()=>new Date()}){
 const l=CALLBACK_SAVED[language]?language:'hu';
 if(!phone)return {ok:false,status:'NUMBER_NEEDED',reply:CALLBACK_NUMBER[l]};
 const id=String(conversationId??'').trim();
 if(!/^[A-Za-z0-9_-]{6,100}$/.test(id)||typeof createFn!=='function')return {ok:false,status:'FAILED',reply:CALLBACK_FAILED[l]};
 const when=new Intl.DateTimeFormat('hu-HU',{timeZone:STAFF_HOURS.timeZone,dateStyle:'short',timeStyle:'short'}).format(clock());
 const summary=`VISSZAHÍVÁS-KÉRÉS (munkaidőn kívül, ${when}). A hívó munkatársat kért; reggel 8 után hívjuk vissza ezen a számon. Foglalási adatot nem adott meg.`;
 try{
  const r=await createFn({externalId:'callback_'+id,facts:{phone},summary});
  return r?{ok:true,status:'SAVED',reply:CALLBACK_SAVED[l],caseId:r.caseId}:{ok:false,status:'FAILED',reply:CALLBACK_FAILED[l]};
 }catch(error){
  return error?.code==='ALREADY_RECORDED'?{ok:true,status:'ALREADY_SAVED',reply:CALLBACK_SAVED[l]}:{ok:false,status:'FAILED',reply:CALLBACK_FAILED[l]};
 }
}
