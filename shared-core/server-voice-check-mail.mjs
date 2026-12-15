// Server-only. Owner 2026-12-15 (PERM-20261215-VOICE-CHECK-MAIL, „Igen, engedélyezem.”): right after a PHONE booking's
// 48-hour option is written to Previo TEST 73521 (read back with the accepted dates), the system e-mails the caller a
// short check letter – stay, party, total – asking them to check it: no answer needed when it is right, a reply or a
// call when anything differs. Without a human click; one recipient (the address the caller gave and had read back), no
// Cc/Bcc, from the test mailbox, once per case (the case store refuses a repeated request). Own switch
// VOICE_CHECK_MAIL=test-only (default off); stop in one step by removing it. Sent time, address and the exact text are
// kept in the log line of the case (no tracking pixel: opens are not measured).
import {gmailAutoToken} from './server-email-auto.mjs';
import {guestRecipientAllowed,newMessageMime} from './server-test-mailbox-send.mjs';
import {CABIN_NAMES} from './price-insert-sentence.mjs';

export const CHECK_MAIL_SWITCH='test-only';
const STAFF_PHONE='+36 30 640 7621';
const huf=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const day=(iso,lang)=>{const [y,m,d]=iso.split('-');return lang==='hu'?`${y}. ${m}. ${d}.`:lang==='en'?`${d}/${m}/${y}`:`${d}.${m}.${y}`;};
const T={
 hu:{subject:'Előzetes foglalása – kérjük, ellenőrizze',hi:n=>n?`Kedves ${n}!`:'Kedves Vendégünk!',intro:'Telefonos foglalása alapján 48 órás előzetes foglalást rögzítettünk Önnek:',
  party:(a,c,ages)=>`${a} felnőtt`+(c?`, ${c} gyermek (${ages.join(', ')} éves)`:''),nights:n=>`${n} éj`,total:'összesen',
  check:'Kérjük, ellenőrizze az adatokat. Ha minden rendben van, nem kell válaszolnia; munkatársunk hamarosan küldi a foglaló befizetésének részleteit.',
  wrong:p=>`Ha bármi eltér, kérjük, válaszoljon erre a levélre, vagy hívja munkatársunkat: ${p}.`,bye:'Üdvözlettel:\nSárberki Horgásztó és Üdülőfalu'},
 de:{subject:'Ihre vorläufige Buchung – bitte prüfen',hi:n=>n?`Guten Tag ${n},`:'Sehr geehrter Gast,',intro:'aufgrund Ihrer telefonischen Buchung haben wir für Sie eine vorläufige Buchung für 48 Stunden angelegt:',
  party:(a,c,ages)=>`${a} Erwachsene`+(c?`, ${c} Kind(er) (${ages.join(', ')} Jahre)`:''),nights:n=>`${n} Nächte`,total:'insgesamt',
  check:'Bitte prüfen Sie die Angaben. Wenn alles stimmt, müssen Sie nicht antworten; unser Team sendet Ihnen in Kürze die Details zur Anzahlung.',
  wrong:p=>`Wenn etwas nicht stimmt, antworten Sie bitte auf diese E-Mail oder rufen Sie unser Team an: ${p}.`,bye:'Mit freundlichen Grüßen\nSárberki Angelsee'},
 en:{subject:'Your provisional booking – please check',hi:n=>n?`Dear ${n},`:'Dear Guest,',intro:'Based on your phone booking we have created a 48-hour provisional booking for you:',
  party:(a,c,ages)=>`${a} adult(s)`+(c?`, ${c} child(ren) (aged ${ages.join(', ')})`:''),nights:n=>`${n} nights`,total:'total',
  check:'Please check the details. If everything is correct, there is no need to reply; our team will soon send you the deposit details.',
  wrong:p=>`If anything is different, please reply to this e-mail or call our team: ${p}.`,bye:'Kind regards,\nSárberki Fishing Lake'},
 si:{subject:'Vaša začasna rezervacija – prosimo, preverite',hi:n=>n?`Spoštovani ${n},`:'Spoštovani gost,',intro:'na podlagi vaše telefonske rezervacije smo za vas ustvarili 48-urno začasno rezervacijo:',
  party:(a,c,ages)=>`${a} odrasli`+(c?`, ${c} otrok (${ages.join(', ')} let)`:''),nights:n=>`${n} noči`,total:'skupaj',
  check:'Prosimo, preverite podatke. Če je vse v redu, vam ni treba odgovoriti; naša ekipa vam bo kmalu poslala podrobnosti predplačila.',
  wrong:p=>`Če kaj ni v redu, odgovorite na to sporočilo ali pokličite našo ekipo: ${p}.`,bye:'Lep pozdrav,\nRibnik Sárberki'}};

// Pure: the letter (subject + text) from the accepted stay and the re-checked total.
export function checkMailLetter({language,name,facts,total}){
 const lang=T[language]?language:'hu',t=T[lang];
 const ages=Array.isArray(facts?.childAges)?facts.childAges:[];
 const nights=Math.round((Date.parse(facts.departure)-Date.parse(facts.arrival))/86400000);
 const cabin=(CABIN_NAMES[facts.cabin]?.[lang]||facts.cabin)+(lang==='hu'?' faház':'');
 const clean=String(name||'').replace(/[\r\n<>]/g,' ').trim().slice(0,60);
 const line=`${cabin}, ${day(facts.arrival,lang)} – ${day(facts.departure,lang)} (${t.nights(nights)}), ${t.party(facts.adults,ages.length,ages)}, ${t.total} ${huf(total)} Ft.`;
 return {subject:t.subject,text:[t.hi(clean),'',t.intro,line,'',t.check,t.wrong(STAFF_PHONE),'',t.bye].join('\n')};
}

// Sends the letter once. Returns 'off' | 'refused' | 'failed' | 'sent' (never throws, never logs the address or text).
export async function sendVoiceCheckMail({env,fetchImpl=globalThis.fetch,to,caseId,language,name,facts,total,tokenFn=gmailAutoToken}){
 if(env?.VOICE_CHECK_MAIL!==CHECK_MAIL_SWITCH)return 'off';
 const address=String(to||'').trim();
 if(!guestRecipientAllowed(address)||typeof caseId!=='string'||!caseId||!Number.isSafeInteger(total)||!facts?.arrival||!facts?.departure)return 'refused';
 let letter;try{letter=checkMailLetter({language,name,facts,total});}catch{return 'refused';}
 const login=await tokenFn(env,fetchImpl);if(!login?.token)return 'failed';
 const raw=Buffer.from(newMessageMime({recipient:address,text:letter.text,subject:letter.subject,marker:'voice-check:'+caseId}),'utf8').toString('base64url');
 try{
  const r=await fetchImpl('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
   headers:{Authorization:'Bearer '+login.token,'Content-Type':'application/json'},body:JSON.stringify({raw})});
  return r.ok?'sent':'failed';
 }catch{return 'failed';}
}
