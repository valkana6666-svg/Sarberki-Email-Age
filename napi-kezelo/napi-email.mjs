// Owner feedback 2026-11-06: the Hungarian draft is shown once; the review shows only what differs.
export function reviewDisplay(text,review){
 const t=String(text??''),r=typeof review==='string'?review:'';
 if(!r.trim())return '';
 if(r.trim()===t.trim())return 'A magyar ellenőrző szöveg megegyezik a választervezettel.';
 if(t&&r.startsWith(t))return r.slice(t.length).trim()||'A magyar ellenőrző szöveg megegyezik a választervezettel.';
 return r;
}
import {readTestGmailInbox,TEST_GMAIL_ACCOUNT,gmailReadableBody,isTestInquiry,isTestPairInquiry,senderAddress,isTestGuestSender} from '../gmail-policy.mjs';
import {automatedMailReason} from '../shared-core/automated-mail-filter.mjs';
import {visibleDailyEmails,dailyEmailHeaders} from './email-visibility.mjs';
import {buildEmailInquiryDraft} from '../shared-core/inquiry-channel-adapters.mjs';
import {closedMailRequestFromGmailRecord} from '../shared-core/synthetic-mail-fixtures.mjs';
import {languageFromText} from '../sarberki-core.mjs';

let googleLoader;
function loadGoogle(){
 if(globalThis.google?.accounts?.oauth2)return Promise.resolve(globalThis.google);
 if(!googleLoader)googleLoader=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
  script.onload=()=>resolve(globalThis.google);script.onerror=()=>{googleLoader=null;reject(Error('GOOGLE_UNAVAILABLE'));};
  document.head.append(script);
 });
 return googleLoader;
}
const missingLabels={dates:'pontos érkezési és távozási dátum',dates_confirmation:'a dátum megerősítése',accommodation:'háztípus',adults:'felnőttek száma',
 children_status:'érkezik-e gyermek',child_ages:'gyermekek életkora',units_requested:'kért egységszám',current_date:'aktuális dátum'};
// Previewable: the closed fictional registry, or a verified test-mailbox message whose subject
// starts with the existing test marker. The marker must lead the subject, so Re:/Fwd: replies with
// quoted threads are excluded. Any other mailbox content needs separate approval.
const MAX_PREVIEW_CHARS=20000;
// Only a marked mail with a real Gmail id can be saved as a case; the server re-reads it from Gmail itself.
function previewText(message,header,body){
 const closed=closedPreviewText(message,header,body);if(closed)return {text:closed,saveable:false};
 const ok=isTestInquiry(message)&&!automatedMailReason(header)&&body.trim()&&body.length<=MAX_PREVIEW_CHARS&&/^[a-f0-9]{12,32}$/.test(message.id||'');
 if(ok&&isTestPairInquiry(header))return {text:body,saveable:true,messageId:message.id};
 // The test guest's reply (not a forward) can be added to its existing case; the server finds the case by thread.
 const reply=Boolean(header['in-reply-to']||header.references)&&!/^\s*(?:fwd?|fw|wg|tr)\s*:/iu.test(String(header.subject??''));
 if(ok&&reply&&isTestGuestSender(senderAddress(header.from)))return {text:body,saveable:true,followup:true,messageId:message.id};
 return null;
}
function closedPreviewText(message,header,body){
 try{
  const from=(/<([^<>\s]+)>\s*$/.exec(header.from||'')?.[1]||'').toLowerCase();
  return closedMailRequestFromGmailRecord({source:{provider:'gmail',from_email:from,message_id:message.id,thread_id:message.threadId,
   received_at:new Date(Number(message.internalDate)).toISOString(),subject:header.subject},original_message:body}).envelope.text;
 }catch{return null;}
}
// Separate mailbox reading from cloud case writes. Reuses the existing readonly
// transport and account policy; no tokens are persisted. The snapshot is encrypted by the daily view.
export function createDailyEmailReader({canRead,restoreSession,loadGoogleImpl=loadGoogle,readInbox=readTestGmailInbox,documentImpl=document,clientId,now=()=>new Date(),onChange=()=>{},onSaveCase=null,onTriage=null}={}){
 const el=id=>documentImpl.getElementById(id);
 // Server triage per read mail (owner request 2026-11-06): new / followup / uncertain / stored.
 let triage=new Map(),labels=[];
 let generation=0,busy=false,googleApi=null,chooseMessage=null,pendingConsent=false,queuedConsent=null,consentTimer=null,previewSource=null,previewTurn=0,previewPending=false,shown=null,selectedIndex=-1,queuedSave=null;
 const active=turn=>turn===generation&&canRead()&&documentImpl.visibilityState!=='hidden';
 // Local, unsaved reply preview from the shared email adapter. No request, storage or case transition.
 function clearPreview(source=null){
  previewTurn++;previewSource=source;
  el('email-draft-text').value='';el('email-draft-text').disabled=true;el('email-draft-review').textContent='';el('email-draft-checks').replaceChildren();
  el('email-draft-request').disabled=!source||source.followup===true||!canRead();
  el('email-save-case').disabled=!source?.saveable||!onSaveCase||!canRead();el('email-save-status').textContent='';
  el('email-save-case').textContent=source?.followup?'Hozzáadás a foglaláshoz':'Mentés új foglalásként';
  const t=source&&triage.get(source.messageId);
  if(t?.kind==='stored'){el('email-save-case').disabled=true;el('email-save-status').textContent='Ez a levél már szerepel a foglalásban ('+t.caseId+').';}
  else if(t?.kind==='followup'){el('email-save-case').textContent='Hozzáadás a foglaláshoz ('+t.caseId+')';el('email-save-status').textContent='Folytatás: ugyanaz a vendég, ugyanabban a levélszálban.';}
  else if(t?.kind==='uncertain')el('email-save-status').textContent=t.reason==='reply_without_booking'?'Bizonytalan: válaszlevél, de nincs hozzá foglalás. Előbb az első levelet mentse új foglalásként.'
   :'Bizonytalan: ugyanez a vendég ugyanerre az időszakra már szerepel ('+(t.caseIds||[]).join(', ')+'). Ha ez új foglalás, mentse; ha ugyanaz, nyissa meg a meglévőt.';
  else if(t?.kind==='new')el('email-save-status').textContent='Új érdeklődés.';
  el('email-draft-status').textContent=source?'AI-válaszjavaslat kérhető. Helyi előnézet lesz: nincs mentve, nem küldhető, nem Previo-foglalás.':
   'Az AI-válaszjavaslat jelenleg csak a lezárt szintetikus tesztlevelekhez és a tesztvendég (sarberkito@gmail.com) leveleihez érhető el, bármilyen tárggyal (válasz/továbbítás nem); más levélhez külön jóváhagyás szükséges.';
 }
 function showPreview(draft){
  const d=draft.decision,items=[...d.missing.map(code=>'Hiányzó adat: '+(missingLabels[code]||code)),...d.contradictions.map(c=>'Ellentmondás: '+c.message),
   'Kapacitás: '+(d.capacity?.verified?'típusszinten igazolt, ajánlat előtt újra ellenőrizendő':'nem igazolt'),'Ár: '+(d.pricing?.verified?'igazolt összetevők':'nem igazolt'),
   'Emberi jóváhagyás szükséges; ez nem mentett foglalás, nem küldés és nem Previo-foglalás.'];
  el('email-draft-checks').replaceChildren(...items.map(text=>{const li=documentImpl.createElement('li');li.textContent=text;return li;}));
  el('email-draft-text').value=draft.text;el('email-draft-text').disabled=false;el('email-draft-review').textContent=reviewDisplay(draft.text,draft.operatorReviewText);
  el('email-draft-status').textContent='Helyi előnézet a közös döntési magból: nincs mentve, nem küldhető, nem Previo-foglalás. A szöveg itt szerkeszthető; csak titkosított, 4 óráig érvényes helyi másolat készül.';
  onChange();
 }
 el('email-draft-text').addEventListener('input',()=>onChange());
 el('email-draft-request').addEventListener('click',async()=>{
  const source=previewSource,turn=generation;
  if(!source||!active(turn))return;
  const request=++previewTurn;previewPending=true;el('email-draft-request').disabled=true;el('email-draft-status').textContent='Munkamenet ellenőrzése…';
  try{
   try{await restoreSession();}
   catch{if(request===previewTurn&&active(turn)){clearPreview(source);el('email-draft-status').textContent='A kezelői munkamenet lejárt vagy nem ellenőrizhető. Jelentkezzen be újra; automatikus újrapróbálás nincs.';}return;}
   if(request!==previewTurn||source!==previewSource||!active(turn))return;
   showPreview(buildEmailInquiryDraft({message:source.text,language:languageFromText(source.text),now:now(),tenantId:'sarberki-test'}));
  }finally{if(request===previewTurn)previewPending=false;}
 });
 function clearPicker(){
  chooseMessage=null;clearPreview();const placeholder=documentImpl.createElement('option');placeholder.value='';placeholder.textContent='Még nincs beolvasott e-mail';el('email-picker').replaceChildren(placeholder);el('email-picker').disabled=true;el('email-picker-wrap').hidden=false;
  el('email-previous').disabled=true;el('email-next').disabled=true;
 }
 el('email-picker').addEventListener('change',()=>chooseMessage?.(Number(el('email-picker').value)));
 el('email-previous').addEventListener('click',()=>chooseMessage?.(Number(el('email-picker').value)-1));
 el('email-next').addEventListener('click',()=>chooseMessage?.(Number(el('email-picker').value)+1));
 function clear(){
  clearPicker();
  generation++;busy=false;pendingConsent=false;queuedConsent=null;queuedSave=null;clearTimeout(consentTimer);consentTimer=null;el('email-list').replaceChildren();el('email-detail').textContent='';
  shown=null;selectedIndex=-1;onChange();
  el('email-status').textContent='A tesztpostafiók olvasásához jelentkezzen be.';el('read-email').disabled=true;
 }
 function setEnabled(enabled){if(enabled&&!googleApi)void loadGoogleImpl().then(api=>{googleApi=api;}).catch(()=>{});el('read-email').disabled=!enabled||busy;if(enabled&&queuedConsent)void processConsent();if(enabled&&!busy)el('email-status').textContent='Beolvasás: '+TEST_GMAIL_ACCOUNT+'. A Google külön olvasási engedélyt kér.';}
 function showMessages(messages,turn){
  const total=messages.length;messages=visibleDailyEmails(messages);
  clearPicker();el('email-detail').textContent='';selectedIndex=-1;
  const fragment=documentImpl.createDocumentFragment(),options=documentImpl.createDocumentFragment(),buttons=[];labels=[];triage=new Map();
  const headers=messages.map(message=>Object.fromEntries((message.payload?.headers||[]).map(h=>[h.name.toLowerCase(),h.value])));
  const open=index=>{
   if(!active(turn)||!Number.isInteger(index)||index<0||index>=messages.length)return;
   const message=messages[index],header=headers[index];
   el('email-picker').value=String(index);
   buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
   el('email-previous').disabled=index===0;el('email-next').disabled=index===messages.length-1;
   let body,readable=null;selectedIndex=index;
   try{
    // A restored message carries its already decoded text (null when it was unreadable).
    if(Object.hasOwn(message,'restoredText')&&message.restoredText===null)throw Error('UNREADABLE');
    readable=Object.hasOwn(message,'restoredText')?message.restoredText:gmailReadableBody(message.payload);body=readable||'A levélnek nincs olvasható szöveges része.';
   }
   catch{readable=null;body='A levél szövege nem jeleníthető meg. Válasszon másik levelet a listából.';}
   clearPreview((readable&&previewText(message,header,readable))||null);
   el('email-detail').textContent='Feladó: '+(header.from||'Nincs megadva')+'\nTárgy: '+(header.subject||'(nincs tárgy)')+'\n\n'+body;
   onChange();
  };
  messages.forEach((message,index)=>{
   const li=documentImpl.createElement('li'),button=documentImpl.createElement('button'),option=documentImpl.createElement('option');button.type='button';
   const header=headers[index],label=(index+1)+'. '+(header.subject||'(nincs tárgy)')+' — '+(header.from||'Ismeretlen feladó');
   labels.push({button,option,label,id:message.id});
   button.textContent=label;button.setAttribute('aria-pressed','false');button.addEventListener('click',()=>open(index));buttons.push(button);
   option.value=String(index);option.textContent=label;options.append(option);li.append(button);fragment.append(li);
  });
  chooseMessage=open;el('email-picker').replaceChildren(options);el('email-picker').disabled=!messages.length;el('email-picker-wrap').hidden=false;
  el('email-list').replaceChildren(fragment);
  el('email-status').textContent=messages.length+' Sárberki-témájú levél; '+(total-messages.length)+' egyéb levél elrejtve. Válasszon levelet a választóból vagy a görgethető listából.'+(onSaveCase?' Csak a jelölt tesztlevél menthető foglalásként (Writer-jogosultsággal); más levélnél a mentés nem érhető el.':' A felhős foglalásként mentés ebben a nézetben nem érhető el.');
  shown=messages;if(messages.length)open(0);
  else el('email-status').textContent='Nincs megjeleníthető, Sárberki-témájú levél. '+total+' egyéb levél elrejtve; a Gmailben megmaradnak.';
  return messages;
 }
 // Group labels from the server triage; the current selection is refreshed so its button follows the group.
 const TRIAGE_LABEL={new:'[Új] ',followup:'[Folytatás] ',uncertain:'[Bizonytalan] ',stored:'[Már beolvasva] '};
 function applyTriage(results){
  triage=new Map((Array.isArray(results)?results:[]).filter(r=>r&&typeof r.messageId==='string'&&TRIAGE_LABEL[r.kind]!==undefined).map(r=>[r.messageId,r]));
  for(const l of labels){const t=triage.get(l.id);const text=(t?TRIAGE_LABEL[t.kind]:'')+l.label;l.button.textContent=text;l.option.textContent=text;}
  if(selectedIndex>=0&&chooseMessage)chooseMessage(selectedIndex);
 }
 function finish(){busy=false;pendingConsent=false;queuedConsent=null;clearTimeout(consentTimer);consentTimer=null;el('read-email').disabled=!canRead();}
 function fail(error){
  const code=error?.type||error?.error||error?.message;
  const messages={popup_failed_to_open:'A Google-belépési ablak nem nyílt meg. Nyissa meg ezt az oldalt Safariban, majd próbálja újra.',popup_closed:'A Google-belépési ablak bezárult. Nyomja meg újra az E-mailek beolvasása gombot.',access_denied:'A Google-olvasási engedélyt nem adta meg. A levelek nem kerültek beolvasásra.',AUTH_REQUIRED:'A kezelői bejelentkezés lejárt. Jelentkezzen be újra.',GOOGLE_UNAVAILABLE:'A Google belépési szolgáltatása nem érhető el. Nyissa meg az oldalt Safariban, majd próbálja újra.',CONSENT_TIMEOUT:'A Google-engedélyezés nem fejeződött be. Indítsa újra az E-mailek beolvasása gombbal.'};
  // Only fixed, application-owned messages and allowlisted OAuth codes are displayed.
  // Provider descriptions, tokens and arbitrary exception text must never reach the UI.
  Object.assign(messages,{
   invalid_client:'A Google az alkalmazás OAuth-azonosítóját elutasította (invalid_client). A fejlesztőnek kell ellenőriznie a beállítást.',
   unauthorized_client:'A Google nem engedélyezi ezt az OAuth-alkalmazást (unauthorized_client). A fejlesztőnek kell ellenőriznie a beállítást.',
   invalid_scope:'A Google a kért olvasási jogosultságot elutasította (invalid_scope). A fejlesztőnek kell ellenőriznie a beállítást.',
   interaction_required:'A Google további bejelentkezést vagy fiókválasztást kér (interaction_required).',
   login_required:'A Google-fiókba újra be kell jelentkezni (login_required).',
   consent_required:'A Google az olvasási engedély újbóli jóváhagyását kéri (consent_required).'
  });
  const knownReadMessages=[
   `Csak a ${TEST_GMAIL_ACCOUNT} tesztfiók olvasható. Válaszd ezt a Google-fiókot.`,
   'A Gmail-olvasás időkorlátja lejárt; indítsa újra kézzel. Automatikus újrapróbálkozás nem történt.',
   'A Gmail-olvasás hálózati vagy válaszfeldolgozási hibával leállt; indítsa újra kézzel.',
   'Nem található a tesztfeltételnek megfelelő beérkezett levél.',
   '2026.09.25. után nem található beérkezett Gmail-üzenet a tesztfiók inboxában.'
  ];
  const httpStatus=typeof code==='string'?/^(?:A Gmail tesztfiók nem ellenőrizhető|A kijelölt szintetikus Gmail-levél nem olvasható|Gmail-keresési hiba|Gmail-olvasási hiba) \(([1-5]\d{2})\)\.(?: Ellenőrizze a fiókot és a jogosultságot\.)?$/.exec(code)?.[1]:null;
  const httpMessages={401:'A Gmail az olvasási engedélyt nem fogadta el (HTTP 401). Új Google-engedélyezés szükséges.',403:'A Gmail megtagadta az olvasást (HTTP 403). A jogosultság vagy az alkalmazás beállítása ellenőrizendő.',429:'A Gmail átmenetileg korlátozta az olvasást (HTTP 429). Várjon néhány percet, majd próbálja újra.'};
  el('email-status').textContent=(Object.hasOwn(messages,code)?messages[code]:null)||
   (knownReadMessages.includes(code)?code:null)||
   (httpStatus?(httpMessages[httpStatus]||`A Gmail-olvasás sikertelen (HTTP ${httpStatus}).`):null)||
   (code==='A Gmail átmenetileg korlátozta az olvasást (429). Várjon néhány percet, majd indítsa újra kézzel. Automatikus újrapróbálkozás és felhős mentés nem történt.'?httpMessages[429]:null)||
   'Az e-mail-beolvasás nem sikerült. A pontos ok nem azonosítható; fejlesztői ellenőrzés szükséges.';
  finish();
 }
 async function processConsent(){
  const consent=queuedConsent;if(!consent||!active(consent.turn))return;
  queuedConsent=null;pendingConsent=false;clearTimeout(consentTimer);consentTimer=null;
  const {turn,result}=consent;
  try{
   if(!result.access_token)throw result;
   await restoreSession();if(!active(turn))return;
   el('email-status').textContent='E-mailek beolvasása…';
   const messages=await readInbox(result.access_token,{search:globalThis.location?.search||''});
   const visible=active(turn)?showMessages(messages,turn):[];
   const ids=visible.map(m=>m?.id).filter(id=>/^[a-f0-9]{12,32}$/.test(id||'')).slice(0,15);
   if(onTriage&&ids.length&&active(turn)){
    try{const results=await onTriage({token:result.access_token,messageIds:ids});if(active(turn))applyTriage(results);}
    catch{if(active(turn))el('email-status').textContent+=' A levelek csoportosítása most nem sikerült; a mentés így is működik.';}
   }
  }catch(error){if(active(turn))fail(error);}finally{if(active(turn))finish();}
 }
 // Opening the Google popup may hide the main page on iPhone. Drop displayed
 // data, but retain only the pending consent attempt until fresh operator auth
 // on return. Explicit logout/pagehide always invalidates it through clear().
 function suspend(){
  if(!pendingConsent){clear();return;}
  clearPicker();el('email-list').replaceChildren();el('email-detail').textContent='';el('read-email').disabled=true;
  el('email-status').textContent='Google-engedélyezés folyamatban. Visszatéréskor ellenőrizzük a belépést, majd betöltjük a leveleket.';
 }
 el('read-email').addEventListener('click',()=>{
  if(!canRead()||busy||documentImpl.visibilityState==='hidden')return;
  clearPicker();const turn=++generation;busy=true;el('read-email').disabled=true;
  el('email-list').replaceChildren();el('email-detail').textContent='';
  const failure=error=>{if(turn===generation)fail(error);};
  try{
   el('email-status').textContent='Google-olvasási engedély előkészítése…';
   const google=googleApi;
   if(!google){
    void loadGoogleImpl().then(api=>{googleApi=api;if(active(turn))el('email-status').textContent='A Google-belépés betöltődött. Nyomja meg az E-mailek beolvasása gombot.';}).catch(failure);
    el('email-status').textContent='A Google-belépés betöltése folyamatban van. Ezután nyomja meg újra az E-mailek beolvasása gombot.';finish();return;
   }
   if(!clientId||!google?.accounts?.oauth2)throw Error('GOOGLE_UNAVAILABLE');
   const client=google.accounts.oauth2.initTokenClient({client_id:clientId,scope:'https://www.googleapis.com/auth/gmail.readonly',hint:TEST_GMAIL_ACCOUNT,include_granted_scopes:false,
    callback:result=>{
     if(turn!==generation)return;
     queuedConsent={turn,result};return processConsent();
    },error_callback:failure});
   pendingConsent=true;el('email-status').textContent='A Google-ablakban válassza a sarberkiprojecttest@gmail.com fiókot, és engedélyezze a levelek olvasását.';
   consentTimer=setTimeout(()=>failure(Error('CONSENT_TIMEOUT')),120000);
   client.requestAccessToken({prompt:''});
  }catch(error){failure(error);}
 });
 // Save the selected marked test mail as a pending cloud case. A fresh token is requested on this click
 // (user gesture) and handed to the server once; the server reads the mail itself and enforces every gate.
 const saveErrors={NOT_MARKED_TEST_MESSAGE:'A levél tárgya nem jelölt tesztlevél.',NOT_TEST_PAIR_INQUIRY:'Csak a tesztvendég (sarberkito@gmail.com) új levele menthető.',AUTOMATED_MESSAGE:'Automatikus levél (pl. Previo, hírlevél) nem menthető.',REPLY_NOT_ALLOWED:'Válasz vagy továbbítás nem menthető.',
  FORBIDDEN:'Ehhez a mentéshez nincs jogosultság, vagy a funkció nincs bekapcsolva.',GMAIL_AUTH_REQUIRED:'A Google-olvasási engedély szükséges.',
  STORAGE_FAILURE:'A mentés nem sikerült, vagy ez a levél már foglalásként szerepel.',FOLLOWUP_CASE_NOT_FOUND:'Ehhez a válaszhoz nem található foglalás (előbb az első levelet kell foglalásként menteni).',ALREADY_IN_CASE:'Ez a levél már szerepel a foglalásban.',NOT_A_FOLLOWUP:'Ez nem válaszlevél.',GMAIL_RATE_LIMITED:'A Gmail átmenetileg korlátozta az olvasást.'};
 el('email-save-case').addEventListener('click',()=>{
  const source=previewSource,turn=generation;
  if(!source?.saveable||!onSaveCase||!active(turn)||!clientId||!googleApi?.accounts?.oauth2)return;
  const done=message=>{if(source===previewSource){el('email-save-case').disabled=!canRead();el('email-save-status').textContent=message;}};
  el('email-save-case').disabled=true;el('email-save-status').textContent='Google-olvasási engedély ellenőrzése…';
  try{
   googleApi.accounts.oauth2.initTokenClient({client_id:clientId,scope:'https://www.googleapis.com/auth/gmail.readonly',hint:TEST_GMAIL_ACCOUNT,include_granted_scopes:false,
    callback:result=>{
     // On iPhone the Google tab hides this page; the token often arrives while hidden. Keep it in memory
     // only, and use it after the daily view has re-verified the operator session (reveal). Same rule as reading.
     const run=async()=>{
      if(!result?.access_token)return done('A Google-engedély nem érkezett meg; a levél nem lett mentve.'+(typeof result?.error==='string'&&/^[a-z_]{1,40}$/.test(result.error)?' ('+result.error+')':''));
      if(source!==previewSource||!active(turn))return done('A kiválasztott levél vagy a belépés közben megváltozott; a levél nem lett mentve. Nyomja meg újra.');
      el('email-save-status').textContent='Foglalás mentése a szerveren…';
      try{const saved=await onSaveCase({messageId:source.messageId,token:result.access_token,...(source.followup?{followup:true}:{})});
       if(source===previewSource)el('email-save-status').textContent=(source.followup?'Hozzáadva a foglaláshoz (':'Új foglalásként mentve (')+saved.caseId+'). Új tervezet, jóváhagyásra vár; nincs küldés vagy Previo-foglalás.';}
      catch(error){done(saveErrors[error?.message]||'A mentés nem igazolt. Próbálja újra; nincs automatikus ismétlés.');}
     };
     if(turn===generation&&documentImpl.visibilityState==='hidden'){queuedSave=run;return;}
     return run();
    },error_callback:()=>done('A Google-engedély nem sikerült; a levél nem lett mentve.')}).requestAccessToken({prompt:''});
  }catch{done('A Google-belépés nem érhető el.');}
 });
 // Send the approved reply (owner permission 2026-11-03, test pair only): a fresh token with send + read
 // scope is requested on the click (user gesture) and handed to the server once. If the Google script is
 // not loaded yet, it is loaded and the operator presses again (a popup needs the original gesture).
 function requestSendToken(onToken,onError){
  if(!clientId)return onError('UNAVAILABLE');
  if(!googleApi?.accounts?.oauth2){try{void Promise.resolve(loadGoogleImpl()).then(api=>{googleApi=api;}).catch(()=>{});}catch{}return onError('LOADING');}
  const turn=generation;
  try{
   googleApi.accounts.oauth2.initTokenClient({client_id:clientId,scope:'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly',hint:TEST_GMAIL_ACCOUNT,include_granted_scopes:false,
    callback:result=>{
     const run=async()=>{if(turn!==generation)return onError('CHANGED');if(!result?.access_token)return onError('CONSENT');await onToken(result.access_token);};
     if(documentImpl.visibilityState==='hidden'){queuedSave=run;return;}
     return run();
    },error_callback:()=>onError('CONSENT')}).requestAccessToken({prompt:''});
  }catch{onError('UNAVAILABLE');}
 }
 // App switch: keep the read list, selection and local preview in memory (never stored).
 // A pending Google consent or read keeps the existing suspend path; a pending preview is dropped.
 function conceal(){
  if(pendingConsent||busy){suspend();return;}
  if(previewPending){previewPending=false;clearPreview(previewSource);}
 }
 function reveal(){el('read-email').disabled=!canRead()||busy;if(queuedConsent)void processConsent();if(queuedSave){const run=queuedSave;queuedSave=null;void run();}}
 // Snapshot for the daily view's encrypted, session-bound local copy: decoded text only, never tokens.
 function snapshot(){
  if(!shown?.length)return null;
  const messages=shown.map(message=>{
   const h=Object.fromEntries((message.payload?.headers||[]).map(x=>[x.name.toLowerCase(),x.value]));
   let text=null;try{text=Object.hasOwn(message,'restoredText')?message.restoredText:gmailReadableBody(message.payload);}catch{}
   return {id:message.id,threadId:message.threadId,labelIds:message.labelIds,internalDate:message.internalDate,subject:h.subject??null,from:h.from??null,headers:Object.fromEntries(Object.entries(dailyEmailHeaders(message)).filter(([key])=>['auto-submitted','precedence','list-id','list-unsubscribe','x-autoreply','x-autorespond','x-auto-response-suppress','sender','reply-to','return-path'].includes(key))),text};
  });
  const previewShown=previewSource&&!el('email-draft-text').disabled;
  return {messages,selected:selectedIndex,preview:previewShown?{text:el('email-draft-text').value,review:el('email-draft-review').textContent,
   checks:Array.from(el('email-draft-checks').children,child=>child.textContent)}:null};
 }
 const str=(v,max)=>typeof v==='string'&&v.length<=max;
 function restoreSnapshot(snap){
  if(!canRead()||busy||!snap||!Array.isArray(snap.messages)||!snap.messages.length||snap.messages.length>1000)return false;
  const valid=snap.messages.every(m=>str(m.id,128)&&(m.threadId==null||str(m.threadId,128))&&Array.isArray(m.labelIds)&&m.labelIds.every(x=>str(x,64))&&str(m.internalDate,20)&&
   (m.subject==null||str(m.subject,2000))&&(m.from==null||str(m.from,2000))&&(m.text===null||str(m.text,200000)));
  if(!valid||!Number.isInteger(snap.selected))return false;
  if(snap.messages.some(m=>m.headers!==undefined&&(!m.headers||typeof m.headers!=='object'||Array.isArray(m.headers)||Object.keys(m.headers).length>100||Object.entries(m.headers).some(([k,v])=>!str(k,100)||!str(v,20000)))))return false;
  const messages=snap.messages.map(m=>({id:m.id,threadId:m.threadId,labelIds:m.labelIds,internalDate:m.internalDate,restoredText:m.text,
   payload:{headers:[...Object.entries(m.headers||{}).map(([name,value])=>({name,value})),...(m.subject==null?[]:[{name:'Subject',value:m.subject}]),...(m.from==null?[]:[{name:'From',value:m.from}])]}}));
  clearPicker();const turn=++generation;const visible=showMessages(messages,turn);
  const index=visible.indexOf(messages[snap.selected]);
  if(index>=0)chooseMessage?.(index);
  const p=index>=0?snap.preview:null;
  // The preview is restored only where the current gate still allows a preview for this message.
  if(p&&previewSource&&str(p.text,20000)&&str(p.review,40000)&&Array.isArray(p.checks)&&p.checks.length<=40&&p.checks.every(x=>str(x,1000))){
   el('email-draft-checks').replaceChildren(...p.checks.map(text=>{const li=documentImpl.createElement('li');li.textContent=text;return li;}));
   el('email-draft-text').value=p.text;el('email-draft-text').disabled=false;el('email-draft-review').textContent=p.review;
   el('email-draft-status').textContent='Helyi előnézet visszaállítva (titkosított, 4 óráig érvényes helyi másolat): nincs mentve foglalásként, nem küldhető, nem Previo-foglalás.';
  }
  el('email-status').textContent=visible.length+' Sárberki-témájú levél visszaállítva a titkosított, 4 óráig érvényes helyi másolatból. Új levelekhez olvassa be újra a postafiókot.';
  onChange();return true;
 }
 return {clear,setEnabled,suspend,conceal,reveal,snapshot,restoreSnapshot,requestSendToken};
}
