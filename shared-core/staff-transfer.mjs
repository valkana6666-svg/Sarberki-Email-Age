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
