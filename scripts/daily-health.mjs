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
// Nothing is written, booked, sent or stored. Prints HEALTH PASS / HEALTH FAIL <part>; exit 1 on any failure.
import {execSync} from 'node:child_process';
import {createChatInquirySession} from '../sarberki-chatbot-project/chat-session.mjs';
import {requestFacts} from '../sarberki-chatbot-project/chat-request-client.mjs';
const SITE='https://leafy-chimera-2403e5.netlify.app',AGENT='agent_4101m8aea94kfw6srp83xe9mn2d6',XI='https://api.elevenlabs.io';
const H={'content-type':'application/json',origin:SITE,'sec-fetch-site':'same-origin'};
const results=[];
const check=async(name,fn)=>{const t0=Date.now();try{const note=await fn();results.push({name,ok:true,ms:Date.now()-t0,note});}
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
 if(r.status!==200||!o)throw Error(`HTTP ${r.status}, nincs ajánlat (Previo-olvasás vagy ár hiányzik)`);return 'ajánlat megjött';});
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

for(const r of results)console.log(`${r.ok?'OK  ':'HIBA'} ${r.name} – ${r.note} (${r.ms} ms)`);
const bad=results.filter(r=>!r.ok);
console.log(bad.length?'HEALTH FAIL '+bad.map(r=>r.name).join('; '):'HEALTH PASS');
if(process.env.GITHUB_STEP_SUMMARY){const {appendFileSync}=await import('node:fs');
 appendFileSync(process.env.GITHUB_STEP_SUMMARY,`### Napi AI-ellenőrzés: ${bad.length?'HIBA':'RENDBEN'}\n`+results.map(r=>`- ${r.ok?'✅':'❌'} ${r.name} – ${r.note}`).join('\n')+'\n');}
process.exit(bad.length?1:0);
