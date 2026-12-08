import {gmailReadableBody} from '../gmail-policy.mjs';
import {automatedMailReason} from '../shared-core/automated-mail-filter.mjs';
import {fishingQuestion} from '../fishing-rules.mjs';
import {guestFactAnswers} from '../business/sarberki/guest-facts.mjs';
import {chatbotReply} from '../chatbot-v1.mjs';

// Presentation only: never changes Gmail, case permissions, or the central reply engine.
// Explicit stay/lake topics plus the existing approved fishing and guest-FAQ matchers.
const TOPIC=/(?<!\p{L})(?:foglal\p{L}*|szállás\p{L}*|szallas\p{L}*|faház\p{L}*|fahaz\p{L}*|apartman\p{L}*|horgász\p{L}*|horgasz\p{L}*|pecá\p{L}*|peca\p{L}*|tó|tavat|tavon|tón\p{L}*|tóhoz|tóról|tóban|booking\p{L}*|accommodat\p{L}*|cabin\p{L}*|fishing|lake\p{L}*|ferienhaus\p{L}*|ferienhäus\p{L}*|unterkunft\p{L}*|buchung\p{L}*|angeln|angelkarte\p{L}*|nastanit\p{L}*|hišk\p{L}*|apartma\p{L}*|rezervac\p{L}*|ribolov\p{L}*|ribišk\p{L}*|jezer\p{L}*)(?!\p{L})/iu;

function relevant(text){
 if(TOPIC.test(text))return true;
 const fishing=fishingQuestion(text,'hu');
 if(fishing&&fishing.kind!=='review')return true;
 const question=/\?|(?<!\p{L})(?:van-e|lehet-e|mikor|mennyi|hány|érdeklőd\p{L}*|erdeklod\p{L}*)(?!\p{L})/iu.test(text);
 if(!question)return false;
 if(guestFactAnswers(text,'hu').length>0)return true;
 // Reuse the current guest router for short questions such as "Van még szabad hely?".
 return ['availability','price','deposit','hotTub','capacity'].includes(chatbotReply({message:text}).intent);
}
export function dailyEmailHeaders(message){
 return Object.fromEntries((message?.payload?.headers||[]).map(h=>[h.name.toLowerCase(),h.value]));
}
export function visibleDailyEmails(messages=[]){
 const records=messages.map(message=>{
  const headers=dailyEmailHeaders(message);
  let text='';try{text=Object.hasOwn(message,'restoredText')?message.restoredText:gmailReadableBody(message.payload);}catch{}
  const allowed=!automatedMailReason(headers);
  return {message,allowed,relevant:allowed&&relevant(`${headers.subject||''}\n${text||''}`)};
 });
 // Gmail thread ids, never the sender alone: another unrelated letter by the same guest stays hidden.
 const threads=new Set(records.filter(r=>r.relevant&&r.message.threadId).map(r=>r.message.threadId));
 return records.filter(r=>r.allowed&&(r.relevant||r.message.threadId&&threads.has(r.message.threadId))).map(r=>r.message);
}
