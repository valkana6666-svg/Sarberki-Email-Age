import {matchBooking,requestsFor,requestNote,isStaffRequestRow} from './staff-request-link.mjs';
import {signOutReason} from '../shared-core/sign-out-reason.mjs';
import {createDailyEmailReader,reviewDisplay} from './napi-email.mjs';
import {createOperatorSession} from '../sarberki-chatbot-project/operator-session.mjs';
import {isIsolatedReviewCaseId} from '../shared-core/isolated-review-case-id.mjs';
import {createCloudCaseRequest} from '../shared-core/cloud-case-request.mjs';
import {createEpochRequestQueue} from '../shared-core/epoch-request-queue.mjs';
import {createIsolatedApprovalReview} from '../shared-core/isolated-approval-review.mjs';
import {createServerChatClient} from '../sarberki-chatbot-project/remote-chat-client.mjs';
import {translationErrorMessage} from '../translation-errors.mjs';
import {CABIN_NAMES,huf,priceExplanation} from '../shared-core/price-insert-sentence.mjs';
import {unitsOfType} from '../shared-core/unit-inventory.mjs';
import {nextStepFor,depositNotice} from './napi-next.mjs';

const TEST_ORIGIN='https://leafy-chimera-2403e5.netlify.app';
// The server session states the deployment's single tenant (live store slice 2); TEST until it says otherwise.
const KNOWN_TENANTS=['sarberki-test','sarberki-live'];
let detailChannel=null;   // channel of the case open in the detail view (owner 2026-11-27)
let TENANT='sarberki-test';
const sections=Object.freeze({
 incoming:['Beérkezett foglalások','Új vendégüzenetek és feldolgozásra váró megkeresések.'],
 // Owner request 2026-11-06: a booking the guest replied to waits here until our answer to that reply is sent.
 followup:['Folytatásra vár','Foglalások, amelyekre a vendég válaszolt, és még nem küldtük el a választ.'],
 approval:['Jóváhagyásra vár','Átnézendő választervezetek.'],
 progress:['Folyamatban','Pontosításra vagy ellenőrzésre váró foglalások.'],
 // No close/reject lifecycle exists on the server yet; never imply closed cases.
 // Owner 2026-11-22: closed = the deposit has arrived (marked by the staff). Cancellations etc. are handled in Previo.
 closed:['Lezárt foglalások','Foglalások, amelyeknél a foglaló beérkezett.']
});
const el=id=>document.getElementById(id);
for(const button of document.querySelectorAll('[data-section]'))button.addEventListener('click',()=>{
 const value=sections[button.dataset.section];if(!value)return;
 for(const item of document.querySelectorAll('[data-section]'))item.setAttribute('aria-pressed',String(item===button));
 el('section-heading').textContent=value[0];el('section-description').textContent=value[1];
 selectedSection=button.dataset.section;renderRows();
 el('cases-title').focus({preventScroll:true});
 el('cases-panel').scrollIntoView({behavior:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
});

const session=createOperatorSession();
let authenticated=false,epoch=0;
const emailReader=createDailyEmailReader({canRead:()=>authenticated,restoreSession:async()=>rememberKey(await session.restore()),
 clientId:document.querySelector('meta[name="google-oauth-client-id"]')?.content,onChange:()=>scheduleSave(),
 // Writer saves a marked test mail as a pending case; the server re-reads it from Gmail with this one-off token.
 // Server triage of the read mails into new / continuation / uncertain / already stored (owner 2026-11-06).
 onTriage:async({token,messageIds})=>{
  const result=await request({tenantId:TENANT,action:'test-mailbox-triage',messageIds},'POST',{'X-Sarberki-Gmail-Token':token});
  if(!Array.isArray(result))throw Error('INVALID_DATA');return result;
 },
 // A guest's reply (followup) continues its existing case (owner decision 2026-11-06).
 onSaveCase:async({messageId,token,followup=false})=>{
  const result=await request({tenantId:TENANT,action:followup?'test-mailbox-followup':'test-mailbox-ingest',messageId},'POST',{'X-Sarberki-Gmail-Token':token});
  if(!isTestMailboxCaseId(result?.caseId)||!Number.isSafeInteger(result.revision))throw Error('INVALID_DATA');
  await loadCases();void openCase(result.caseId);return result;
 }});
// Encrypted local copy of the read mail list, selection and local reply preview, so an iOS relaunch does not
// force a re-read. AES-GCM with a per-login key that only an authenticated, non-idle server session returns;
// expires after 4 hours (the server idle limit) and is deleted on lock/logout. Never a Gmail token; never plaintext.
const STATE_STORE='sarberki-napi-state',STATE_TTL_MS=4*60*60*1000,encoder=new TextEncoder();
let stateKey=null,saveTimer=null,saveQueue=Promise.resolve();
function rememberKey(meta){stateKey=/^[a-f0-9]{64}$/.test(meta?.stateKey||'')?meta.stateKey:null;if(KNOWN_TENANTS.includes(meta?.tenantId))TENANT=meta.tenantId;return meta;}
const toB64=bytes=>{let out='';for(let i=0;i<bytes.length;i+=0x8000)out+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(out);};
const fromB64=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
const aesKey=hex=>crypto.subtle.importKey('raw',Uint8Array.from(hex.match(/../g),h=>parseInt(h,16)),'AES-GCM',false,['encrypt','decrypt']);
const aad=savedAt=>encoder.encode('sarberki-napi-state-v1|'+TENANT+'|'+savedAt);
function dropState(){clearTimeout(saveTimer);saveTimer=null;try{localStorage.removeItem(STATE_STORE);}catch{}}
async function saveState(){
 const key=stateKey,snap=authenticated&&key?emailReader.snapshot():null;
 if(!snap){try{localStorage.removeItem(STATE_STORE);}catch{}return;}
 try{
  const savedAt=Date.now(),iv=crypto.getRandomValues(new Uint8Array(12));
  const data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(savedAt)},await aesKey(key),encoder.encode(JSON.stringify(snap))));
  if(!authenticated||key!==stateKey)return;
  const value=JSON.stringify({v:1,savedAt,iv:toB64(iv),data:toB64(data)});
  if(value.length>3500000)throw Error('TOO_LARGE');
  localStorage.setItem(STATE_STORE,value);
 }catch{try{localStorage.removeItem(STATE_STORE);}catch{}}
}
function queueSave(){saveQueue=saveQueue.then(saveState,saveState);return saveQueue;}
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{saveTimer=null;void queueSave();},400);}
async function loadState(){
 let raw=null;try{raw=localStorage.getItem(STATE_STORE);}catch{}
 if(!raw)return null;
 try{
  const box=JSON.parse(raw),age=Date.now()-box?.savedAt;
  if(box?.v!==1||!Number.isSafeInteger(box.savedAt)||!(age>=-60000&&age<STATE_TTL_MS)||typeof box.iv!=='string'||typeof box.data!=='string'||!stateKey)throw Error('INVALID');
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB64(box.iv),additionalData:aad(box.savedAt)},await aesKey(stateKey),fromB64(box.data));
  return JSON.parse(new TextDecoder().decode(plain));
 }catch{dropState();return null;}
}
let listLoaded=false;
let selectedSection='incoming',rows=[],selected=null,editBase=null,canApprove=false,actionBusy=false,tmCase=null,approvedText=null;
const COPY_LABEL='Jóváhagyott szöveg másolása',SEND_LABEL='Válasz küldése';
let approvedCase=null;
// Price from the existing public price-list calculator (/api/price-reference, TEST site only): the
// operator picks the cabin after checking availability; the result can be inserted into the editor.
let priceCase=null,priceQuote=null,bookingCase=null,oneClick=null;
const isTestMailboxCaseId=id=>typeof id==='string'&&/^tm-[a-f0-9]{12,32}$/.test(id);
const request=createEpochRequestQueue({getEpoch:()=>epoch,isAuthenticated:()=>authenticated,
 prepare:()=>session.restore(),execute:createCloudCaseRequest()});
const review=createIsolatedApprovalReview({enabled:true,client:{
 get:(_tenant,caseId)=>request({tenantId:TENANT,caseId,action:'review-record'},'GET'),
 approve:(_tenant,caseId,expectedRevision,reviewedDraftHash)=>request({tenantId:TENANT,caseId,action:'approve',expectedRevision,reviewedDraftHash})}});
function resetActions(){
 selected=null;editBase=null;canApprove=false;tmCase=null;review.clear();
 for(const id of ['return-draft','reject-draft','decision-reason'])el(id).disabled=true;el('decision-reason').value='';
 el('draft-editor').value='';el('draft-editor').disabled=true;el('save-draft').disabled=true;
 el('approve-draft').disabled=true;el('approve-confirm').checked=false;el('approve-confirm').disabled=true;
}
// Owner 2026-11-22 („tisztítsd ki a kezelőt teljesen”): test cases from before the clean slate are archived – hidden
// from the simple view and its counts; the „Teljes nézet” still shows them (nothing is deleted from the database).
const CLEAN_SLATE='2026-11-22T11:30:00Z';
const simpleView=()=>!!document.body?.classList?.contains?.('simple');
const archived=row=>row.kind!=='test-mailbox'||!(String(row.summary?.receivedAt||'')>=CLEAN_SLATE);
const shown=row=>!simpleView()||!archived(row);
function updateCounts(){
 for(const section of Object.keys(sections))el('count-'+section).textContent=listLoaded?rows.filter(row=>row.category===section&&shown(row)).length+' foglalás':'Nincs betöltve';
}
const ROW_STATUS=Object.freeze({approved_internal:'Jóváhagyva – küldhető',returned_for_edit:'Javításra visszaküldve',rejected:'Elutasítva'});
// Owner 2026-11-13: recognisable rows - guest, house type, stay, guests, mail time, state; the id only as a short tail.
const LIST_BOOKING=Object.freeze({finalized:'Véglegesítve',deposit_received:'Foglaló beérkezett',cancelled:'Lemondva'});
const shortDay=d=>d.slice(5).replace('-','.')+'.';
function mailboxRowLabel(row){
 const s=row.summary||{},parts=[(s.request?.kind==='modification'?'📝 Módosítási kérés · ':s.request?.kind==='cancellation'?'📝 Lemondási kérés · ':'')+(s.channel==='chat'?'💬 Chat · ':s.channel==='phone'?'📞 Telefon · ':'')+(s.name||'Név nélkül')];
 if(s.email)parts.push(s.email);
 if(s.unit)parts.push(s.unit);
 if(s.arrival&&s.departure)parts.push(s.arrival.slice(0,4)+'.'+shortDay(s.arrival)+'–'+shortDay(s.departure));
 if(Number.isInteger(s.guests))parts.push(s.guests+' fő');
 if(s.receivedAt)parts.push((s.channel==='email'||!s.channel?'levél: ':'beérkezett: ')+new Date(s.receivedAt).toLocaleString('hu-HU',{timeZone:'Europe/Budapest',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}));
 const state=LIST_BOOKING[s.booking]||ROW_STATUS[row.approval];if(state)parts.push(state);
 const due=s.booking==='finalized'?depositNotice(s.depositDue):null;if(due?.short)parts.push(due.short);
 if(!s.request&&requestsFor(row,rows).length)parts.push('📝 kérelem érkezett');
 return parts.join(' · ')+' (…'+String(row.caseId).slice(-6)+')';
}
function renderRows(){
 updateCounts();el('cases-title').textContent=sections[selectedSection][0]+' – tárolt tesztfoglalások';
 // Owner 2026-11-14: strict time order, newest first, for every case (chat/phone rows are highlighted instead).
 const archivedCount=rows.filter(row=>row.category===selectedSection&&!shown(row)).length;
 const visible=rows.filter(row=>row.category===selectedSection&&shown(row)).sort((a,b)=>String(b.summary?.receivedAt||'').localeCompare(String(a.summary?.receivedAt||''))),fragment=document.createDocumentFragment();
 visible.forEach((row,index)=>{
  const li=document.createElement('li'),label=document.createElement('span'),button=document.createElement('button');
  // Mailbox cases keep the identity shown by the save receipt even when the list order changes.
  label.textContent=row.kind==='test-mailbox'?mailboxRowLabel(row):'Tesztfoglalás '+(rows.indexOf(row)+1);button.type='button';button.textContent='Megnyitás';
  button.setAttribute('aria-label',label.textContent+' megnyitása');
  button.addEventListener('click',()=>openWithRequest(row.caseId));li.append(label,button);
  // Owner 2026-11-14: a chatbot request is visibly set apart (colour + badge), still in time order.
  if(row.summary?.channel==='chat')li.classList.add('row-chat');else if(row.summary?.channel==='phone')li.classList.add('row-phone');
  // Owner 2026-11-15 („egyszerűsítsd”): cancelled/rejected and old fixture rows are hidden in the simple view.
  if(row.kind!=='test-mailbox'||row.summary?.booking==='cancelled'||row.approval==='rejected')li.className=(li.className?li.className+' ':'')+'row-old';fragment.append(li);
 });
 const old=visible.filter(row=>row.kind!=='test-mailbox'||row.summary?.booking==='cancelled'||row.approval==='rejected').length;

 el('case-list').replaceChildren(fragment);
 if(!authenticated)el('list-status').textContent='A foglalási listához jelentkezzen be a Belépés részben.';
 else if(!listLoaded)el('list-status').textContent='A kategória foglalási listája még nincs betöltve. Nyomja meg az Foglalások frissítése gombot.';
 else el('list-status').textContent=visible.length?'A kiválasztott kategória: '+visible.length+' tárolt tesztfoglalás.':'Ebben a kategóriában nincs elérhető tárolt tesztfoglalás.';
 if(authenticated&&listLoaded&&old&&document.body?.classList?.contains?.('simple'))el('list-status').textContent+=' Ebből '+old+' régi vagy lezárt elrejtve – a „Teljes nézet” mutatja.';
 if(authenticated&&listLoaded&&archivedCount&&simpleView())el('list-status').textContent+=' '+archivedCount+' régebbi teszt archiválva (2026.11.22. előtti) – a „Teljes nézet” mutatja.';
}

let chatEpoch=0,chatBusy=false;
const chat=createServerChatClient({language:'hu',getCsrfToken:async()=>(await session.restore()).csrfToken});
function resetChat(){
 chatEpoch++;chat.reset();el('chat-input').value='';el('chat-output').textContent='';
}
el('chat-form').addEventListener('submit',async event=>{
 event.preventDefault();if(!authenticated||chatBusy||document.visibilityState==='hidden')return;
 const message=el('chat-input').value.trim();if(!message)return;
 const turn=chatEpoch;chatBusy=true;el('chat-send').disabled=true;
 el('chat-output').textContent='Szerveres tesztválasz készül…';
 try{
  const result=await chat.reply(message);
  if(turn!==chatEpoch||!authenticated||document.visibilityState==='hidden')return;
  el('chat-output').textContent=result.text;el('chat-input').value='';
 }catch(error){
  if(turn!==chatEpoch)return;
  if(['AUTH_REQUIRED','FORBIDDEN'].includes(error.message)){failed(error);return;}
  el('chat-output').textContent=error.message==='RATE_LIMITED'?
   'Túl sok kérés. Várjon egy percet, majd próbálja újra.':
   error.message==='INVALID_CHAT_INPUT'?'A beszélgetés elérte a méretkorlátot. Indítson új beszélgetést.':
   'A szerveres teszt most nem elérhető. Próbálja újra később.';
 }finally{chatBusy=false;el('chat-send').disabled=!authenticated;}
});
el('chat-reset').addEventListener('click',resetChat);
function clearDetail(){
 resetActions();hideNext();
 el('detail-messages').replaceChildren();el('detail-facts').textContent='';
 if(el('detail-request')){el('detail-request').hidden=true;el('request-open').hidden=true;}
 el('case-detail').hidden=true;
 for(const id of ['detail-status','detail-summary','detail-capacity','detail-price','detail-draft'])el(id).textContent='';
 el('copy-approved').hidden=true;el('copy-approved').textContent=COPY_LABEL;approvedText=null;
 el('send-approved').hidden=true;el('send-approved').disabled=false;el('send-approved').textContent=SEND_LABEL;approvedCase=null;
 el('price-panel').hidden=true;el('price-result').textContent='';el('price-insert').disabled=true;el('price-available').checked=false;el('price-available').disabled=true;priceCase=null;priceQuote=null;
 el('unavailable-confirm').checked=false;el('unavailable-confirm').disabled=true;el('unavailable-insert').disabled=true;el('unavailable-result').textContent='';
 el('booking-panel').hidden=true;bookingCase=null;resetDiscount(true);resetProforma(true);el('booking-state').textContent='';el('booking-result').textContent='';
 for(const id of ['booking-unit','previo-ref','previo-recorded','previo-auto','booking-finalize','deposit-date','deposit-confirm','deposit-mark','cancel-reason','cancel-confirm','booking-cancel','modify-arrival','modify-departure','modify-unit','modify-confirm','booking-modify'])el(id).disabled=true;
 el('booking-unit').replaceChildren();
 el('previo-ref').value='';el('previo-recorded').checked=false;el('previo-auto').checked=false;el('cancel-confirm').checked=false;el('cancel-reason').value='';el('deposit-confirm').checked=false;el('deposit-date').value='';
 oneClickReset();el('oneclick-wrap').hidden=true;
 el('detail-link').href='../cloud-approval.html';
}
function clearData(message='A listához jelentkezzen be.'){
 epoch++;rows=[];listLoaded=false;updateCounts();
 el('case-list').replaceChildren();clearDetail();el('list-status').textContent=message;
}
function sessionUI(isAuthenticated,message){
 authenticated=isAuthenticated;emailReader.setEnabled(isAuthenticated);document.body?.classList?.toggle?.('signed-in',isAuthenticated);el('session-status').textContent=message;
 el('login').hidden=isAuthenticated;el('logout').hidden=!isAuthenticated;
 el('load-cases').disabled=!isAuthenticated;
 el('chat-input').disabled=!isAuthenticated;el('chat-send').disabled=!isAuthenticated||chatBusy;
 el('chat-reset').disabled=!isAuthenticated;
}
function lockSession(message){
 forgetSwitch();dropState();stateKey=null;setConcealed(false);emailReader.clear();resetChat();session.clear();clearData();el('password').value='';
 sessionUI(false,message);
}
// The view may be concealed during an app switch; results still land in memory and stay hidden.
function current(turn){return turn===epoch&&authenticated;}
function failed(error){
 lockSession(error?.message==='FORBIDDEN'?'Ehhez a művelethez nincs megfelelő jogosultság.':
 error?.message==='AUTH_REQUIRED'?'A bejelentkezés szükséges vagy lejárt.'+signOutReason(error):'Az adatok most nem ellenőrizhetők. Próbálja újra.');
}
async function resume(){
 if(location.origin!==TEST_ORIGIN){lockSession('A kapcsolat csak a kijelölt tesztoldalon használható.');return;}
 if(document.visibilityState==='hidden')return;
 const turn=epoch;
 try{rememberKey(await session.restore());if(turn!==epoch||document.visibilityState==='hidden')return;
  sessionUI(true,'Bejelentkezve.');
  const saved=await loadState();if(turn!==epoch)return;
  if(saved&&emailReader.restoreSnapshot(saved))reloadedAfterSwitch=false;
  else dropState();
  if(reloadedAfterSwitch){reloadedAfterSwitch=false;el('email-status').textContent='Az alkalmazásváltás közben a böngésző újratöltötte az oldalt. A leveleket és a helyi AI-javaslatot biztonsági okból nem tároljuk, ezért olvassa be újra a leveleket.';}
  await loadCases({selectAvailable:true});openLinkedCase();
 }catch(error){if(turn===epoch)failed(error);}
}
el('login').addEventListener('submit',async event=>{
 event.preventDefault();
 if(location.origin!==TEST_ORIGIN){lockSession('A kapcsolat csak a kijelölt tesztoldalon használható.');return;}
 const email=el('email').value.trim(),password=el('password').value;
 el('password').value='';emailReader.clear();resetChat();session.clear();clearData();const turn=epoch;
 sessionUI(false,'Bejelentkezés ellenőrzése…');
 try{dropState();rememberKey(await session.login(email,password));if(turn===epoch&&document.visibilityState!=='hidden'){
  sessionUI(true,'Bejelentkezve.');await loadCases({selectAvailable:true});openLinkedCase();
 }}
 catch(error){if(turn===epoch)failed(error);}
});
el('logout').addEventListener('click',async()=>{
 emailReader.clear();dropState();stateKey=null;forgetSwitch();resetChat();clearData();const turn=epoch;sessionUI(false,'Kijelentkezés ellenőrzése…');
 try{await session.logout();if(turn===epoch&&!authenticated)el('session-status').textContent='Kijelentkezve.';}
 catch{if(turn===epoch&&!authenticated)el('session-status').textContent='A kijelentkezés nem ellenőrizhető. Próbálja újra.';}
});
const tmStatus=Object.freeze({pending:'Jóváhagyásra vár.',returned_for_edit:'Visszaküldve javításra. Writer új tervezetet menthet.',
 rejected:'Elutasítva; a foglalás nyitva marad, Writer új tervezettel újranyithatja.',approved_internal:'Belső jóváhagyás mentve (test-mailbox-v1). A levél a „Válasz küldése” gombbal küldhető (csak a tesztcímre); Previo-foglalást csak a véglegesítés hoz létre.'});
const tmDecisionLabel=Object.freeze({approve:'jóváhagyva',return:'visszaküldve javításra',reject:'elutasítva'});
// Display known adult/child counts when extraction did not supply a separate total.
// This is a read-only label: never infer an unknown child count or change stored facts.
function guestSummary(values){
 if(values.guests)return values.guests;
 const count=value=>(typeof value==='number'||typeof value==='string'&&/^(0|[1-9][0-9]*)$/.test(value))&&Number.isSafeInteger(Number(value))&&Number(value)>=0;
 const parts=[];
 if(count(values.adults))parts.push(values.adults+' felnőtt');
 if(count(values.children))parts.push(values.children+' gyermek');
 return parts.join(', ')||'Nincs megadva';
}
// A foreign-language guest message gets a machine Hungarian translation right under it (server-read text,
// verified numbers; the operator still checks the original). Hungarian messages need none.
async function showTranslation(caseId,turn){
 const note=document.createElement('p');note.className='readout';
 try{
  const result=await request({tenantId:TENANT,caseId,action:'test-mailbox-translate'},'GET');if(!current(turn))return;
  if(result?.caseId!==caseId||result.needed!==true)return;
  if(typeof result.text!=='string')throw Error('TRANSLATION_UNVERIFIED');
  note.textContent='Magyar fordítás (gépi, az eredetivel együtt ellenőrizendő):\n'+result.text;
 }catch(error){if(!current(turn)||error?.message==='AUTH_REQUIRED')return;note.className='muted note';note.textContent='Magyar fordítás: '+translationErrorMessage(error?.message);}
 el('detail-messages').append(note);
}
// Test-mailbox case: same detail panel, own server read model. Edit/decide flags are hints only; the database re-checks.
// Owner feedback 2026-11-06: readable Hungarian time, and the Hungarian draft shown only once.
function localTime(iso){const d=new Date(iso);if(!Number.isFinite(d.getTime()))return String(iso);
 return d.toLocaleString('hu-HU',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});}
function reviewSummary(text,review){return reviewDisplay(text,review)||'Magyar ellenőrző összefoglaló még nincs.';}
async function openTestMailboxCase(caseId,turn,status){
 const record=await request({tenantId:TENANT,caseId,action:'test-mailbox-record'},'GET');if(!current(turn))return;
 if(record?.caseId!==caseId||!Number.isSafeInteger(record.revision)||record.revision<1||!tmStatus[record.approval]||
  !Array.isArray(record.messages)||typeof record.draft?.text!=='string'||!/^[a-f0-9]{64}$/.test(record.draft.hash||'')||!Array.isArray(record.decisions))throw Error('INVALID_DATA');
 const messages=document.createDocumentFragment();
 for(const message of record.messages){
  if(typeof message.text!=='string')throw Error('INVALID_DATA');
  const item=document.createElement('p');item.className='readout';
  // Owner 2026-11-15 („egyszerűsítsd”): the quoted earlier letter is folded in the simple view.
  const own=message.text.split(/\n(?=[^\n]*<[^>\n]+@[^>\n]+>[\s\S]{0,160}?(?:írta|wrote|schrieb|napisal)\s*:)|\n(?=[^\n]*(?:ezt írta|wrote|schrieb|je napisal)[^\n]*:\s*\n)|\n>/u)[0].trimEnd();
  item.textContent=(message.received_at?localTime(message.received_at)+'\n':'')+message.text;
  if(own&&own.length<message.text.trim().length){const short=document.createElement('p');short.className='readout msg-short';short.textContent=(message.received_at?localTime(message.received_at)+'\n':'')+own+'\n(korábbi levelünk idézete elrejtve)';item.setAttribute('data-detail','');messages.append(short);}
  messages.append(item);
 }
 // Owner 2026-11-27: the whole phone conversation – the staff see everything that was said, also after the booking.
 if(record.callTranscript&&Array.isArray(record.callTranscript.lines)&&record.callTranscript.lines.length){
  const mail=record.origin==='email-auto',chat=record.channel==='chat'&&!mail;
  const head=document.createElement('h4');head.textContent=(mail?'Teljes e-mail-levélváltás':chat?'Teljes chat-beszélgetés':'Teljes telefonos beszélgetés')+(record.callTranscript.updatedAt?' (frissítve: '+localTime(record.callTranscript.updatedAt)+')':'');
  const body=document.createElement('p');body.className='readout transcript';
  body.textContent=record.callTranscript.lines.map(l=>(l.role==='agent'?(mail?'🤖 Automatikus válasz: ':chat?'🤖 Chatbot: ':'🤖 Asszisztens: '):(mail?'✉️ Vendég: ':chat?'💬 Vendég: ':'📞 Hívó: '))+l.text).join('\n\n');
  messages.append(head,body);
 }
 const values=record.values||{};
 el('detail-messages').replaceChildren(messages);void showTranslation(caseId,turn);
 el('detail-facts').textContent='Érkezés: '+(values.arrival||'Nincs megadva')+'\nTávozás: '+(values.departure||'Nincs megadva')+
  '\nLétszám: '+guestSummary(values)+'\nHáztípus: '+(values.unit||'Nincs megadva')+contactLines(values);
 // V3-1: phone/chat requests are answered by phone (or a new e-mail), never as a Gmail reply.
 // Owner 2026-11-14: a chat/phone request with an e-mail address can get the approved letter (and voucher) by e-mail.
 const reqMail=typeof record.values?.email==='string'&&record.values.email?record.values.email:'';
 detailChannel=record.channel;
 const chName=record.channel==='phone'?'telefon (AI-recepciós)':record.origin==='email-auto'?'e-mail (automatikus TEST-lánc, Gmail-szál)':'chat';
 const source=record.channel==='phone'||record.channel==='chat'?'Forrás: '+chName+(reqMail?' – e-mail: '+reqMail+'; a jóváhagyott levél a „Küldés e-mailben” gombbal megy ki (új levélként).\n':' – e-mail-cím nincs: válasz visszahívással; a levél a „Jóváhagyott szöveg másolása” gombbal másolható.\n'):'';
 // Chat/phone (owner 2026-11-14): the approved letter goes out by e-mail (if given) or is copied - not 'Válasz küldése'.
 const chanApproved=(record.channel==='phone'||record.channel==='chat')&&record.approval==='approved_internal'&&!status?'Belső jóváhagyás mentve. '+(reqMail?'A levél a „Küldés e-mailben” gombbal küldhető (csak a tesztcímre).':'A levél a „Jóváhagyott szöveg másolása” gombbal másolható; a vendéget hívd vissza.'):null;
 el('detail-status').textContent=source+(chanApproved||status||tmStatus[record.approval]);
 // Owner test 12-05: after the deposit arrived, the stored draft is the earlier (reminder) letter – say so, nothing to send.
 el('detail-draft').textContent=(record.booking?.status==='deposit_received'?'ℹ️ A foglaló beérkezett – ez a korábbi levél, nem kell újra elküldeni.\n\n':'')+record.draft.text;
 el('detail-summary').textContent=reviewSummary(record.draft.text,record.draft.operatorReviewText);
 el('detail-capacity').textContent=record.previoRead===true
  ?'Tesztlevél-foglalás: a szabad helyet és az árat a rendszer a Previo-tesztből (73521) csak olvasva ellenőrzi; ez pillanatfelvétel, nem foglalás – küldés előtt a Previóban is nézd meg.'
  :'Tesztlevél-foglalás (test-mailbox-v1): a szabad helyet a rendszer nem ellenőrzi (Previo-olvasás nincs bekötve) – ár csak kézi Previo-ellenőrzés után illeszthető be; foglalás nincs.';
 el('detail-price').textContent=record.decisions.length?'Döntések: '+record.decisions.map(d=>(tmDecisionLabel[d.decision]||'ismeretlen')+(d.at?' ('+localTime(d.at)+')':'')+(d.reason?' – '+d.reason:'')).join('; '):'';
 tmCase={caseId,revision:record.revision,hash:record.draft.hash,text:record.draft.text};
 // Only an internally approved draft can be copied; an approved draft cannot change, so it is the reviewed text.
 priceCase={caseId,revision:record.revision,values,language:/^(hu|de|en|si)$/.test(values.language||'')?values.language:'hu',editable:record.canEditDraft===true};el('price-panel').hidden=false;el('unavailable-confirm').checked=false;el('unavailable-confirm').disabled=!priceCase.editable;el('unavailable-insert').disabled=true;
 // The case stores the reviewed Hungarian type name ("Családi"); preselect that type, never a silent Deluxe default
 // (owner iPhone test 2026-11-09: a Családi request was priced as Deluxe). Osztott without A/B/C: no preselection.
 const caseCabin=CABIN_NAMES[values.unit]?values.unit:Object.entries(CABIN_NAMES).find(([,n])=>n.hu.toLowerCase()===String(values.unit||'').trim().toLowerCase())?.[0];
 // Owner iPhone test 2026-11-13: a generic "Osztott" 4-guest request was priced as Deluxe (the selector silently kept
 // its first option). Now: the case's type, or for generic "Osztott" the part that fits the party (A/B up to 2, C 3-5,
 // same rule as the automatic unit choice); otherwise the blank option - never a silent default.
 const guests=Number(values.adults||0)+Number(values.children||0),perUnit=Math.ceil(guests/(Number.isInteger(record.unitsRequested)&&record.unitsRequested>1?record.unitsRequested:1));
 const splitGuess=String(values.unit||'').trim().toLowerCase()==='osztott'?(guests>0&&perUnit<=2?'splitA':perUnit>=3&&perUnit<=5?'splitC':''):'';
 el('price-cabin').value=caseCabin||splitGuess||'';
 showBooking(caseId,record);
 if(record.approval==='approved_internal'){approvedText=record.draft.text;el('copy-approved').hidden=false;approvedCase={caseId,revision:record.revision};el('send-approved').hidden=(record.channel==='phone'||record.channel==='chat')&&!reqMail;if(reqMail)el('send-approved').textContent='Küldés e-mailben ('+reqMail+')';}
 if(record.canEditDraft===true){el('draft-editor').value=record.draft.text;el('draft-editor').disabled=false;}
 if(record.canDecide===true&&record.approval==='pending'){
  tmCase.canDecide=true;el('approve-confirm').disabled=false;
  for(const id of ['return-draft','reject-draft','decision-reason'])el(id).disabled=false;
 }
 // Owner 2026-11-15: a booked case repeats its essentials under „Foglalás véglegesítése”; the long operator block is full view only.
 el('detail-summary').className=['finalized','deposit_received','cancelled'].includes(record.booking?.status)?'readout booked-hide':'readout';
 renderNextStep(caseId,record);
}
// Copy for a manual Gmail reply; the separate "Válasz küldése" button sends the approved text server-side (test pair only).
// Feedback is shown on the button itself (the status line is far above on a phone).
el('copy-approved').addEventListener('click',async()=>{
 const text=approvedText,button=el('copy-approved');if(!authenticated||typeof text!=='string')return;
 try{
  await navigator.clipboard.writeText(text);
  button.textContent='Másolva ✓ – illessze be a Gmail-válaszba';
  el('detail-status').textContent='A jóváhagyott szöveg a vágólapra került. A választ kézzel, Gmailből küldje el.';
 }catch{
  // Fallback: select the approved text so the phone's own Copy works.
  try{const range=document.createRange();range.selectNodeContents(el('detail-draft'));const selection=globalThis.getSelection();selection.removeAllRanges();selection.addRange(range);}catch{}
  button.textContent='Nem sikerült – a szöveg kijelölve, használja a Másolás funkciót';
  el('detail-status').textContent='A másolás nem sikerült. Jelölje ki a választervezet szövegét kézzel.';
 }
});
el('price-calc').addEventListener('click',async()=>{
 const target=priceCase;if(!authenticated||!target)return;
 const v=target.values,ages=String(v.child_ages||'').split(',').filter(Boolean).map(Number);
 if(!el('price-cabin').value){el('price-result').textContent='Előbb válaszd ki a háztípust.';return;}
 const input={arrival:v.arrival,departure:v.departure,cabin:el('price-cabin').value,adults:Number(v.adults),children:Number(v.children||0)===ages.length?ages:[]};
 el('price-insert').disabled=true;el('price-available').checked=false;el('price-available').disabled=true;priceQuote=null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.arrival||'')||!/^\d{4}-\d{2}-\d{2}$/.test(input.departure||'')||!Number.isInteger(input.adults)||input.adults<1||Number(v.children||0)!==ages.length){
  el('price-result').textContent='Az árhoz pontos érkezés, távozás, felnőttszám és minden gyermek életkora kell a foglalási adatokban.';return;}
 el('price-result').textContent='Ár számítása…';
 try{
  const response=await fetch('/api/price-reference',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),cache:'no-store',credentials:'same-origin'});
  const quote=await response.json();if(priceCase!==target)return;
  if(!response.ok||quote?.status!=='public_reference'||!Number.isSafeInteger(quote.total)||quote.cabin!==input.cabin)throw Error(typeof quote?.error==='string'?quote.error:'');
  priceQuote=quote;el('price-result').textContent=priceExplanation(quote);
  el('price-available').disabled=!target.editable;
 }catch(error){if(priceCase===target)el('price-result').textContent='Az ár nem számítható: '+(error.message||'ismeretlen hiba')+' Kérjük, kézzel ellenőrizze.';}
});
// The operator confirms availability (Previo read is not connected yet); without it no price is inserted.
el('price-available').addEventListener('change',()=>{el('price-insert').disabled=!(priceQuote&&priceCase?.editable&&el('price-available').checked);
 if(el('price-available').checked){el('unavailable-confirm').checked=false;el('unavailable-insert').disabled=true;}});
// Owner request 2026-11-04: booked period -> no price at all, a server-built "no free cabin" reply instead.
el('unavailable-confirm').addEventListener('change',()=>{const on=el('unavailable-confirm').checked;el('unavailable-insert').disabled=!(on&&priceCase?.editable);
 if(on){el('price-available').checked=false;el('price-insert').disabled=true;}});
// Approving the price saves a SERVER-computed, server-attested priced draft (no browser text); the operator
// confirms availability by hand until the Previo read is connected. Nothing is inserted automatically.
const priceErrors={PRICE_FACTS_MISSING:'A foglalási adatokból hiányzik a pontos dátum, a felnőttszám vagy egy gyermek életkora.',
 PRICE_LINE_MISSING:'A válaszban már nincs meg az általános ármondat (kézzel módosították); az árat kézzel írja be.',
 PRICE_REFUSED:'Az árlista ehhez nem ad igazolt árat; kézi ellenőrzés szükséges.',STORAGE_FAILURE:'Az adatbázis-funkció nem érhető el (valószínűleg még nincs telepítve). Szóljon Claude-nak.',NOT_FOUND:'A foglalás nem található; töltse be újra a listát.',PREVIO_NO_FREE_UNIT:'A Previo szerint a kért időszakra nincs szabad ilyen ház, ezért ár nem illeszthető be. Válasszon más háztípust, vagy használja a „Nincs szabad hely” gombot.',CASE_CONFLICT:'A foglalás közben megváltozott; nyissa meg újra.',
 FORBIDDEN:'Ehhez nincs írási jog, vagy a funkció nincs telepítve.',TEST_MAILBOX_REJECTED:'Az adatbázis elutasította (lehet, hogy a frissítés még nincs telepítve).'};
el('price-insert').addEventListener('click',async()=>{
 const target=priceCase,quote=priceQuote;if(!authenticated||!target||!quote||!el('price-available').checked||actionBusy)return;
 const turn=epoch;actionBusy=true;el('price-insert').disabled=true;el('price-result').textContent+='\n\nÁr jóváhagyása és mentése…';
 try{
  const result=await request({tenantId:TENANT,caseId:target.caseId,action:'test-mailbox-price',expectedRevision:target.revision,cabin:quote.cabin,availabilityConfirmed:true});
  if(!current(turn))return;
  if(result?.caseId!==target.caseId||result.revision!==target.revision+1||result.approval!=='pending')throw Error('INVALID_DATA');
  rows=[];listLoaded=false;updateCounts();el('case-list').replaceChildren();
  const previoNote=result.previo?.decision==='AVAILABLE'?' Previo: '+result.previo.free+' szabad (pillanatfelvétel).':result.previo?' Previo: nem adott biztos eredményt, a kézi ellenőrzés érvényes.':'';
  const rgNote=typeof result.returningGuest==='string'&&result.returningGuest?' '+result.returningGuest:'';
  await openTestMailboxCase(target.caseId,turn,'Ár jóváhagyva és beillesztve ('+huf(result.total)+' Ft).'+rgNote+previoNote+' A tervezet jóváhagyásra vár.');
 }catch(error){
  if(!current(turn))return;
  if(error?.message==='AUTH_REQUIRED')failed(error);
  else{el('price-result').textContent+='\nNem sikerült: '+(priceErrors[error?.message]||'a mentés nem igazolt; nincs automatikus ismétlés.');el('price-insert').disabled=false;}
 }finally{actionBusy=false;}
});
const unavailableErrors={ALREADY_UNAVAILABLE:'A válasz már a „nincs szabad hely” szöveg.',DRAFT_SHAPE_UNKNOWN:'A tervezet szerkezete nem ismerhető fel (kézzel módosították); a választ kézzel írja meg.',
 CASE_CONFLICT:'A foglalás közben megváltozott; nyissa meg újra.',FORBIDDEN:'Ehhez nincs írási jog, vagy a funkció nincs telepítve.',
 TEST_MAILBOX_REJECTED:'Az adatbázis elutasította (lehet, hogy a frissítés még nincs telepítve).',
 // Owner video 2026-11-06: a missing database function surfaced only as a generic message.
 STORAGE_FAILURE:'Az adatbázis-funkció nem érhető el (valószínűleg még nincs telepítve). Szóljon Claude-nak; addig a választ kézzel írja meg.',NOT_FOUND:'A foglalás nem található; töltse be újra a listát.'};
el('unavailable-insert').addEventListener('click',async()=>{
 const target=priceCase;if(!authenticated||!target||!target.editable||!el('unavailable-confirm').checked||actionBusy)return;
 const turn=epoch;actionBusy=true;el('unavailable-insert').disabled=true;el('unavailable-result').textContent='Ár nélküli „nincs szabad hely” válasz mentése…';
 try{
  const result=await request({tenantId:TENANT,caseId:target.caseId,action:'test-mailbox-unavailable',expectedRevision:target.revision,unavailableConfirmed:true});
  if(!current(turn))return;
  if(result?.caseId!==target.caseId||result.revision!==target.revision+1||result.approval!=='pending')throw Error('INVALID_DATA');
  rows=[];listLoaded=false;updateCounts();el('case-list').replaceChildren();
  await openTestMailboxCase(target.caseId,turn,'„Nincs szabad hely” válasz mentve, ár nélkül. A tervezet jóváhagyásra vár.');
 }catch(error){
  if(!current(turn))return;
  if(error?.message==='AUTH_REQUIRED')failed(error);
  else{el('unavailable-result').textContent='Nem sikerült: '+(unavailableErrors[error?.message]||'a mentés nem igazolt; nincs automatikus ismétlés.');el('unavailable-insert').disabled=false;}
 }finally{actionBusy=false;}
});

// V1 booking completion (2026-11-06): finalized only after the operator's Previo attestation; the deposit is a
// separate step. The server builds the confirmation letter; it still goes through approval and the send button.
const bookingStatus={finalized:'Véglegesítve (Previóban rögzítve) – a foglaló még nem érkezett meg.',deposit_received:'Foglaló beérkezett.',cancelled:'Lemondva.'};
function showBooking(caseId,record){
 document.body?.classList?.remove?.('in-previo');
 const b=record.booking;bookingCase={caseId,revision:record.revision,intent:typeof record.bookingIntent==='string'&&record.bookingIntent.length>0};el('booking-panel').hidden=false;
 const dep=b?.deposit&&Number.isSafeInteger(b.deposit.amount)?'\nFoglaló: '+b.deposit.pct+'% = '+huf(b.deposit.amount)+' Ft, határidő: '+new Date(b.deposit.deadlineUtc).toLocaleString('hu-HU',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
 const intent=typeof record.bookingIntent==='string'&&record.bookingIntent?'🟢 A vendég foglalni szeretne („'+record.bookingIntent+'”). Rögzítsd a Previóban, majd: Véglegesítés.\n':'';
 el('booking-state').textContent=intent+(b?(bookingStatus[b.status]||'Ismeretlen állapot')+(Array.isArray(b.units)?'\nEgységek: '+b.units.join(', '):b.unit?'\nEgység: '+b.unit:'')+(b.previoReference?'\nPrevio-hivatkozás: '+b.previoReference:'')+dep+(b.depositReceivedOn?'\nBeérkezett: '+(/^\d{4}-\d{2}-\d{2}$/.test(b.depositReceivedOn)?b.depositReceivedOn.replaceAll('-','. ')+'.':b.depositReceivedOn):''):'Még nincs véglegesítve.');
 // Owner 2026-12-04: the „%” button for a booking that is in Previo under our number (V2-…).
 resetDiscount(!(b&&['finalized','deposit_received'].includes(b.status)&&/^V2-\d{1,12}$/.test(String(b.previoReference||''))));
 resetProforma(!(b&&['finalized','deposit_received'].includes(b.status)&&/^V2-\d{1,12}$/.test(String(b.previoReference||''))));
 const fin=record.canFinalize===true,dpt=record.canMarkDeposit===true;
 // Units of the booking's cabin type only (V2 step 1b); the server and database re-check collisions.
 const cabinKey=Object.entries(CABIN_NAMES).find(([,n])=>n.hu.toLowerCase()===String(record.values?.unit||'').trim().toLowerCase())?.[0];
 // Multi-unit (owner 2026-11-11): as many units as the guest asked for; A and B apartments form one pool (A+B pair).
 // Generic "Osztott" (2026-11-12): every split unit; the server prices by the chosen units (A/B or C).
 const genericSplit=String(record.values?.unit||'').trim().toLowerCase()==='osztott';
 const poolKeys=genericSplit?['splitA','splitB','splitC']:cabinKey==='splitA'||cabinKey==='splitB'?['splitA','splitB']:cabinKey?[cabinKey]:[];
 bookingUnitsNeeded=Number.isInteger(record.unitsRequested)&&record.unitsRequested>1?record.unitsRequested:1;
 const options=poolKeys.flatMap(k=>unitsOfType(k)).map(u=>{const o=document.createElement('option');o.value=u.id;o.textContent=u.id;return o;});
 const blank=document.createElement('option');blank.value='';blank.textContent=cabinKey?'– válassz –':'Előbb add meg a háztípust';
 el('booking-unit').multiple=bookingUnitsNeeded>1;el('booking-unit').size=bookingUnitsNeeded>1?Math.min(8,options.length):1;
 if(bookingUnitsNeeded>1)blank.textContent='– válassz '+bookingUnitsNeeded+' egységet –';
 el('booking-unit').replaceChildren(...(bookingUnitsNeeded>1?[]:[blank]),...options);el('booking-unit').disabled=!fin||!(cabinKey||genericSplit);
 // The unit-level Previo suggestion (neighbouring split units) is preselected; the operator may change it.
 const suggested=String(record.draft?.operatorReviewText||'').match(/(?:javaslat egymás mellett|szabad elhelyezés): ((?:7|8|9|10)\/[ABC](?: \+ (?:7|8|9|10)\/[ABC])*)/)?.[1]?.split(' + ')||[];
 if(fin&&!b&&suggested.length===bookingUnitsNeeded&&suggested.every(id=>options.some(o=>o.value===id))){
  for(const o of el('booking-unit').options)o.selected=suggested.includes(o.value);
  if(bookingUnitsNeeded===1)el('booking-unit').value=suggested[0];
  el('booking-state').textContent+='\nJavasolt egymás melletti egységek (Previo, csak olvasva): '+suggested.join(' + ')+' – előre kijelölve.';
 }else if(fin&&!['finalized','deposit_received'].includes(b?.status)&&(cabinKey||genericSplit))suggestFreeUnits(caseId,record.revision);
 if(record.previoRead===true)showPrevioStatus(caseId,record.revision,record);
 if(record.values?.arrival&&record.values?.departure)showLiveAvailability(caseId,record.revision);
 if(record.booking?.status==='finalized')showPaymentHint(caseId,record.revision);
 for(const id of ['previo-ref','previo-recorded'])el(id).disabled=!fin;
 // V2: offered only when the server says it can write the Previo TEST booking itself.
 el('previo-auto-wrap').hidden=record.previoWrite!==true;el('previo-auto').disabled=!fin||record.previoWrite!==true;el('previo-auto').checked=false;
 // One-click V2: only for an account with write AND approve, V2 writer on, not finalized (server hint; re-checked).
 // Owner 2026-11-15: the guest's name is required for a Previo booking; editable here before booking.
 const canContact=record.canEditContact===true;el('contact-wrap').hidden=!canContact;el('contact-save').disabled=!canContact;
 el('contact-name').value=typeof record.values?.name==='string'?record.values.name:'';el('contact-email').value=typeof record.values?.email==='string'?record.values.email:'';
 if(canContact&&fin&&!el('contact-name').value.trim())el('booking-state').textContent+='\n⛔ Hiányzik a vendég neve – írd be lent, és mentsd (foglalás csak névvel).';
 oneClickReset();el('oneclick-wrap').hidden=record.canOneClick!==true;
 // Owner iPhone practice 2026-11-13: two similar buttons confused; with one-click available the manual path is folded.
 el('manual-path').open=record.canOneClick!==true;
 for(const id of ['deposit-date','deposit-confirm'])el(id).disabled=!dpt;
 for(const id of ['cancel-reason','cancel-confirm'])el(id).disabled=record.canCancelBooking!==true;el('cancel-confirm').checked=false;el('cancel-reason').value='';
 // V2 modification: same type's units, current values preselected.
 const canModify=record.canModifyBooking===true;el('modify-wrap').hidden=!canModify;
 for(const id of ['modify-arrival','modify-departure','modify-unit','modify-confirm'])el(id).disabled=!canModify;
 el('modify-confirm').checked=false;el('modify-arrival').value=record.values?.arrival||'';el('modify-departure').value=record.values?.departure||'';
 // Generic split booking: offer only the booked unit's split type (A/B or C).
 const modifyKeys=genericSplit&&b?.unit?(/\/C$/.test(b.unit)?['splitC']:['splitA','splitB']):poolKeys;
 el('modify-unit').replaceChildren(...modifyKeys.flatMap(k=>unitsOfType(k)).map(u=>{const o=document.createElement('option');o.value=u.id;o.textContent=u.id;return o;}));
 if(b?.unit)el('modify-unit').value=b.unit;
 if(dpt)el('deposit-date').value=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Budapest'});
 el('oneclick-preview').disabled=!(record.canOneClick===true&&[0,bookingUnitsNeeded].includes(selectedUnits().length));
}
const bookingErrors={REMINDER_NOT_DUE:'Az emlékeztető csak a határidő előtti utolsó 2 napban küldhető.',REMINDER_ALREADY_SENT:'Ehhez a foglaláshoz már ment emlékeztető.',PREVIO_NOT_CONFIRMED:'A Previóban még nincs megerősítve ez a foglalás.',PREVIO_PRICE_EDITED:'A Previóban átírták az árat – a levelet kézzel egyeztesd (vagy állítsd vissza az árat).',PREVIO_PREFILLED_OTHER_UNIT:'Ez a foglalás a Previóban már előre ki van töltve egy másik egységen. Hagyd üresen a választót (vagy válaszd azt az egységet), hogy a Previóban lévőt használjuk.',PREVIO_DATES_EDITED:'A Previóban módosították ennek a foglalásnak a dátumát. Az ügy dátumát még kézzel kell igazítani (Módosítás), utána hagyd jóvá.',PREVIO_RECORDING_REQUIRED:'Add meg a Previo-hivatkozást, és pipáld be a rögzítést.',ALREADY_FINALIZED:'Ez a foglalás már véglegesítve van.',
 CONFIRMATION_FACTS_MISSING:'Hiányzik a pontos dátum, a felnőttszám vagy egy gyermek életkora.',CONFIRMATION_CABIN_UNKNOWN:'A háztípus nincs egyértelműen megadva.',
 CONFIRMATION_PRICE_MISSING:'Az árlista ehhez nem ad igazolt árat; kézi ellenőrzés szükséges.',DEPOSIT_POLICY_UNVERIFIED:'A foglaló határideje nem számítható (pl. múltbeli érkezés).',
 NOT_FINALIZED:'Előbb véglegesíteni kell a foglalást.',UNIT_TAKEN:'Ez az egység erre az időszakra már foglalt (egy másik véglegesített foglalás miatt). Válassz másik egységet.',UNITS_MIXED_SPLIT:'Osztott A/B és C egység vegyesen: az ár kézi számítást igényel (külön foglalások vagy kézi ár).',UNIT_NOT_IN_TYPE:'Ez az egység nem a foglalás háztípusához tartozik.',UNITS_COUNT_MISMATCH:'Pontosan annyi egységet válassz, ahányat a vendég kért.',UNITS_INVALID:'Az egységválasztás érvénytelen (ismétlődés?).',PREVIO_WRITE_DISABLED:'A Previo-írás (V2) nincs bekapcsolva.',NOT_ACTIVE_BOOKING:'Csak véglegesített foglalás mondható le vagy módosítható.',NOTHING_CHANGED:'Nincs változás a dátumban vagy az egységben.',PREVIO_MANUAL_BOOKING:'Kézzel rögzített Previo-foglalás: a Previóban módosítsd.',MULTI_UNIT_MODIFY_UNSUPPORTED:'Több egységes foglalás módosítása még nem támogatott.',PREVIO_MODIFY_UNVERIFIED:'A Previo-módosítás nem igazolható – nézd meg a Previóban.',PREVIO_MODIFY_NOT_REVERTED:'FIGYELEM: a Previóban módosult, nálunk nem mentődött, és a visszaállítás sem sikerült – nézd meg a Previóban!',INVALID_REASON:'Adj meg rövid lemondási okot (egy sor).',CANCEL_NOT_CONFIRMED:'Pipáld be a lemondás megerősítését.',PREVIO_WRITE_UNCERTAIN:'A Previo nem igazolta a létrehozást – nézd meg a Previóban, mielőtt újra próbálod.',PREVIO_BOOKING_NOT_ACTIVE:'Ehhez az ügyhöz a Previóban már van egy lemondott foglalás – kézi ellenőrzés kell.',PREVIO_ORPHAN_OPTION:'A Previóban létrejött az opció, de nálunk nem mentődött, és a lemondás sem igazolt – nézd meg a Previóban!',PREVIO_AUTH_REFUSED:'A Previo elutasította a kulcsot.',PREVIO_REJECTED:'A Previo elutasította a foglalást.',PREVIO_TIMEOUT:'A Previo nem válaszolt időben.',PREVIO_UNAVAILABLE:'A Previo nem érhető el.',UNIT_TAKEN_IN_PREVIO:'A Previo szerint ez az egység erre az időszakra egy másik foglalás miatt foglalt. Válassz másik egységet.',INVALID_DATE:'Érvénytelen dátum.',CASE_CONFLICT:'A foglalás közben megváltozott; nyisd meg újra.',
 PREVIEW_CHANGED:'Az adatok az előnézet óta változtak – nem történt írás. Készíts új előnézetet.',PREVIO_UNIT_UNVERIFIED:'A Previo most nem igazolta, hogy az egység szabad – nem történt írás.',ONECLICK_ROLE_REQUIRED:'Ehhez a fióknak rögzítő és jóváhagyó jog is kell.',ONECLICK_NOT_CONFIRMED:'Pipáld be, hogy az előnézetet elolvastad.',NO_FREE_UNIT:'Ebben a háztípusban a kért időszakra nincs szabad ház (a Previo szerint).',AUTO_UNIT_UNAVAILABLE:'Itt nem tudok automatikusan házat választani – válassz egységet kézzel.',
 NAME_REQUIRED:'Hiányzik a vendég neve – írd be fent („Vendég neve”), és mentsd.',INVALID_INPUT:'Hibás adat (pl. a név vagy az e-mail-cím formátuma).',
 FORBIDDEN:'Ehhez nincs írási jog.',STORAGE_FAILURE:'Az adatbázis-funkció nem érhető el (valószínűleg még nincs telepítve). Szólj Claude-nak.',
 TEST_MAILBOX_REJECTED:'Az adatbázis elutasította (lehet, hogy a frissítés még nincs telepítve).',NOT_FOUND:'A foglalás nem található; töltsd be újra a listát.'};
let bookingUnitsNeeded=1;
// Owner 2026-11-13: always offer free unit(s) automatically (our bookings + Previo, read only); the operator may change
// them. Applied only while the same case is open and nothing was chosen by hand meanwhile.
// #9 7005064928: what Previo shows for this case right now (read-only; the staff decide in Previo).
// Owner 2026-12-06: the guest's contact stays visible on every case – also after the option was cancelled – so the staff
// can call back or rebook by hand.
function contactLines(values){
 const t=x=>typeof x==='string'&&x.trim()?x.trim():'';
 const name=t(values.name),phone=t(values.phone),mail=t(values.email);
 return '\nNév: '+(name||'Nincs megadva')+'\nTelefon: '+(phone||'Nincs megadva')+'\nE-mail: '+(mail||'Nincs megadva');
}
async function showPrevioStatus(caseId,revision,record=null){
 const turn=epoch;
 try{
  const r=await request({tenantId:TENANT,caseId,action:'test-mailbox-previo-status'},'GET');
  if(!current(turn)||bookingCase?.caseId!==caseId||bookingCase.revision!==revision||r?.caseId!==caseId||typeof r.line!=='string'||!r.line)return;
  el('booking-state').textContent+='\n'+r.line;
  // Owner 2026-11-21 (option A): a booking already in Previo is approved THERE (status → „megerősítve”) and the guest
  // gets Previo's own voucher (envelope). The daily view offers no second approval or letter for it.
  if(['option','confirmed'].includes(r.state)){
   // Owner 2026-11-21 (screenshots): only what matters for a booking already in Previo – no draft, no "approve/send" texts.
   document.body?.classList?.add?.('in-previo');
   // Owner 2026-11-27 (screenshot): a phone booking was labelled „Forrás: chat” – the real channel, and a phone option is
   // not cancelled by the system (the automatic expiry cancellation is for chat options only).
   el('detail-status').textContent='Forrás: '+(detailChannel==='phone'?'telefon (AI-recepciós)':'chat')+'. A foglalás már bent van a Previóban – ott kezeld (ellenőrzés, jóváhagyás, módosítás, lemondás, voucher).'+(detailChannel==='phone'&&r.state==='option'?' Az opciót a rendszer nem mondja le magától: ha nem erősítitek meg, mondd le a Previóban.':'');
   el('booking-state').textContent=el('booking-state').textContent.split('\n').filter(l=>!/^🟢|^Még nincs véglegesítve|^📝 A Previo-tesztben már előre kitöltve/.test(l)).join('\n');
  }
  // Owner 2026-11-22: an expired option is cancelled by the system (or the staff cancelled it in Previo): no reply,
  // approval or letter is offered for it any more.
  if(r.state==='cancelled'){
   document.body?.classList?.add?.('in-previo');
   el('detail-status').textContent='A foglalás a Previóban lemondva (például lejárt opció). Itt nincs teendő.';
   if(nextCase?.caseId===caseId){if(nextTimer){clearInterval(nextTimer);nextTimer=null;}
    nextCase={...nextCase,step:{kind:'handoff',label:null,ask:null}};el('next-step').hidden=false;el('next-go').hidden=true;el('next-yes').hidden=true;el('next-no').hidden=true;
    el('next-result').textContent='';el('next-text').textContent='❌ A Previóban lemondva – a ház újra szabad. Ha a vendég mégis kéri, új foglalás kell (chat vagy e-mail).';}
   return;
  }
  // Owner 2026-11-27: after a preliminary letter, the Previo confirmation brings the final letter first (then the deposit step).
  const finalDue=r.state==='confirmed'&&record?.booking?.status==='finalized'&&record?.booking?.letterKind==='preliminary';
  if(['option','confirmed'].includes(r.state)&&nextCase?.caseId===caseId&&(finalDue||!['handoff','deposit','reminder'].includes(nextCase.step?.kind))){
   if(nextTimer){clearInterval(nextTimer);nextTimer=null;}el('next-result').textContent=''; // a started preview is not needed any more
   nextCase={...nextCase,step:{kind:'handoff',label:null,ask:null}};el('next-step').hidden=false;el('next-go').hidden=true;el('next-yes').hidden=true;el('next-no').hidden=true;
   const finalized=['finalized','deposit_received'].includes(record?.booking?.status);
   const mail=typeof record?.values?.email==='string'&&record.values.email.length>0;
   // Owner 2026-11-21: after the staff confirmed in Previo, the guest always gets OUR confirmation letter (one click).
   // Owner 2026-11-27: two letters – an optional PRELIMINARY one while Previo shows an option, and the FINAL one once
   // the option is switched to a confirmed booking in Previo (also after a preliminary letter).
   const kindSent=record?.booking?.letterKind||null,can=mail&&record?.canOneClick===true;
   const FINAL_LABEL='Véglegesített foglalás visszaigazolása e-mailben';
   const offer=(step,text)=>{nextCase={...nextCase,step};el('next-go').textContent=step.label;el('next-go').hidden=false;el('next-go').disabled=false;el('next-text').textContent=text;};
   if(r.state==='confirmed'&&!finalized&&can)
    offer({kind:'previoLetter',label:FINAL_LABEL,ask:'Elküldöd a vendégnek a végleges visszaigazolást a Previóban véglegesített adatokkal (ház, dátum, ár, foglaló)?'},
     '✅ A Previóban az opció véglegesített foglalásra váltva. Küldd el a vendégnek a végleges visszaigazolást e-mailben.');
   else if(r.state==='confirmed'&&record?.booking?.status==='finalized'&&kindSent==='preliminary'&&mail&&record?.canFinalLetter===true)
    offer({kind:'previoLetter',final:true,label:FINAL_LABEL,ask:'Az előzetes visszaigazolás már kiment. Elküldöd most a végleges visszaigazolást (ugyanaz a foglalási szám, ár és foglaló-határidő)?'},
     '✅ A Previóban az opció véglegesített foglalásra váltva (az előzetes visszaigazolás már kiment). Küldd el a végleges visszaigazolást e-mailben.');
   else if(r.state==='option'&&!finalized&&can)
    offer({kind:'previoLetter',sendNow:true,label:'Előzetes visszaigazolás küldése',ask:'Elküldöd MOST a vendégnek az előzetes visszaigazolást (ház, dátum, ár, foglaló és határideje)? A levél szerint a foglalás a foglaló beérkezése után válik véglegessé; a Previóban opció marad.'},
     '📝 A foglalás a Previóban opció (még nem végleges). Ha szeretnéd, már most küldhetsz előzetes visszaigazolást: a vendég megtudja, hogy rögzítettük a foglalását. Nem kötelező – ha a Previóban véglegesítitek („megerősítve”), utána itt a végleges visszaigazolás küldhető.');
   else el('next-text').textContent=r.state==='option'
    ?(finalized?'📨 Az előzetes visszaigazolás elment. A foglalás a Previóban még opció – ha véglegesítitek („megerősítve”), itt küldheted a végleges visszaigazolást.'
     :'📝 Ez a foglalás már bent van a Previóban (opció). Ellenőrizd a Previóban, és állítsd „megerősítve”-re – utána itt elküldheted a vendégnek a visszaigazoló levelet.')
    :finalized?'✅ Véglegesített foglalás, a visszaigazolás elküldve. Itt nincs több teendő.':'✅ A Previóban véglegesítve.'+(mail?'':' (Nincs e-mail-cím – értesítsd telefonon.)');
  }
 }catch{}
}
// Owner 2026-11-25: a Previo payment that probably is the deposit – a suggestion next to the "Foglaló beérkezett" step.
async function showPaymentHint(caseId,revision){
 const turn=epoch;
 try{
  const r=await request({tenantId:TENANT,caseId,action:'test-mailbox-payment-hint'},'GET');
  if(!current(turn)||bookingCase?.caseId!==caseId||bookingCase.revision!==revision||r?.caseId!==caseId||typeof r.line!=='string'||!r.line)return;
  el('booking-state').textContent+='\n'+r.line;
  if(nextCase?.caseId===caseId&&['deposit','reminder'].includes(nextCase.step?.kind)&&/^💰 Valószínűleg/.test(r.line))el('next-text').textContent=r.line+'\n'+el('next-text').textContent;
 }catch{}
}
// Owner 2026-11-23: the LIVE Previo availability is shown only (information); the server answers line:null when off.
async function showLiveAvailability(caseId,revision){
 const turn=epoch;
 try{
  const r=await request({tenantId:TENANT,caseId,action:'test-mailbox-live-availability'},'GET');
  if(!current(turn)||bookingCase?.caseId!==caseId||bookingCase.revision!==revision||r?.caseId!==caseId||typeof r.line!=='string'||!r.line)return;
  el('booking-state').textContent+='\n'+r.line;
 }catch{}
}
async function suggestFreeUnits(caseId,revision){
 const turn=epoch;
 try{
  const r=await request({tenantId:TENANT,caseId,action:'test-mailbox-suggest-units'},'GET');
  if(!current(turn)||bookingCase?.caseId!==caseId||bookingCase.revision!==revision||selectedUnits().length)return;
  if(r?.caseId!==caseId||!Array.isArray(r.units)||r.units.length!==bookingUnitsNeeded)return;
  const opts=[...el('booking-unit').options];if(!r.units.every(u=>opts.some(o=>o.value===u)))return;
  for(const o of opts)o.selected=r.units.includes(o.value);if(bookingUnitsNeeded===1)el('booking-unit').value=r.units[0];
  el('booking-state').textContent+=r.prefilled?'\n📝 A Previo-tesztben már előre kitöltve (opció): '+r.units[0]+'. egység – ezt használjuk (ha a Previóban áthelyezték, az új egységet).'
   :'\nJavasolt szabad egység'+(r.units.length>1?'ek':'')+' (saját foglalások + Previo, csak olvasva): '+r.units.join(', ')+' – előre kijelölve, átírható.';
  bookingInputs();
 }catch(error){
  if(!current(turn)||bookingCase?.caseId!==caseId)return;
  if(error?.message==='AUTH_REQUIRED')return;
  el('booking-state').textContent+='\n'+(error?.message==='NO_FREE_UNIT'?'Nincs szabad ház ebben a típusban a kért időszakra (Previo szerint).':'Automatikus házjavaslat most nem érhető el – válassz kézzel.');
 }
}
const selectedUnits=()=>bookingUnitsNeeded>1?[...el('booking-unit').selectedOptions].map(o=>o.value).filter(Boolean):[el('booking-unit').value].filter(Boolean);
const bookingInputs=event=>{const auto=el('previo-auto').checked&&!el('previo-auto').disabled;
 if(event?.target?.id==='booking-unit')oneClickReset();
 el('oneclick-preview').disabled=!(bookingCase&&!el('oneclick-wrap').hidden&&[0,bookingUnitsNeeded].includes(selectedUnits().length));
 for(const id of ['previo-ref','previo-recorded'])if(bookingCase&&!el('previo-auto').disabled)el(id).disabled=auto;
 el('booking-finalize').disabled=!(bookingCase&&selectedUnits().length===bookingUnitsNeeded&&(auto||!el('previo-ref').disabled&&/^[A-Za-z0-9\/_.-]{1,40}$/.test(el('previo-ref').value.trim())&&el('previo-recorded').checked));
 el('deposit-mark').disabled=!(bookingCase&&!el('deposit-confirm').disabled&&el('deposit-confirm').checked&&/^\d{4}-\d{2}-\d{2}$/.test(el('deposit-date').value));
 el('booking-cancel').disabled=!(bookingCase&&!el('cancel-confirm').disabled&&el('cancel-confirm').checked&&el('cancel-reason').value.trim().length>0);
 el('booking-modify').disabled=!(bookingCase&&!el('modify-confirm').disabled&&el('modify-confirm').checked&&/^\d{4}-\d{2}-\d{2}$/.test(el('modify-arrival').value)&&el('modify-departure').value>el('modify-arrival').value&&el('modify-unit').value);};
for(const id of ['booking-unit','previo-ref','previo-recorded','previo-auto','deposit-date','deposit-confirm','cancel-reason','cancel-confirm','modify-arrival','modify-departure','modify-unit','modify-confirm'])el(id).addEventListener('input',bookingInputs),el(id).addEventListener('change',bookingInputs);
async function bookingAction(button,body,done){
 const target=bookingCase;if(!authenticated||!target||actionBusy)return;
 const turn=epoch;actionBusy=true;el(button).disabled=true;el('booking-result').textContent='Mentés…';
 try{
  const result=await request({tenantId:TENANT,caseId:target.caseId,expectedRevision:target.revision,...body});
  if(!current(turn))return;
  const steps=body.action==='test-mailbox-oneclick'&&result?.approved===true?2:1;
  if(result?.caseId!==target.caseId||result.revision!==target.revision+steps)throw Error('INVALID_DATA');
  rows=[];listLoaded=false;updateCounts();el('case-list').replaceChildren();
  const message=done(result);
  await openTestMailboxCase(target.caseId,turn,message);
  // The result stays next to the booking buttons too (it said "Mentés…" after a successful action).
  if(current(turn))el('booking-result').textContent=message;
 }catch(error){
  if(!current(turn))return;
  if(error?.message==='AUTH_REQUIRED')failed(error);
  else{el('booking-result').textContent='Nem sikerült: '+(bookingErrors[error?.message]||'a mentés nem igazolt; nincs automatikus ismétlés.');el(button).disabled=false;}
 }finally{actionBusy=false;}
}
el('booking-finalize').addEventListener('click',()=>{const auto=el('previo-auto').checked&&!el('previo-auto').disabled;
 const chosen=selectedUnits(),unitPart=chosen.length>1?{unit:chosen[0],units:chosen}:{unit:chosen[0]};
 bookingAction('booking-finalize',auto?{action:'test-mailbox-confirm',...unitPart,previoAuto:true}
  :{action:'test-mailbox-confirm',...unitPart,previoReference:el('previo-ref').value.trim(),previoRecorded:el('previo-recorded').checked},
 r=>'Véglegesítve'+(auto?', a Previo-tesztben opcióként rögzítve':'')+'. Visszaigazoló levél elkészült'+(r.deposit?' (foglaló: '+huf(r.deposit.amount)+' Ft)':'')+'; jóváhagyásra vár, utána küldhető.');});
// One-click V2 (PERM-20261112-ONECLICK): preview -> one checkbox -> one button. The hash binds the button to exactly
// the preview the operator read; the server recomputes it and stops before any write if anything changed.
const oneClickBlockers={PREVIO_WRITE_DISABLED:'a Previo-írás (V2) nincs bekapcsolva',ALREADY_APPROVED:'a levél már jóvá van hagyva',
 PREVIO_UNIT_UNVERIFIED:'a Previo most nem igazolta, hogy az egység szabad',PREVIO_PRICE_MISMATCH:'a Previo-ár eltér az árlistától',
 ONECLICK_ROLE_REQUIRED:'ehhez a fióknak rögzítő és jóváhagyó jog is kell',NAME_REQUIRED:'hiányzik a vendég neve – írd be fent, és mentsd'};
const oneClickPrice={match:'egyezik a Previo-árral',mismatch:'ELTÉR a Previo-ártól',multi_unit:'több egység: Previo-ár nem összevetve',
 not_comparable:'gyermekes eset: Previo-ár nem összevethető',unreadable:'Previo-ár most nem olvasható',not_checked:'Previo-ár nincs ellenőrizve'};
function oneClickReset(){oneClick=null;el('oneclick-summary').textContent='';el('oneclick-confirm').checked=false;el('oneclick-confirm').disabled=true;el('oneclick-go').disabled=true;}
el('oneclick-preview').addEventListener('click',async()=>{
 // No unit chosen -> the server picks free unit(s) (owner 2026-11-13); a manual choice always wins.
 const target=bookingCase,chosen=selectedUnits(),auto=chosen.length===0;if(!authenticated||!target||actionBusy||!auto&&chosen.length!==bookingUnitsNeeded)return;
 const turn=epoch;oneClickReset();el('oneclick-preview').disabled=true;el('oneclick-summary').textContent='Előnézet készül (Previo-olvasás)…';
 try{
  const p=await request({tenantId:TENANT,caseId:target.caseId,action:'test-mailbox-oneclick-preview',...(auto?{unit:'auto'}:{unit:chosen[0],...(chosen.length>1?{units:chosen.join(',')}:{})})},'GET');
  if(!current(turn)||bookingCase!==target)return;
  if(p?.caseId!==target.caseId||p.revision!==target.revision||!/^[a-f0-9]{64}$/.test(p.previewHash||'')||typeof p.letterText!=='string'||!Array.isArray(p.units)||p.units.length!==bookingUnitsNeeded)throw Error('INVALID_DATA');
  // Show the server's choice in the selector; changing it afterwards resets this preview (manual override).
  if(auto){for(const o of el('booking-unit').options)o.selected=p.units.includes(o.value);if(bookingUnitsNeeded===1)el('booking-unit').value=p.units[0];}
  const deadline=new Date(p.deposit?.receiptDeadlineUtc).toLocaleString('hu-HU',{timeZone:'Europe/Budapest'});
  // Owner 2026-11-13: the first mail is only an inquiry; book after the guest's explicit yes. A warning, not a block
  // (a phone confirmation is valid too).
  const noIntent=target.intent!==true?'⚠️ A vendég még nem írta vissza, hogy foglalni szeretne. Csak akkor foglalj, ha elfogadta az ajánlatot (pl. telefonon).\n':'';
  const rgLine=typeof p.returningGuest==='string'&&p.returningGuest?p.returningGuest+'\n':'';
  const pre=rgLine+(p.prefilled?'📝 A Previo-tesztben már előre kitöltve (opció) – a Previóban ellenőrzött/javított egység: '+p.units.join(', ')+'.\n':'');
  el('oneclick-summary').textContent=pre+noIntent+(p.ready?'✅ Minden ellenőrzés rendben.':'⛔ Nem indítható: '+p.blockers.map(b=>oneClickBlockers[b]||b).join('; ')+'.')+
   '\n'+(auto?'Automatikusan választott egység':'Egység')+(p.units.length>1?'ek: ':': ')+p.units.join(', ')+(auto?' (a választóban átírható)':'')+(p.blockers.includes('PREVIO_UNIT_UNVERIFIED')?'':' (Previo: szabad)')+
   '\nÁr: '+huf(p.total)+' Ft – '+(oneClickPrice[p.price?.status]||'')+
   '\nFoglaló: '+p.deposit.pct+'% = '+huf(p.deposit.amount)+' Ft, határidő kb. '+deadline+' (a véglegesítés pillanatától számít)'+
   '\nFoglalási szám a levélben: '+p.voucher+'\n\n— A vendégnek szóló visszaigazoló levél —\n'+p.letterText;
  if(p.ready){oneClick={caseId:target.caseId,revision:target.revision,previewHash:p.previewHash,units:p.units};el('oneclick-confirm').disabled=false;}
 }catch(error){
  if(!current(turn))return;
  if(error?.message==='AUTH_REQUIRED')failed(error);
  else el('oneclick-summary').textContent='Előnézet nem készült: '+(bookingErrors[error?.message]||'ismeretlen hiba; próbáld újra.');
 }finally{if(current(turn))el('oneclick-preview').disabled=false;}
});
el('oneclick-confirm').addEventListener('change',()=>{el('oneclick-go').disabled=!(oneClick&&bookingCase?.caseId===oneClick.caseId&&bookingCase.revision===oneClick.revision&&el('oneclick-confirm').checked);});
el('oneclick-go').addEventListener('click',()=>{
 const o=oneClick;if(!o||!el('oneclick-confirm').checked||bookingCase?.caseId!==o.caseId||bookingCase.revision!==o.revision)return;
 const unitPart=o.units.length>1?{unit:o.units[0],units:o.units}:{unit:o.units[0]};
 el('oneclick-confirm').disabled=true;
 bookingAction('oneclick-go',{action:'test-mailbox-oneclick',...unitPart,previewHash:o.previewHash,oneClickConfirmed:true},
  r=>'✅ Kész: a foglalás rögzítve a Previo-tesztben (opció). Innen a Previóban folytasd: adatok ellenőrzése/javítása, voucher, díjbekérő, előleg- és végszámla.');
});
el('contact-save').addEventListener('click',()=>bookingAction('contact-save',{action:'test-mailbox-contact',name:el('contact-name').value.trim(),email:el('contact-email').value.trim()},
 () =>'Név / e-mail mentve.'));
el('deposit-mark').addEventListener('click',()=>bookingAction('deposit-mark',{action:'test-mailbox-deposit',receivedOn:el('deposit-date').value,depositConfirmed:el('deposit-confirm').checked},
 r=>'Foglaló beérkezése rögzítve.'+(r.previoSync==='confirmed'?' A Previo-tesztben megerősítve (zöld).':r.previoSync==='confirm_failed'?' FIGYELEM: a Previo-megerősítés nem sikerült – nézd meg a Previóban.':'')));
el('booking-modify').addEventListener('click',()=>bookingAction('booking-modify',{action:'test-mailbox-modify',arrival:el('modify-arrival').value,departure:el('modify-departure').value,unit:el('modify-unit').value,modifyConfirmed:el('modify-confirm').checked},
 r=>'Foglalás módosítva, a Previo-tesztben is. Új visszaigazoló levél készült'+(r.deposit?' (foglaló: '+huf(r.deposit.amount)+' Ft)':'')+'; jóváhagyásra vár.'));
el('booking-cancel').addEventListener('click',()=>bookingAction('booking-cancel',{action:'test-mailbox-cancel',reason:el('cancel-reason').value.trim(),cancelConfirmed:el('cancel-confirm').checked},
 r=>'Foglalás lemondva.'+(r.previoSync==='cancelled'?' A Previo-tesztben is lemondva.':r.previoSync==='cancel_failed'?' FIGYELEM: a Previo-lemondás nem sikerült – mondd le kézzel a Previóban.':r.previoSync==='manual'?' A Previóban kézzel mondd le (nem V2-foglalás).':'')+' Vendéglevél nem ment.'));
// Sends the stored, approved reply through the server (test pair only). The browser sends no text.
const sendErrors={FORBIDDEN:'A küldés nincs bekapcsolva, vagy nincs jóváhagyói jog.',SEND_OUTCOME_UNKNOWN:'Egy korábbi küldés eredménye nem ismert. Nézze meg a Gmailben (Elküldött levelek); nem küldjük újra automatikusan.',STORAGE_FAILURE:'A küldési napló nem érhető el, ezért nem küldtük el.',NOT_APPROVED:'Csak jóváhagyott válasz küldhető.',
 RECIPIENT_NOT_ALLOWED:'Ez a címzett nem engedélyezett vagy nem érvényes e-mail-cím.',CASE_CONFLICT:'A foglalás közben megváltozott; nyissa meg újra.',
 NO_EMAIL:'Ehhez az igényhez nincs e-mail-cím – válaszolj visszahívással.',SEND_LEDGER_REQUIRED:'A küldési napló nincs bekapcsolva, ezért új levél nem küldhető (dupla küldés elleni védelem).',GMAIL_AUTH_REQUIRED:'A Google-küldési engedély szükséges.',NOT_EMAIL_CASE:'Telefonos vagy chates igény: válaszolj visszahívással; Gmail-válasz nem küldhető.',WRONG_GMAIL_ACCOUNT:'A sarberkiprojecttest@gmail.com fiókot válassza.',
 LOADING:'A Google-belépés betöltődik; nyomja meg újra.',CONSENT:'A Google-engedély nem érkezett meg.',CHANGED:'A belépés közben megváltozott; nyomja meg újra.'};
el('send-approved').addEventListener('click',()=>{
 const target=approvedCase,button=el('send-approved');if(!authenticated||!target||button.disabled)return;
 button.disabled=true;button.textContent='Google-engedély…';
 const failedSend=code=>{if(approvedCase!==target)return;button.disabled=false;button.textContent='Nem ment el – '+(sendErrors[code]||'a küldés nem igazolt; nincs automatikus ismétlés.');};
 emailReader.requestSendToken(async token=>{
  if(approvedCase!==target||!authenticated)return;
  button.textContent='Küldés…';
  try{
   const result=await request({tenantId:TENANT,caseId:target.caseId,action:'test-mailbox-send',expectedRevision:target.revision,...proformaFor(target.caseId)},'POST',{'X-Sarberki-Gmail-Token':token});
   if(approvedCase!==target)return;
   if(result?.caseId!==target.caseId||!['sent','already_sent'].includes(result.status))throw Error('INVALID_DATA');
   button.textContent=result.status==='sent'?'Elküldve ✓':'Már el volt küldve ✓ – nem küldtük újra';
  }catch(error){failedSend(error?.message);}
 },failedSend);
});
async function tmMutate(kind){
 const base=tmCase;if(actionBusy||!authenticated||!base)return;
 const text=el('draft-editor').value,reason=el('decision-reason').value.trim();
 if(kind==='redraft'&&(!text.trim()||text===base.text))return;
 if(kind!=='redraft'&&(!base.canDecide||kind==='approve'&&!el('approve-confirm').checked))return;
 const turn=epoch;actionBusy=true;resetActions();el('detail-status').textContent='Művelet ellenőrzése…';
 try{
  const input=kind==='redraft'?{tenantId:TENANT,caseId:base.caseId,action:'test-mailbox-redraft',expectedRevision:base.revision,draftText:text}:
   {tenantId:TENANT,caseId:base.caseId,action:'test-mailbox-decide',decision:kind,expectedRevision:base.revision,reviewedDraftHash:base.hash,...(reason&&kind!=='approve'?{reason}:{})};
  const result=await request(input);if(!current(turn))return;
  const expected=kind==='redraft'?'pending':{approve:'approved_internal',return:'returned_for_edit',reject:'rejected'}[kind];
  if(result?.caseId!==base.caseId||result.revision!==base.revision+1||result.approval!==expected)throw Error('INVALID_DATA');
  rows=[];listLoaded=false;updateCounts();el('case-list').replaceChildren();
  await openTestMailboxCase(base.caseId,turn,kind==='redraft'?'Új tervezet mentve és visszaolvasva. Független jóváhagyásra vár.':
   kind==='approve'?'Belső jóváhagyás mentve és visszaolvasva (test-mailbox-v1). A levél a „Válasz küldése” gombbal küldhető (csak a tesztcímre); Previo-foglalást csak a véglegesítés hoz létre.':
   kind==='return'?'Visszaküldés mentve és visszaolvasva. Writer új tervezetet menthet.':'Elutasítás mentve és visszaolvasva. A foglalás nyitva marad.');
 }catch(error){if(current(turn)){
  if(error.message==='AUTH_REQUIRED')failed(error);
  else {clearDetail();el('list-status').textContent=error.message==='FORBIDDEN'?'A művelethez nincs megfelelő jogosultság.':'A mentés eredménye nem igazolt, vagy a foglalás közben megváltozott. Töltse be újra; nincs automatikus ismétlés.';}
 }}finally{actionBusy=false;}
}
// Owner 2026-11-24: a Pushover link (?case=tm-…) opens that booking right after sign-in, once.
let linkedCase=(()=>{try{const c=new URLSearchParams(location.search).get('case');return /^tm-[a-f0-9]{12,32}$/.test(c||'')?c:null;}catch{return null;}})();
function openLinkedCase(){
 const id=linkedCase;if(!id||!authenticated)return;linkedCase=null;
 // Owner 2026-12-23: a change/cancellation request link opens the booking it belongs to (the request is shown on it).
 const asked=rows.find(r=>r.caseId===id),match=isStaffRequestRow(asked)?matchBooking(asked,rows):null,target=match?match.caseId:id;
 const row=rows.find(r=>r.caseId===target);
 if(row&&sections[row.category]){const tile=document.querySelector('[data-section="'+row.category+'"]');if(tile)tile.click();}
 // Owner 2026-12-03: the opened booking comes into view at once (the list above can be long on the phone).
 void openWithRequest(target).then(()=>{const d=el('case-detail');if(!d.hidden)d.scrollIntoView({block:'start'});});
}
// Owner 2026-12-23: a booking shows the guest's change/cancellation request that belongs to it, and the request shows
// its booking – one tap between them. Read only; matched by the booking's e-mail and name (staff-request-link.mjs).
function showRequestLink(caseId){
 const row=rows.find(r=>r.caseId===caseId);if(!row||!el('detail-request')||el('case-detail').hidden)return;
 let text='',other=null,label='';
 if(isStaffRequestRow(row)){other=matchBooking(row,rows);
  text=other?'Ez a kérelem ehhez a foglaláshoz tartozik (azonos név és e-mail-cím).\n\n'+requestNote(row,other):requestNote(row,null)+'\n\nA foglalást név és e-mail-cím alapján nem találtuk a listában – keresd meg kézzel.';label='Foglalás megnyitása';}
 else{const reqs=requestsFor(row,rows);if(!reqs.length)return;other=reqs[0];
  text=requestNote(other,row)+(reqs.length>1?'\n\n(További kérelmek: '+(reqs.length-1)+')':'');label='Kérelem megnyitása';}
 el('request-text').textContent=text;el('detail-request').hidden=false;
 const b=el('request-open');b.hidden=!other;if(other){b.textContent=label;b.onclick=()=>openWithRequest(other.caseId);}
}
const openWithRequest=caseId=>openCase(caseId).then(()=>showRequestLink(caseId));
async function openCase(caseId){
 if(!authenticated||actionBusy)return;
 if(isTestMailboxCaseId(caseId)){
  clearDetail();const turn=++epoch;el('case-detail').hidden=false;el('detail-status').textContent='Foglalás ellenőrzése…';
  try{await openTestMailboxCase(caseId,turn);}
  catch(error){if(current(turn)){clearDetail();if(['AUTH_REQUIRED','FORBIDDEN'].includes(error.message))failed(error);else el('list-status').textContent='A foglalás most nem tölthető be. Töltse be újra a foglalásokat.';}}
  return;
 }
 if(!isIsolatedReviewCaseId(caseId))return;
 clearDetail();const turn=++epoch;el('case-detail').hidden=false;el('detail-status').textContent='Foglalás ellenőrzése…';
 try{
  const record=await request({tenantId:TENANT,caseId,action:'review-record'},'GET');if(!current(turn))return;
  if(record?.tenantId!==TENANT||record.caseId!==caseId||!Number.isSafeInteger(record.revision)||record.revision<1||
   !Array.isArray(record.data?.messages)||!record.data?.state?.values)throw Error('INVALID_DATA');
  const values=record.data.state.values,draft=record.data.drafts?.at(-1);
  const messages=document.createDocumentFragment();
  for(const message of record.data.messages){
   if(typeof message.text!=='string')throw Error('INVALID_DATA');
   const item=document.createElement('p');item.className='readout';
   item.textContent=(message.received_at?localTime(message.received_at)+'\n':'')+message.text;messages.append(item);
  }
  el('detail-messages').replaceChildren(messages);
  el('detail-facts').textContent='Érkezés: '+(values.arrival||'Nincs megadva')+'\nTávozás: '+(values.departure||'Nincs megadva')+
   '\nLétszám: '+guestSummary(values)+'\nHáztípus: '+(values.unit||'Nincs megadva');
  el('detail-status').textContent=record.data.state.approval==='internally_approved'?'Belső jóváhagyás mentve. A foglalás folyamatban van; nincs elküldött levél vagy Previo-foglalás.':'A közös foglalástárból betöltött tesztfoglalás.';
  el('detail-draft').textContent=draft?.text||'Még nincs tárolt választervezet.';
  el('detail-summary').textContent=draft?.operatorReviewText||'Magyar ellenőrző összefoglaló még nincs.';
  el('detail-capacity').textContent='Tesztadat. Valós foglalhatóság ebből nem igazolt.';
  el('detail-price').textContent=record.approvalBlockedReason?'A jóváhagyáshoz szükséges foglalásra kötött ár- és kapacitásbizonyíték hiányzik.':'';
  el('detail-link').href='../cloud-approval.html?'+new URLSearchParams({caseId});
  const draftCurrent=draft?.revision===record.data.state.revision&&draft?.basedOnMessageCount===record.data.messages.length;
  if(draft&&!draftCurrent)el('detail-price').textContent='A tárolt válasz korábbi foglalási állapothoz tartozik. Új ellenőrzött tervezet szükséges; szerkesztése és jóváhagyása itt tiltott.';
  if(draftCurrent&&record.data.state.approval==='pending'&&draft?.text&&
   (record.approvalBlockedReason==='EXACT_REVIEW_EVIDENCE_REQUIRED'||draft.synthetic===true&&draft.reviewStatus==='internal_review_required')){
   const loaded=await review.load(caseId);if(!current(turn))return;
   if(loaded.revision!==record.revision)throw Error('CASE_CONFLICT');
   selected=loaded;canApprove=record.canApproveDraft===true&&!loaded.approvalBlockedReason;
   el('approve-confirm').disabled=!canApprove;
   if(loaded.canEditDraft){editBase=loaded;el('draft-editor').value=loaded.text;el('draft-editor').disabled=false;}
  }
 }catch(error){if(current(turn)){clearDetail();if(['AUTH_REQUIRED','FORBIDDEN'].includes(error.message))failed(error);else el('list-status').textContent='A foglalás most nem tölthető be. Töltse be újra a foglalásokat.';}}
}
el('draft-editor').addEventListener('input',()=>{
 if(tmCase){
  // Editing the draft withdraws any pending decision on the loaded version.
  if(tmCase.canDecide){tmCase.canDecide=false;el('approve-confirm').checked=false;el('approve-confirm').disabled=true;el('approve-draft').disabled=true;
   for(const id of ['return-draft','reject-draft','decision-reason'])el(id).disabled=true;}
  el('save-draft').disabled=actionBusy||el('draft-editor').value===tmCase.text||!el('draft-editor').value.trim();return;
 }
 review.clear();selected=null;canApprove=false;el('approve-confirm').checked=false;el('approve-confirm').disabled=true;el('approve-draft').disabled=true;
 el('save-draft').disabled=actionBusy||!editBase||el('draft-editor').value===editBase.text||!el('draft-editor').value.trim();
});
el('approve-confirm').addEventListener('change',()=>{el('approve-draft').disabled=actionBusy||!(tmCase?.canDecide||selected&&canApprove)||!el('approve-confirm').checked;});
async function mutate(kind){
 if(actionBusy||!authenticated)return;
 const base=kind==='edit'?editBase:selected,text=el('draft-editor').value;
 if(!base||kind==='approve'&&(!canApprove||!el('approve-confirm').checked))return;
 const turn=epoch;actionBusy=true;resetActions();el('detail-status').textContent='Művelet ellenőrzése…';
 try{
  let record;
  if(kind==='edit')record=await request({tenantId:TENANT,caseId:base.caseId,action:'edit-draft',expectedRevision:base.revision,expectedDraftHash:base.hash,editedDraftText:text});
  else record=await request({tenantId:TENANT,caseId:base.caseId,action:'approve',expectedRevision:base.revision,reviewedDraftHash:base.hash});
  if(!current(turn))return;
  if(record?.caseId!==base.caseId||record.tenantId!==TENANT||record.revision!==base.revision+1||
   (kind==='edit'?(record.data?.drafts?.at(-1)?.text!==text||record.data.state.approval!=='pending'):
    (record.data?.state?.approval!=='internally_approved'||record.data.serverApproval?.draftHash!==base.hash)))throw Error('INVALID_DATA');
  const back=await request({tenantId:TENANT,caseId:base.caseId,action:'review-record'},'GET');if(!current(turn))return;
  if(back.revision!==record.revision)throw Error('CASE_CONFLICT');
  rows=[];listLoaded=false;updateCounts();el('case-list').replaceChildren();
  el('detail-status').textContent=kind==='edit'?'Módosítás mentve és visszaolvasva. A jóváhagyó külön nyissa meg újra.':'Belső jóváhagyás mentve és visszaolvasva. Nincs levélküldés vagy Previo-foglalás.';
  el('detail-draft').textContent=back.data.drafts.at(-1).text;
 }catch(error){if(current(turn)){
  if(error.message==='AUTH_REQUIRED')failed(error);
  else {clearDetail();el('list-status').textContent=error.message==='FORBIDDEN'?'A művelethez nincs megfelelő jogosultság.':'A mentés eredménye nem igazolt, vagy a foglalás közben megváltozott. Töltse be újra; nincs automatikus ismétlés.';}
 }}finally{actionBusy=false;}
}
el('save-draft').addEventListener('click',()=>tmCase?tmMutate('redraft'):mutate('edit'));
el('approve-draft').addEventListener('click',()=>tmCase?tmMutate('approve'):mutate('approve'));
el('return-draft').addEventListener('click',()=>tmMutate('return'));
// Owner 2026-11-15 („Ez így nagyon bonyolult”): Elutasítás is visible in the simple view; one confirm against a mis-tap.
el('reject-draft').addEventListener('click',()=>{if(typeof confirm!=='function'||confirm('Elutasítod ezt az ügyet? Vendéglevél nem megy, a Previóban sem történik semmi.'))tmMutate('reject');});
async function loadCases({selectAvailable=false}={}){
 if(!authenticated||actionBusy)return;
 clearData('Foglalások ellenőrzése…');const turn=epoch;el('load-cases').disabled=true;
 try{
  const result=await request({tenantId:TENANT,action:'daily-list'},'GET');if(!current(turn))return;
  if(!Array.isArray(result)||result.length>100)throw Error('INVALID_DATA');
  const seen=new Set();
  for(const row of result){if(row?.tenantId!==TENANT||!(row.kind==='test-mailbox'?isTestMailboxCaseId(row.caseId):isIsolatedReviewCaseId(row.caseId))||!Number.isSafeInteger(row.revision)||row.revision<1||!sections[row.category]||seen.has(row.caseId))throw Error('INVALID_DATA');seen.add(row.caseId);}
  rows=result;listLoaded=true;
  if(selectAvailable&&rows.length&&!rows.some(row=>row.category===selectedSection)){
   selectedSection=rows[0].category;
   for(const item of document.querySelectorAll('[data-section]'))item.setAttribute('aria-pressed',String(item.dataset.section===selectedSection));
   el('section-heading').textContent=sections[selectedSection][0];el('section-description').textContent=sections[selectedSection][1];
  }
  renderRows();

 }catch(error){if(current(turn)){
  if(['AUTH_REQUIRED','FORBIDDEN'].includes(error.message))failed(error);
  else {clearData('A foglaláskezelési backend most nem elérhető. Később próbálja újra.');}
 }}finally{if(authenticated)el('load-cases').disabled=false;}
}
el('load-cases').addEventListener('click',()=>loadCases());
// App switch (iPhone): conceal, keep in-memory state, and on return let the server decide.
// The server enforces the 4-hour inactivity limit; a rejected restore locks and clears.
let concealed=false,lastActivity=0;
const ACTIVITY_REFRESH_MS=5*60*1000,SWITCH_MARK='sarberki-napi-concealed-at';
const authError=error=>['AUTH_REQUIRED','FORBIDDEN'].includes(error?.message);
// Only a timestamp is kept, to tell an iOS reload or home-screen relaunch apart from a normal return.
// localStorage is expected to outlive an iOS home-screen relaunch, unlike sessionStorage. No mail, AI text or token.
function markSwitch(){try{localStorage.setItem(SWITCH_MARK,String(Date.now()));}catch{}}
function forgetSwitch(){try{localStorage.removeItem(SWITCH_MARK);}catch{}}
function setConcealed(value,message='Munkamenet ellenőrzése…'){
 concealed=value;document.body?.classList.toggle('concealed',value);if(document.body?.dataset)document.body.dataset.concealedMessage=message;
}
function conceal(){if(!authenticated||concealed)return;setConcealed(true);markSwitch();emailReader.conceal();clearTimeout(saveTimer);saveTimer=null;void queueSave();}
async function reveal(){
 if(!concealed){void resume();return;}
 if(document.visibilityState==='hidden')return;
 const turn=epoch;
 try{rememberKey(await session.restore());if(turn!==epoch||!authenticated||document.visibilityState==='hidden')return;
  lastActivity=Date.now();forgetSwitch();setConcealed(false);el('session-status').textContent='Bejelentkezve.';emailReader.reveal();
 }catch(error){
  if(turn!==epoch)return;
  // Only an authorization failure locks and clears. A transient network error (common right after
  // iOS resumes the page) keeps the data hidden and retries on the next tap or return.
  if(authError(error))failed(error);else setConcealed(true,'A kapcsolat még nem ellenőrizhető. Érintse meg a képernyőt az újrapróbáláshoz.');
 }
}
// Real operator activity slides the server idle deadline, at most once per interval.
function activity(){
 if(!authenticated||document.visibilityState==='hidden')return;
 if(concealed){void reveal();return;}
 if(Date.now()-lastActivity<ACTIVITY_REFRESH_MS)return;
 lastActivity=Date.now();const turn=epoch;
 session.restore().then(rememberKey).catch(error=>{if(turn===epoch&&authenticated&&authError(error))failed(error);});
}
for(const type of ['pointerdown','keydown'])document.addEventListener(type,activity,{capture:true,passive:true});
let reloadedAfterSwitch=false;
// Only a switch within the 4-hour idle window counts; the server still decides the session.
try{const at=Number(localStorage.getItem(SWITCH_MARK));reloadedAfterSwitch=at>0&&Date.now()-at<4*60*60*1000;}catch{}
forgetSwitch();
addEventListener('pagehide',conceal);
addEventListener('pageshow',event=>{if(event.persisted)void reveal();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')conceal();else void reveal();});
void resume();

// Owner 2026-11-15: "Következő lépés" – one button for the step that comes now (napi-next.mjs). It drives the existing,
// server-checked actions; "Igen" is the confirming tap (a real gesture, so the Google send consent can open).
let nextCase=null,nextTimer=null;
function hideNext(){nextCase=null;if(nextTimer){clearInterval(nextTimer);nextTimer=null;}el('next-step').hidden=true;el('next-yes').hidden=true;el('next-no').hidden=true;el('next-go').hidden=false;el('next-go').disabled=false;el('next-text').textContent='';el('next-result').textContent='';}
function renderNextStep(caseId,record){
 hideNext();
 const ch=record.channel,sendable=ch==='phone'||ch==='chat'?typeof record.values?.email==='string'&&record.values.email.length>0:true;
 const step=nextStepFor(record,{sendable});if(!step)return;
 nextCase={caseId,revision:record.revision,step};el('next-step').hidden=false;
 if(step.kind==='handoff'){el('next-go').hidden=true;el('next-text').textContent=step.info;return;}
 el('next-go').textContent=step.label;if(step.info)el('next-text').textContent=step.info;
}
function nextAsk(text,yes){el('next-text').textContent=text;el('next-go').hidden=true;el('next-yes').textContent=yes;el('next-yes').hidden=false;el('next-no').hidden=false;}
function nextWatch(source,n){ // mirror a result that the existing (hidden in simple view) control shows
 if(nextTimer)clearInterval(nextTimer);let left=100;
 nextTimer=setInterval(()=>{if(nextCase!==n||--left<0){clearInterval(nextTimer);nextTimer=null;return;}const t=el(source).textContent;if(t&&t!==el('next-result').textContent)el('next-result').textContent=t;},300);
}
el('next-go').addEventListener('click',()=>{
 const n=nextCase;if(!n||actionBusy)return;
 if(n.step.kind==='price'){ // the existing price controls (hidden in simple view): calculate, then the operator confirms
  if(!el('price-cabin').value){el('next-result').textContent='A háztípus nincs egyértelműen megadva – a „Teljes nézet”-ben válaszd ki, majd számold ki az árat.';return;}
  el('next-go').disabled=true;el('next-result').textContent='Ár számítása…';el('price-calc').click();
  let left=100;if(nextTimer)clearInterval(nextTimer);
  nextTimer=setInterval(()=>{
   if(nextCase!==n||--left<0){clearInterval(nextTimer);nextTimer=null;if(nextCase===n)el('next-go').disabled=false;return;}
   const t=el('price-result').textContent;if(!t||t==='Ár számítása…')return;
   clearInterval(nextTimer);nextTimer=null;el('next-go').disabled=false;el('next-result').textContent='';
   if(el('price-available').disabled){el('next-result').textContent=t;return;}
   nextAsk(t+'\n\nA törzsvendég-kedvezményt és a Previo-teszt szabad helyét a beillesztéskor a szerver is ellenőrzi; a beillesztett ár ezért eltérhet a fentitől.'+
    '\n\nSzabad erre az időszakra a választott ház (a Previóban ellenőrizted)? Ha igen, beillesztem az árat a válaszba.','Igen, beillesztem');
  },300);
  return;
 }
 if(n.step.kind==='previoLetter'){nextAsk(n.step.ask,'Igen, küldés');return;}
 if(n.step.kind==='reminder'){nextAsk(n.step.ask,'Igen, küldés');return;}
 if(n.step.kind!=='book'){nextAsk(n.step.ask,'Igen');return;}
 el('next-go').disabled=true;el('next-result').textContent='Előnézet készül (Previo-olvasás)…';el('oneclick-preview').click();
 let left=100;if(nextTimer)clearInterval(nextTimer);
 nextTimer=setInterval(()=>{
  if(nextCase!==n||--left<0){clearInterval(nextTimer);nextTimer=null;if(nextCase===n){el('next-go').disabled=false;el('next-result').textContent='Az előnézet nem készült el; próbáld újra.';}return;}
  const summary=el('oneclick-summary').textContent;
  if(!el('oneclick-confirm').disabled){clearInterval(nextTimer);nextTimer=null;el('next-result').textContent='';
   // Owner 2026-11-19: the guest's letter is shown right under the approval button.
   nextAsk(n.step.send?summary+'\n\nJóváhagyás után: a foglalás bekerül a Previo-tesztbe, és a fenti levél kimegy a vendégnek.':summary.split('\n\n— ')[0]+'\n\nA visszaigazoló levél teljes szövege a „Teljes nézet”-ben olvasható.',
    n.step.send?'Igen: Previo + levél küldése':'Igen, foglalás');}
  else if(!el('oneclick-preview').disabled&&/⛔|nem készült/.test(summary)){clearInterval(nextTimer);nextTimer=null;el('next-go').disabled=false;el('next-result').textContent=summary.split('\n\n— ')[0];}
 },300);
});
el('next-no').addEventListener('click',()=>{const n=nextCase;if(!n)return;el('next-text').textContent='';el('next-yes').hidden=true;el('next-no').hidden=true;el('next-go').hidden=false;el('next-go').disabled=false;});
el('next-yes').addEventListener('click',()=>{
 const n=nextCase;if(!n||actionBusy||!authenticated)return;
 el('next-yes').hidden=true;el('next-no').hidden=true;el('next-text').textContent='';
 const kind=n.step.kind;
 if(kind==='reminder'){ // owner 2026-11-23: Google consent first, then the server prepares + approves the reminder, then send
  actionBusy=true;el('next-result').textContent='Google-engedély…';
  let saved=false;
  const fail=code=>{actionBusy=false;if(nextCase!==n)return;
   el('next-result').textContent=(saved?'Az emlékeztető elkészült, de NEM ment el – ':'Nem sikerült – ')+(bookingErrors[code]||sendErrors[code]||'a művelet nem igazolt; nincs automatikus ismétlés.');};
  emailReader.requestSendToken(async token=>{
   if(nextCase!==n||!authenticated)return fail('CHANGED');
   try{
    el('next-result').textContent='Emlékeztető előkészítése…';
    const r=await request({tenantId:TENANT,caseId:n.caseId,expectedRevision:n.revision,action:'test-mailbox-deposit-reminder',reminderConfirmed:true});
    if(r?.caseId!==n.caseId)throw Error('INVALID_DATA');saved=true;
    if(r.approved!==true||r.approval!=='approved_internal')return fail('NOT_APPROVED');
    el('next-result').textContent='Levél küldése…';
    const m=await request({tenantId:TENANT,caseId:n.caseId,action:'test-mailbox-send',expectedRevision:r.revision,...proformaFor(n.caseId)},'POST',{'X-Sarberki-Gmail-Token':token});
    if(m?.caseId!==n.caseId||!['sent','already_sent'].includes(m.status))throw Error('INVALID_DATA');
    actionBusy=false;const turn=epoch;const done='✅ Az emlékeztető elküldve a vendégnek.';
    await openTestMailboxCase(n.caseId,turn,done);if(current(turn))el('next-result').textContent=done;
   }catch(error){if(error?.message==='AUTH_REQUIRED'){actionBusy=false;failed(error);}else fail(error?.message);}
  },fail);
  return;
 }
 if(kind==='previoLetter'){ // Google consent first (needs this click), then finalize + approve, then send
  actionBusy=true;el('next-result').textContent='Google-engedély…';
  let saved=false;
  const fail=code=>{actionBusy=false;if(nextCase!==n)return;
   el('next-result').textContent=(saved?'A visszaigazolás rögzítve, de a levél NEM ment el – ':'Nem sikerült – ')+(bookingErrors[code]||sendErrors[code]||'a művelet nem igazolt; nincs automatikus ismétlés.')+(saved?' Küldd el a „Válasz küldése” gombbal.':'');el('next-go').hidden=false;};
  emailReader.requestSendToken(async token=>{
   if(nextCase!==n||!authenticated)return fail('CHANGED');
   try{
    el('next-result').textContent='Visszaigazolás rögzítése (Previo-adatokkal)…';
    const r=await request(n.step.final?{tenantId:TENANT,caseId:n.caseId,expectedRevision:n.revision,action:'test-mailbox-final-letter',finalLetterConfirmed:true}
     :{tenantId:TENANT,caseId:n.caseId,expectedRevision:n.revision,action:'test-mailbox-previo-confirmed',letterConfirmed:true,...(n.step.sendNow?{sendNow:true}:{})});
    if(r?.caseId!==n.caseId)throw Error('INVALID_DATA');saved=true;
    if(r.approved!==true||r.approval!=='approved_internal')return fail('NOT_APPROVED');
    el('next-result').textContent='Levél küldése…';
    const m=await request({tenantId:TENANT,caseId:n.caseId,action:'test-mailbox-send',expectedRevision:r.revision,...proformaFor(n.caseId)},'POST',{'X-Sarberki-Gmail-Token':token});
    if(m?.caseId!==n.caseId||!['sent','already_sent'].includes(m.status))throw Error('INVALID_DATA');
    actionBusy=false;rows=[];listLoaded=false;updateCounts();el('case-list').replaceChildren();const turn=epoch;
    const done=(n.step.final?'✅ A végleges visszaigazolás elküldve a vendégnek.':n.step.sendNow?'✅ Az előzetes visszaigazolás elküldve a vendégnek.':'✅ A visszaigazoló levél elküldve a vendégnek.')+(r.optionExpiry==='extended'?' A Previo-opció lejárata a foglaló határidejére módosult.':r.optionExpiry==='manual'?' FIGYELEM: a Previóban az opció lejárata nem változott (48 óra) – hosszabbítsd meg a foglaló határidejéig, vagy erősítsd meg.':r.optionExpiry==='unverified'?' FIGYELEM: a Previo-opció lejáratát nem sikerült igazoltan módosítani – nézd meg a Previóban.':'');
    await openTestMailboxCase(n.caseId,turn,done);if(current(turn))el('next-result').textContent=done;
   }catch(error){if(error?.message==='AUTH_REQUIRED'){actionBusy=false;failed(error);}else fail(error?.message);}
  },fail);
  return;
 }
 if(kind==='book'&&n.step.send){ // one approval: Google consent first (needs this click), then Previo, then the letter
  const o=oneClick;if(!o||bookingCase?.caseId!==o.caseId||bookingCase.revision!==o.revision)return;
  actionBusy=true;el('next-result').textContent='Google-engedély…';
  let booked=false;
  const fail=code=>{actionBusy=false;if(nextCase!==n)return;
   el('next-result').textContent=booked?'✅ A foglalás rögzítve a Previo-tesztben, de a levél NEM ment el – '+(sendErrors[code]||'a küldés nem igazolt.')+' Küldd el a „Válasz küldése” gombbal.'
    :'Nem sikerült – '+(bookingErrors[code]||sendErrors[code]||'a művelet nem igazolt; nincs automatikus ismétlés. Nyisd meg újra az ügyet.');el('next-go').hidden=false;};
  emailReader.requestSendToken(async token=>{
   if(nextCase!==n||!authenticated)return fail('CHANGED');
   try{
    el('next-result').textContent='Foglalás a Previóban…';
    const unitPart=o.units.length>1?{unit:o.units[0],units:o.units}:{unit:o.units[0]};
    const r=await request({tenantId:TENANT,caseId:o.caseId,expectedRevision:o.revision,action:'test-mailbox-oneclick',...unitPart,previewHash:o.previewHash,oneClickConfirmed:true});
    if(r?.caseId!==o.caseId)throw Error('INVALID_DATA');
    booked=true;
    if(r.approved!==true||r.approval!=='approved_internal')return fail('NOT_APPROVED');
    el('next-result').textContent='Visszaigazoló levél küldése…';
    const m=await request({tenantId:TENANT,caseId:o.caseId,action:'test-mailbox-send',expectedRevision:r.revision,...proformaFor(o.caseId)},'POST',{'X-Sarberki-Gmail-Token':token});
    if(m?.caseId!==o.caseId||!['sent','already_sent'].includes(m.status))throw Error('INVALID_DATA');
    actionBusy=false;rows=[];listLoaded=false;updateCounts();el('case-list').replaceChildren();const turn=epoch;
    const done='✅ Foglalás rögzítve a Previo-tesztben, a visszaigazoló levél elküldve.';
    await openTestMailboxCase(o.caseId,turn,done);if(current(turn))el('next-result').textContent=done;
   }catch(error){if(error?.message==='AUTH_REQUIRED'){actionBusy=false;failed(error);}else fail(error?.message);}
  },fail);
  return;
 }
 if(kind==='book'){el('oneclick-confirm').checked=true;el('oneclick-confirm').dispatchEvent(new Event('change'));el('next-result').textContent='Foglalás folyamatban…';nextWatch('booking-result',n);el('oneclick-go').click();return;}
 if(kind==='deposit'){if(!el('deposit-date').value)el('deposit-date').value=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Budapest'});el('deposit-confirm').checked=true;el('deposit-confirm').dispatchEvent(new Event('change'));el('next-result').textContent='Mentés…';nextWatch('booking-result',n);el('deposit-mark').click();return;}
 if(kind==='price'){el('price-available').checked=true;el('price-available').dispatchEvent(new Event('change'));el('next-result').textContent='Ár beillesztése…';nextWatch('price-result',n);el('price-insert').click();return;}
 if(kind==='approve'){el('approve-confirm').checked=true;el('next-result').textContent='Jóváhagyás…';void tmMutate('approve');return;}
 if(kind==='send'){el('next-result').textContent='Google-engedély…';nextWatch('send-approved',n);el('send-approved').click();return;}
 if(kind==='approveSend'){
  const base=tmCase;if(!base||base.caseId!==n.caseId||base.revision!==n.revision)return;
  actionBusy=true;el('next-result').textContent='Google-engedély…';
  const fail=code=>{actionBusy=false;if(nextCase===n){el('next-result').textContent='Nem ment el – '+(sendErrors[code]||'a művelet nem igazolt; nincs automatikus ismétlés. Nyisd meg újra az ügyet.');el('next-go').hidden=false;}};
  emailReader.requestSendToken(async token=>{
   if(nextCase!==n||!authenticated)return fail('CHANGED');
   try{
    el('next-result').textContent='Jóváhagyás…';
    const a=await request({tenantId:TENANT,caseId:base.caseId,action:'test-mailbox-decide',decision:'approve',expectedRevision:base.revision,reviewedDraftHash:base.hash});
    if(a?.caseId!==base.caseId||a.approval!=='approved_internal'||a.revision!==base.revision+1)throw Error('INVALID_DATA');
    el('next-result').textContent='Küldés…';
    const r=await request({tenantId:TENANT,caseId:base.caseId,action:'test-mailbox-send',expectedRevision:a.revision,...proformaFor(base.caseId)},'POST',{'X-Sarberki-Gmail-Token':token});
    if(r?.caseId!==base.caseId||!['sent','already_sent'].includes(r.status))throw Error('INVALID_DATA');
    actionBusy=false;const turn=epoch;
    await openTestMailboxCase(base.caseId,turn,r.status==='sent'?'Jóváhagyva és elküldve ✓':'Jóváhagyva; a levél már el volt küldve ✓');
    if(current(turn))el('next-result').textContent=r.status==='sent'?'Jóváhagyva és elküldve ✓':'Jóváhagyva; a levél már el volt küldve ✓';
   }catch(error){if(error?.message==='AUTH_REQUIRED'){actionBusy=false;failed(error);}else fail(error?.message);}
  },fail);
 }
});

// Owner 2026-12-04 („kezdd a százalék gombbal”): the Previo „%” button – preview (read only), then one confirmed write.
let discount=null;
const discountErrors={DISCOUNT_DISABLED:'A kedvezménygomb nincs bekapcsolva (tulajdonosi engedély szükséges).',ALREADY_DISCOUNTED:'A Previo-számlán már van kedvezménysor – másodikat nem viszünk fel.',
 PRICE_ALREADY_DISCOUNTED:'Az ár már tartalmazza a törzsvendég- vagy 7=6-kedvezményt (Previo-megjegyzés) – kettős levonás nem lehet.',NO_ACCOMMODATION_LINE:'A Previo-számlán nincs szállássor.',
 ACCOMMODATION_VAT_UNCLEAR:'A szállássorok ÁFA-ja nem egyértelmű – a Previóban kézzel vidd fel.',DISCOUNT_CHANGED:'A számla az előnézet óta megváltozott – kérj új előnézetet.',
 NO_PREVIO_BOOKING:'Ehhez az ügyhöz nincs a rendszer által rögzített Previo-foglalás.',PREVIO_BOOKING_NOT_ACTIVE:'A foglalás a Previóban nem található vagy le van mondva.',
 PREVIO_WRITE_UNCERTAIN:'A felvitel eredménye nem igazolt – nézd meg a Previóban, és ne nyomd meg újra.',CASE_CONFLICT:'A foglalás közben megváltozott; nyisd meg újra.',FORBIDDEN:'Ehhez jóváhagyói jog kell.'};
function resetDiscount(hide){discount=null;el('discount-wrap').hidden=!!hide;el('discount-summary').textContent='';el('discount-confirm').checked=false;el('discount-confirm').disabled=true;el('discount-go').disabled=true;el('discount-preview').disabled=false;}
const discountText=p=>'Szállás a Previóban: '+huf(p.accommodation)+' Ft\nÚj sor: „'+p.name+'” −'+huf(p.amount)+' Ft (ÁFA '+p.vatRate+' %)\nVégösszeg: '+huf(p.totalBefore)+' Ft → '+huf(p.totalAfter)+' Ft';
el('discount-pct').addEventListener('change',()=>{if(!el('discount-wrap').hidden)resetDiscount(false);});
el('discount-preview').addEventListener('click',async()=>{
 const target=bookingCase;if(!authenticated||!target)return;const turn=epoch,pct=Number(el('discount-pct').value);
 resetDiscount(false);el('discount-preview').disabled=true;el('discount-summary').textContent='Previo-számla olvasása…';
 try{const r=await request({tenantId:TENANT,caseId:target.caseId,pct:String(pct),action:'test-mailbox-discount-preview'},'GET');if(!current(turn))return;
  if(r?.enabled===false){el('discount-summary').textContent=discountErrors.DISCOUNT_DISABLED;return;}
  const p=r?.plan;if(!p?.ok){el('discount-summary').textContent='⛔ '+(discountErrors[p?.reason]||'Most nem vihető fel kedvezmény.');return;}
  discount={caseId:target.caseId,revision:target.revision,pct,amount:p.amount};el('discount-summary').textContent=discountText(p);el('discount-confirm').disabled=false;
 }catch(error){if(!current(turn))return;if(error?.message==='AUTH_REQUIRED')failed(error);else el('discount-summary').textContent='Előnézet nem készült: '+(discountErrors[error?.message]||'próbáld újra.');}
 finally{if(current(turn))el('discount-preview').disabled=false;}
});
el('discount-confirm').addEventListener('change',()=>{el('discount-go').disabled=!(discount&&bookingCase?.caseId===discount.caseId&&el('discount-confirm').checked);});
el('discount-go').addEventListener('click',async()=>{
 const d=discount;if(!d||!el('discount-confirm').checked||bookingCase?.caseId!==d.caseId||actionBusy)return;const turn=epoch;
 actionBusy=true;el('discount-go').disabled=true;el('discount-confirm').disabled=true;el('discount-summary').textContent+='\n\nFelvitel a Previóba…';
 try{const r=await request({tenantId:TENANT,caseId:d.caseId,expectedRevision:d.revision,action:'test-mailbox-discount',pct:d.pct,expectedAmount:d.amount,discountConfirmed:true});if(!current(turn))return;
  discount=null;el('discount-summary').textContent=r?.discount?.status==='added'?'✅ Felvitve a Previo-tesztbe és visszaolvasva:\n'+discountText(r.discount):'A felvitel eredménye nem igazolt – nézd meg a Previóban.';
 }catch(error){if(!current(turn))return;if(error?.message==='AUTH_REQUIRED')failed(error);else el('discount-summary').textContent='⛔ '+(discountErrors[error?.message]||'A felvitel nem sikerült; nézd meg a Previóban, mielőtt újra próbálod.');}
 finally{actionBusy=false;}
});

// Owner 2026-12-04: the díjbekérő is issued in Previo; the system finds it and attaches Previo's own PDF to the next letter.
let proforma=null;
const proformaErrors={PROFORMA_DISABLED:'A díjbekérő-csatolás nincs bekapcsolva.',PROFORMA_NOT_FOUND:'A kiválasztott díjbekérő már nem ehhez a foglaláshoz tartozik a Previóban – keresd újra.',
 PROFORMA_PDF_INVALID:'A Previo nem adott érvényes PDF-et – a levél nem ment el.',PREVIO_UNAVAILABLE:'A Previo most nem olvasható – a levél nem ment el.',
 PREVIO_BOOKING_NOT_ACTIVE:'A foglalás a Previóban nem található vagy le van mondva.',PROFORMA_NOT_DUE:'Díjbekérő csak véglegesített, foglalóra váró foglaláshoz készül.',
 PROFORMA_NO_DEPOSIT:'A foglalásban nincs foglaló-összeg vagy határidő.',NAME_REQUIRED:'Előbb add meg a vendég nevét.'};
Object.assign(sendErrors,proformaErrors);
function resetProforma(hide){proforma=null;el('proforma-wrap').hidden=!!hide;el('proforma-summary').textContent='';el('proforma-attach').checked=false;el('proforma-attach').disabled=true;el('proforma-find').disabled=false;el('proforma-own').disabled=false;
 const a=el('proforma-open');if(String(a.href||'').startsWith('blob:'))URL.revokeObjectURL(a.href);a.href='';a.hidden=true;}
function proformaFor(caseId){return proforma&&proforma.caseId===caseId&&el('proforma-attach').checked?(proforma.own?{ownProforma:true}:{proformaInvId:proforma.invId}):{};}
el('proforma-find').addEventListener('click',async()=>{
 const target=bookingCase;if(!authenticated||!target)return;const turn=epoch;
 resetProforma(false);el('proforma-find').disabled=true;el('proforma-summary').textContent='Previo-dokumentumok olvasása…';
 try{const r=await request({tenantId:TENANT,caseId:target.caseId,action:'test-mailbox-proforma'},'GET');if(!current(turn)||bookingCase?.caseId!==target.caseId)return;
  if(r?.enabled===false){el('proforma-summary').textContent=proformaErrors.PROFORMA_DISABLED;return;}
  const d=Array.isArray(r?.list)?r.list[0]:null;
  if(!d){el('proforma-summary').textContent='Ehhez a foglaláshoz még nincs díjbekérő a Previóban. Állítsd ki a Previóban, majd keresd újra.';return;}
  proforma={caseId:target.caseId,invId:d.invId};el('proforma-attach').disabled=false;
  el('proforma-summary').textContent='Díjbekérő: '+(d.number||'(sorszám nélkül)')+(d.issued?', kelte: '+d.issued.replaceAll('-','. ')+'.':'')+(Number.isSafeInteger(d.total)?', összeg: '+huf(d.total)+(d.currencyId===9||d.currencyId==null?' Ft':''):'')+(r.list.length>1?'\n(A legfrissebb a '+r.list.length+' közül.)':'');
 }catch(error){if(!current(turn))return;if(error?.message==='AUTH_REQUIRED')failed(error);else el('proforma-summary').textContent='Nem sikerült: '+(proformaErrors[error?.message]||'próbáld újra.');}
 finally{if(current(turn))el('proforma-find').disabled=false;}
});
el('proforma-own').addEventListener('click',async()=>{
 const target=bookingCase;if(!authenticated||!target)return;const turn=epoch;
 resetProforma(false);el('proforma-own').disabled=true;el('proforma-summary').textContent='Díjbekérő készítése…';
 try{const r=await request({tenantId:TENANT,caseId:target.caseId,action:'test-mailbox-own-proforma'},'GET');if(!current(turn)||bookingCase?.caseId!==target.caseId)return;
  if(typeof r?.pdf!=='string'||!r.pdf)throw Error('INVALID_DATA');
  const bin=atob(r.pdf),bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  const a=el('proforma-open');a.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));a.hidden=false;
  proforma={caseId:target.caseId,own:true};el('proforma-attach').disabled=false;
  el('proforma-summary').textContent='Díjbekérő: '+r.number+', fizetendő: '+huf(r.total)+' Ft. Nyisd meg és ellenőrizd, majd pipáld be a csatoláshoz.';
 }catch(error){if(!current(turn))return;if(error?.message==='AUTH_REQUIRED')failed(error);else el('proforma-summary').textContent='Nem készült díjbekérő: '+(proformaErrors[error?.message]||'próbáld újra.');}
 finally{if(current(turn))el('proforma-own').disabled=false;}
});
