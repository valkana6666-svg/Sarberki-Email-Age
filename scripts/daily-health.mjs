// Owner 2026-12-13 („Igen, csináld meg a napi ellenőrzést”; a friend's phone assistant stopped when its model was
// retired): every morning, read-only, fictional questions only – does each AI piece still answer?
//  1. chat-assist (CHAT_ASSIST_MODEL, the free-text answers)       – a real answer comes back
//  2. chat-intent (CHAT_INTENT_MODEL, what the guest wants)         – labels come back (not the rules-only fallback)
//  3. ElevenLabs TEST agent: its model setting, and a one-turn simulated call through our reply tool
// Nothing is written, booked, sent or stored. Prints HEALTH PASS / HEALTH FAIL <part>; exit 1 on any failure.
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

for(const r of results)console.log(`${r.ok?'OK  ':'HIBA'} ${r.name} – ${r.note} (${r.ms} ms)`);
const bad=results.filter(r=>!r.ok);
console.log(bad.length?'HEALTH FAIL '+bad.map(r=>r.name).join('; '):'HEALTH PASS');
if(process.env.GITHUB_STEP_SUMMARY){const {appendFileSync}=await import('node:fs');
 appendFileSync(process.env.GITHUB_STEP_SUMMARY,`### Napi AI-ellenőrzés: ${bad.length?'HIBA':'RENDBEN'}\n`+results.map(r=>`- ${r.ok?'✅':'❌'} ${r.name} – ${r.note}`).join('\n')+'\n');}
process.exit(bad.length?1:0);
