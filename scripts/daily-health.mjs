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
await check('ElevenLabs ügynök (modell + próbahívás)',async()=>{
 if(!key)throw Error('nincs ElevenLabs-kulcs');const XH={'xi-api-key':key,'content-type':'application/json',accept:'application/json'};
 const a=await fetch(XI+'/v1/convai/agents/'+AGENT,{headers:XH,signal:AbortSignal.timeout(20000)});if(!a.ok)throw Error('ügynök HTTP '+a.status);
 const llm=(await a.json())?.conversation_config?.agent?.prompt?.llm??'?';
 const s=await fetch(XI+'/v1/convai/agents/'+AGENT+'/simulate-conversation',{method:'POST',headers:XH,signal:AbortSignal.timeout(90000),
  body:JSON.stringify({simulation_specification:{simulated_user_config:{first_message:'Mennyibe kerül a horgász napijegy?',language:'hu'}},new_turns_limit:2})});
 const b=await s.json().catch(()=>({}));
 if(!s.ok)throw Error(`modell ${llm}, próbahívás HTTP ${s.status} ${JSON.stringify(b?.detail??b??'').slice(0,400)}`);
 const turns=Array.isArray(b.simulated_conversation)?b.simulated_conversation:[];
 const used=turns.some(t=>(t.tool_calls||[]).some(c=>c.tool_name==='sarberki_reply'));
 const spoke=turns.some(t=>t.role==='agent'&&typeof t.message==='string'&&/forint|ft|jegy/i.test(t.message));
 if(!used||!spoke)throw Error(`modell ${llm}: a próbahívásban ${used?'':'nem hívta a rendszerünket, '}${spoke?'':'nem mondott jegyárat'}`.replace(/, $/,''));
 return 'modell '+llm+', próbahívás rendben';});

for(const r of results)console.log(`${r.ok?'OK  ':'HIBA'} ${r.name} – ${r.note} (${r.ms} ms)`);
const bad=results.filter(r=>!r.ok);
console.log(bad.length?'HEALTH FAIL '+bad.map(r=>r.name).join('; '):'HEALTH PASS');
if(process.env.GITHUB_STEP_SUMMARY){const {appendFileSync}=await import('node:fs');
 appendFileSync(process.env.GITHUB_STEP_SUMMARY,`### Napi AI-ellenőrzés: ${bad.length?'HIBA':'RENDBEN'}\n`+results.map(r=>`- ${r.ok?'✅':'❌'} ${r.name} – ${r.note}`).join('\n')+'\n');}
process.exit(bad.length?1:0);
