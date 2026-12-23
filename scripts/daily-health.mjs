// Owner 2026-12-13 („Igen, csináld meg a napi ellenőrzést”; a friend's phone assistant stopped when its model was
// retired): every morning, read-only, fictional questions only – does each AI piece still answer?
//  1. chat-assist (CHAT_ASSIST_MODEL, the free-text answers)       – a real answer comes back
//  2. chat-intent (CHAT_INTENT_MODEL, what the guest wants)         – labels come back (not the rules-only fallback)
//  3. ElevenLabs TEST agent: its model setting, and a one-turn simulated call through our reply tool
// Owner 2026-12-13 („az összeset, amit most beszéltünk”) – the project supervisor, extended:
//  4. chat offer end to end (fictional stay → free cabin + price from the Previo TEST 73521, read only)
//  5. the daily view, the chatbot page and the guest widget answer
//  6. the TEST site runs the last released commit
//  7. no failed automatic GitHub run in the last 24 hours
//  8. phone call review: the TEST agent's calls of the last 24 hours – numbers only, never what was said (this log
//     is public): tool errors, slow answers (>4 s), empty answers, hand-overs to the team, calls ending early
// Owner 2026-12-13 („Az összeset csináld meg.”) – ten more:
//  9. prices: every price the TEST site quotes equals the 2027 price list in the repository (+ one fixed owner example)
// 10. four languages: a check-in question in HU/DE/EN/SI is answered in the same language
// 11. a known-booked stay (Deluxe 2027-06-10..13, TEST bookings) is not offered as free
// 12. daily view (approver TEST account, read only): the list loads; newest e-mail case; overdue, unmarked deposits
// 13. expired system options in the Previo TEST 73521 that were not cancelled (read only)
// 14. guest data: tracked files and the latest #9 messages (masked hits only)
// 15. keys and quotas: ElevenLabs characters used / limit; which keys were proven today by the checks above
// 16. the public website: is the chat window snippet installed yet (not before go-live – that is fine)
// A „FIGYELEM” line is a business heads-up (not a fault): it does not fail the run.
// Nothing is written, booked, sent or stored. Prints HEALTH PASS / HEALTH FAIL <part>; exit 1 on any failure.
import {execSync} from 'node:child_process';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {requestFacts} from '../sarberki-chatbot-project/chat-request-client.mjs';
import {readFileSync} from 'node:fs';
import {languageFromText} from '../sarberki-core.mjs';
import {fetchPublicPriceReference} from '../price-source/public-price-fallback.mjs';
import {statusSearchXml} from '../shared-core/server-previo-status.mjs';
import {expiredOwnOptions} from '../shared-core/server-previo-option-expiry.mjs';
import {findGuestData,trackedTextFiles} from './guest-data-scan.mjs';
import {liveDbActivity} from './live-db-activity.mjs';
const SITE='https://leafy-chimera-2403e5.netlify.app',AGENT='agent_4101m8aea94kfw6srp83xe9mn2d6',XI='https://api.elevenlabs.io';
const H={'content-type':'application/json',origin:SITE,'sec-fetch-site':'same-origin'};
const results=[],seen=[]; // seen: offers of this run, for the price check
const check=async(name,fn)=>{const t0=Date.now();try{const v=await fn();const warn=v&&typeof v==='object'&&v.warn;results.push({name,ok:true,warn:!!warn,ms:Date.now()-t0,note:warn?v.warn:v});}
 catch(e){results.push({name,ok:false,ms:Date.now()-t0,note:String(e?.message||e).slice(0,500)});}};
const post=(path,body,ms=20000)=>fetch(SITE+'/.netlify/functions/'+path,{method:'POST',headers:H,body:JSON.stringify(body),signal:AbortSignal.timeout(ms)});

await check('chat-assist (válaszmodell)',async()=>{
 const r=await post('chat-assist',{message:'Van játszótér a gyerekeknek?',language:'hu'});const b=await r.json().catch(()=>({}));
 if(r.status!==200||typeof b.answer!=='string'||b.answer.trim().length<5)throw Error(`HTTP ${r.status}, nincs válasz`);return 'válaszolt';});
await check('chat-intent (szándékfelismerő)',async()=>{
 const r=await post('chat-intent',{messages:['Mennyibe kerül a Deluxe faház?']});const b=await r.json().catch(()=>({}));
 if(r.status!==200||!b.labels)throw Error(`HTTP ${r.status}, labels=${JSON.stringify(b.labels??null)}`);return 'címkézett';});
const key=process.env.XI_KEY;
await check('ElevenLabs ügynök (modell)',async()=>{
 if(!key)throw Error('nincs ElevenLabs-kulcs');const XH={'xi-api-key':key,'content-type':'application/json',accept:'application/json'};
 const a=await fetch(XI+'/v1/convai/agents/'+AGENT,{headers:XH,signal:AbortSignal.timeout(20000)});if(!a.ok)throw Error('ügynök HTTP '+a.status);
 const llm=(await a.json())?.conversation_config?.agent?.prompt?.llm??'?';
 // The simulated-call endpoint was removed (ElevenLabs, 2026-10-31); the platform's model list tells whether our model
 // is still offered (a retired model is what stopped a friend's assistant, owner 2026-12-13).
 const l=await fetch(XI+'/v1/convai/llm/list',{headers:XH,signal:AbortSignal.timeout(20000)});const lb=await l.json().catch(()=>({}));
 if(!l.ok)throw Error(`modell ${llm}, modelllista HTTP ${l.status}`);
 const list=Array.isArray(lb)?lb:Array.isArray(lb.llms)?lb.llms:[];
 const mine=list.find(m=>(m.llm??m.id??m.name)===llm);
 if(!mine)throw Error(`a beállított modell (${llm}) már nem szerepel az ElevenLabs modelllistáján`);
 // {deprecation_info:{is_deprecated,is_in_fallback_period,provider_deprecation_date,replacement_model}} (seen 2026-12-13).
 const d=mine.deprecation_info||{};
 if(d.is_deprecated)throw Error(`a beállított modellt (${llm}) kivezetik${d.provider_deprecation_date?' – megszűnik: '+String(d.provider_deprecation_date).slice(0,10):''}${d.is_in_fallback_period?' (már részben a helyettesítő fut)':''}${d.replacement_model?'; javasolt utód: '+d.replacement_model:''}`);
 return 'modell '+llm+', elérhető';});

await check('chat-ajánlat végig (Previo TEST, csak olvasás)',async()=>{
 const d=new Date(Date.now()+75*864e5),a=d.toISOString().slice(0,10),b=new Date(d.getTime()+3*864e5).toISOString().slice(0,10);
 const s=createChatInquirySession();s.reply(`Deluxe faházat szeretnénk ${a.replace(/-/g,'.')}.-tól ${b.replace(/-/g,'.')}.-ig, 2 felnőtt.`);
 const facts=requestFacts(s.snapshot());if(!facts)throw Error('a chat nem értette meg a próbakérést');
 const r=await post('chat-offer',{facts,language:'hu'},30000);const o=(await r.json().catch(()=>({})))?.offer;
 if(r.status!==200||!o)throw Error(`HTTP ${r.status}, nincs ajánlat (Previo-olvasás vagy ár hiányzik)`);
 seen.push({facts,offer:o});return 'ajánlat megjött';});
await check('oldalak (napi kezelő, chat, vendégablak)',async()=>{
 const bad=[];for(const p of ['/napi-kezelo/','/sarberki-chatbot-project/','/sarberki-chatbot-project/widget.html']){
  const r=await fetch(SITE+p,{signal:AbortSignal.timeout(15000)}).catch(()=>null);if(!r||r.status!==200)bad.push(`${p} ${r?.status??'nem elérhető'}`);}
 if(bad.length)throw Error(bad.join(', '));return 'mind elérhető';});
await check('tesztoldal verziója',async()=>{
 const want=execSync("git log --format=%H --grep='\\[netlify-test-release\\]' -n 1",{encoding:'utf8'}).trim();
 const got=(await (await fetch(SITE+'/build-info.mjs',{signal:AbortSignal.timeout(15000)})).text()).match(/[0-9a-f]{40}/)?.[0];
 if(!want)return 'nincs kiadási jelölés a letöltött előzményben';
 if(got!==want)throw Error(`a tesztoldal ${String(got).slice(0,7)}, az utolsó kiadás ${want.slice(0,7)}`);return want.slice(0,7);});
await check('automatikus futások (24 óra)',async()=>{
 const tok=process.env.GITHUB_TOKEN,repo=process.env.GITHUB_REPOSITORY;if(!tok||!repo)return 'nem ellenőrizhető itt';
 const since=new Date(Date.now()-864e5).toISOString();
 const r=await fetch(`https://api.github.com/repos/${repo}/actions/runs?per_page=100&created=>${since}`,{headers:{authorization:'Bearer '+tok,accept:'application/vnd.github+json'}});
 const runs=(await r.json())?.workflow_runs||[];const bad=runs.filter(x=>['failure','timed_out','startup_failure'].includes(x.conclusion)&&!/daily AI health/i.test(x.name));
 if(bad.length)throw Error(`${bad.length} hibás: `+[...new Set(bad.map(x=>x.name))].join('; '));return `${runs.length} futás, hiba nincs`;});
await check('telefonhívások átnézése (24 óra)',async()=>{
 if(!key)throw Error('nincs ElevenLabs-kulcs');const XH={'xi-api-key':key,accept:'application/json'};
 const list=await (await fetch(XI+'/v1/convai/conversations?agent_id='+AGENT+'&page_size=40',{headers:XH})).json();
 const since=Date.now()/1000-86400,convs=(list?.conversations||[]).filter(c=>(c.start_time_unix_secs||0)>=since);
 if(!convs.length)return 'nem volt hívás';
 const P=x=>{try{return JSON.parse(x||'{}');}catch{return {};}};
 let errs=0,slow=0,empty=0,handover=0,short=0,turns=0,maxSec=0,stale=0;
 for(const c of convs){const d=await (await fetch(XI+'/v1/convai/conversations/'+c.conversation_id,{headers:XH})).json();
  const tr=d?.transcript||[];if((c.call_duration_secs||0)<20&&tr.filter(t=>t.role==='user').length>0)short++;
  // The agent's own caller list behind the real conversation (the 12-13 fault; our server now reads the platform
  // history, so this is a warning sign about the agent's model, not a wrong answer).
  let users=0;for(const t of tr){if(t.role==='user'&&String(t.message||'').trim())users++;
   for(const x of t.tool_calls||[])if(x.tool_name==='sarberki_reply'){const m=P(x.params_as_json).caller_messages;if(Array.isArray(m)&&m.length<users)stale++;}}
  for(const t of tr)for(const x of t.tool_results||[]){if(x.tool_name!=='sarberki_reply')continue;turns++;
   const sec=Number(x.tool_latency_secs)||0;maxSec=Math.max(maxSec,sec);if(sec>4)slow++;if(x.is_error===true)errs++;
   const rep=String(P(x.result_value).reply??'');if(!rep.trim())empty++;
   if(/kollég|munkatárs|Kolleg|colleague|team will|sodelav/i.test(rep))handover++;}}
 const note=`${convs.length} hívás, ${turns} válasz; hiba ${errs}, lassú (>4 mp) ${slow}, üres ${empty}, átadás a kollégáknak ${handover}, hamar véget ért ${short}, hiányos mondatlista az ügynöktől ${stale}; leglassabb ${maxSec.toFixed(1)} mp`;
 if(errs||empty||slow>Math.max(1,turns*0.2))throw Error(note);return note;});

const offer=async facts=>{const r=await post('chat-offer',{facts,language:'hu'},30000);const o=(await r.json().catch(()=>({})))?.offer;
 if(r.status!==200||!o)throw Error(`ajánlat HTTP ${r.status}, nincs válasz`);seen.push({facts,offer:o});return o;};
const BOOKED={arrival:'2027-06-10',departure:'2027-06-13',cabin:'deluxe',adults:2,children:0,childAges:[]};
await check('ismert foglalt időpont (Deluxe 2027.06.10–13.)',async()=>{
 const o=await offer(BOOKED);
 if(o.status==='AVAILABLE')throw Error('szabadnak mutatja, pedig a Previo TEST-ben foglalt (ha a próbafoglalásokat törölték, ez téves riasztás)');
 return o.status==='UNAVAILABLE'?'helyesen foglaltnak mutatja':'válasz: '+o.status;});
await check('árak = 2027-es árlista',async()=>{
 const ex=fetchPublicPriceReference({arrival:'2027-06-10',departure:'2027-06-13',cabin:'deluxe',adults:2,children:[]});
 if(ex.total!==192300)throw Error(`a tulajdonosi példa (Deluxe 06.10–13., 2 fő) ${ex.total} Ft, várt 192 300 Ft – az árlista megváltozott`);
 try{await offer({arrival:'2027-06-07',departure:'2027-06-10',cabin:'vip',adults:4,children:0,childAges:[]});}catch{}
 let n=0;const bad=[];
 for(const {facts,offer:o} of seen){const ages=facts.childAges||[];
  const cmp=(cabin,total)=>{const q=fetchPublicPriceReference({arrival:facts.arrival,departure:facts.departure,cabin,adults:facts.adults,children:ages});n++;
   if(q.total!==total)bad.push(`${cabin} ${facts.arrival}: oldal ${total}, árlista ${q.total}`);};
  if(o.status==='AVAILABLE'&&Number.isSafeInteger(o.total)&&!o.returningDiscountPct)cmp(o.cabin,o.total);
  for(const a of o.alternatives||[])if(Number.isSafeInteger(a.total))cmp(a.cabin,a.total);}
 if(bad.length)throw Error(bad.join('; '));if(!n)return {warn:'nem volt összevethető ár (minden foglalt)'};return `${n} ár egyezik, a tulajdonosi példa is`;});
await check('négy nyelv (HU/DE/EN/SI)',async()=>{
 const Q={hu:'Hány órától lehet bejelentkezni, és meddig kell kijelentkezni?',de:'Ab wann ist der Check-in und bis wann muss man auschecken?',
  en:'What time is check-in and what time is check-out?',si:'Ob kateri uri je prijava in do kdaj je treba oditi?'};
 const bad=[];for(const [lang,q] of Object.entries(Q)){const r=await post('chat-assist',{message:q,language:lang});const a=String((await r.json().catch(()=>({})))?.answer??'');
  const got=languageFromText(a),want=lang==='si'?'si':lang;
  if(r.status!==200||!a.trim())bad.push(lang+': nincs válasz');else if(got!=='unknown'&&got!==want||lang!=='hu'&&/[őű]/.test(a))bad.push(`${lang}: más nyelven válaszolt (${got})`);}
 if(bad.length)throw Error(bad.join('; '));return 'mind a négy a kérdés nyelvén';});
await check('napi kezelő adatai (csak olvasás)',async()=>{
 const email=process.env.SARBERKI_TEST_APPROVER_EMAIL,password=process.env.SARBERKI_TEST_APPROVER_PASSWORD;if(!email||!password)return {warn:'nincs belépési adat ehhez a futáshoz'};
 let cookie='';const OH={...H,'x-sarberki-operator':'1'};
 const call=async(path,init={})=>{const r=await fetch(SITE+path,{...init,headers:{...OH,...(cookie?{cookie}:{}),...(init.headers||{})},redirect:'manual',signal:AbortSignal.timeout(20000)});
  const c=(r.headers.getSetCookie?.()||[]).map(x=>x.split(';')[0]).find(x=>x.startsWith('__Host-sarberki-operator='));if(c)cookie=c;
  return {status:r.status,body:await r.json().catch(()=>null)};};
 const S='/.netlify/functions/operator-session';
 const login=await call(S,{method:'POST',body:JSON.stringify({action:'login',email,password})});if(login.status!==200)throw Error('belépés HTTP '+login.status);
 try{
  const st=await call(S);const csrf=st.body?.csrfToken;if(st.status!==200||!csrf)throw Error('munkamenet HTTP '+st.status);
  const l=await call('/.netlify/functions/booking-cases?'+new URLSearchParams({tenantId:'sarberki-test',action:'daily-list'}),{headers:{'x-csrf-token':csrf}});
  const rows=l.body?.result;if(l.status!==200||!Array.isArray(rows))throw Error('lista HTTP '+l.status);
  const tm=rows.filter(x=>x.kind==='test-mailbox'),mails=tm.filter(x=>x.summary?.channel==='email').map(x=>Date.parse(x.summary?.receivedAt)).filter(Number.isFinite);
  const newest=mails.length?Math.round((Date.now()-Math.max(...mails))/36e5):null;
  // Overdue and not marked received; only the last 7 days count as news (older ones are old test cases).
  const late=tm.map(x=>x.summary?.booking==='finalized'&&!x.summary?.finance?.receivedOn?Date.parse(x.summary?.finance?.deadlineUtc):NaN).filter(t=>Number.isFinite(t)&&t<Date.now());
  const overdue=late.filter(t=>t>Date.now()-7*864e5).length;
  const note=`${rows.length} ügy a listán; legutóbbi levél ${newest===null?'nincs':newest+' órája'}; az elmúlt 7 napban lejárt, jelöletlen foglaló ${overdue} (régebbi ${late.length-overdue})`;
  return overdue?{warn:note}:note;
 }finally{const st=await call(S).catch(()=>null);if(st?.body?.csrfToken)await call(S,{method:'POST',body:JSON.stringify({action:'logout'}),headers:{'x-csrf-token':st.body.csrfToken}}).catch(()=>{});}});
await check('lejárt opciók a Previo TEST-ben (csak olvasás)',async()=>{
 const k=process.env.PREVIO_KEY;if(!k)return {warn:'nincs Previo TEST-kulcs ehhez a futáshoz'};
 const day=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
 const r=await fetch('https://api.previo.app/x1/hotel/searchReservations',{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{Authorization:'ApiKey '+k,'Content-Type':'application/xml',Accept:'application/xml'},body:statusSearchXml({hotelId:'73521',from:day(-2),to:day(550)})});
 const t=await r.text();if(!r.ok||/<error>/.test(t)||!/<reservations/.test(t))throw Error('Previo-olvasás HTTP '+r.status);
 // An hour past expiry (the job runs every 15 minutes, 15 minutes grace): it should have been cancelled by now.
 const left=expiredOwnOptions(t,Date.now(),60).length;
 return left?{warn:`${left} lejárt rendszer-opció nincs lemondva (ki van kapcsolva a lemondás, vagy hiba)`}:'nincs lemondatlan lejárt opció';});
await check('vendégadat-őr (fájlok + #9)',async()=>{
 let files=0;const hits=[];for(const f of trackedTextFiles()){let t;try{t=readFileSync(f,'utf8');}catch{continue;}files++;
  if(f==='tests/guest-data-guard.test.mjs')t=t.replace(/findGuestData\('Vendég:[^)]*\)/,'');if(findGuestData(t).length)hits.push(f);}
 let msgs=0;const tok=process.env.GITHUB_TOKEN,repo=process.env.GITHUB_REPOSITORY;
 if(tok&&repo){const since=new Date(Date.now()-3*864e5).toISOString();
  const r=await fetch(`https://api.github.com/repos/${repo}/issues/9/comments?per_page=100&since=${since}`,{headers:{authorization:'Bearer '+tok,accept:'application/vnd.github+json'}});
  for(const c of r.ok?await r.json():[]){msgs++;if(findGuestData(String(c.body||'')).length)hits.push('#9 üzenet '+c.id);}}
 if(hits.length)throw Error(`${hits.length} találat: `+hits.slice(0,8).join(', '));return `${files} fájl és ${msgs} friss #9-üzenet tiszta`;});
await check('kulcsok és keretek',async()=>{
 const proven=results.filter(r=>r.ok).map(r=>r.name);const has=x=>proven.some(n=>n.startsWith(x));
 const parts=[`OpenAI ${has('chat-assist')?'jó':'?'}`,`Previo TEST ${has('chat-ajánlat')?'jó':'?'}`,`ElevenLabs ${has('ElevenLabs')?'jó':'?'}`];
 if(!key)return {warn:parts.join(', ')+'; ElevenLabs-keret nem olvasható'};
 const r=await fetch(XI+'/v1/user/subscription',{headers:{'xi-api-key':key,accept:'application/json'},signal:AbortSignal.timeout(20000)});
 if(!r.ok)return {warn:parts.join(', ')+`; ElevenLabs-keret HTTP ${r.status} (a kulcsnak nincs rá joga)`};
 const b=await r.json();const used=Number(b.character_count),lim=Number(b.character_limit);
 const pct=lim>0?Math.round(used/lim*100):null,reset=b.next_character_count_reset_unix?new Date(b.next_character_count_reset_unix*1000).toISOString().slice(0,10):'?';
 const note=parts.join(', ')+`; ElevenLabs-keret ${pct??'?'}% (${used}/${lim}), újraindul ${reset}`;
 return pct!==null&&pct>=80?{warn:note}:note;});
// Owner 2026-12-16: the chat code is not on the homepage yet, so the check only says so. Set to true once it is in.
const HOMEPAGE_WIDGET_INSTALLED=false;
await check('honlap chatablak (sarberkito.hu)',async()=>{
 if(!HOMEPAGE_WIDGET_INSTALLED)return 'a honlapi chatablak még nincs beillesztve (tulajdonos 12-16); a beillesztés után ez a pont újra élesben ellenőriz';
 const r=await fetch('https://sarberkito.hu/',{signal:AbortSignal.timeout(20000)});
 // The host's firewall refuses some data-centre machines (GitHub, 403 on 12-13): not a fault of the website.
 if(r.status===403||r.status===429)return {warn:`a honlap nem engedi be az ellenőrző gépet (HTTP ${r.status}), innen nem ellenőrizhető`};
 if(!r.ok)throw Error('a honlap HTTP '+r.status);
 const src=(await r.text()).match(/<script[^>]+src="([^"]*chat-embed\.js)"/)?.[1];
 if(!src)return 'a chatablak még nincs beillesztve (élesítés előtt ez rendben van)';
 const e=await fetch(new URL(src,'https://sarberkito.hu/'),{signal:AbortSignal.timeout(15000)}).catch(()=>null);
 if(!e||!e.ok)throw Error('a honlapon lévő chatablak-kód nem tölt be ('+(e?.status??'nem elérhető')+')');return 'beillesztve, betölt';});

// Owner 2026-12-23: a daily read-only request keeps the live Supabase project active (pause after 7 idle days).
await check('éles adatbázis napi olvasása (Supabase, csak olvasás)',()=>liveDbActivity({url:process.env.SARBERKI_LIVE_SUPABASE_URL,key:process.env.SARBERKI_LIVE_PUBLISHABLE_KEY}));

for(const r of results)console.log(`${r.ok?(r.warn?'FIGY':'OK  '):'HIBA'} ${r.name} – ${r.note} (${r.ms} ms)`);
const bad=results.filter(r=>!r.ok);
const warns=results.filter(r=>r.ok&&r.warn);
console.log((bad.length?'HEALTH FAIL '+bad.map(r=>r.name).join('; '):'HEALTH PASS')+(warns.length?' | FIGYELEM: '+warns.map(r=>r.name).join('; '):''));
if(process.env.GITHUB_STEP_SUMMARY){const {appendFileSync}=await import('node:fs');
 appendFileSync(process.env.GITHUB_STEP_SUMMARY,`### Napi AI-ellenőrzés: ${bad.length?'HIBA':'RENDBEN'}\n`+results.map(r=>`- ${r.ok?(r.warn?'⚠️':'✅'):'❌'} ${r.name} – ${r.note}`).join('\n')+'\n');}
process.exit(bad.length?1:0);
