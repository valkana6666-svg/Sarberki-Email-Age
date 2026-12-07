// Owner 2026-11-25: read the ElevenLabs TEST agent's latest conversations (transcript, our tool calls and results) –
// read-only, the TEST agent only. The owner's own synthetic test calls. The key is never printed.
const API='https://api.elevenlabs.io',AGENT='agent_4101m8aea94kfw6srp83xe9mn2d6';
const key=process.env.XI_KEY;if(!key){console.log('BLOCKED');process.exit(1);}
const H={'xi-api-key':key,Accept:'application/json'},cut=(s,n)=>{s=typeof s==='string'?s:JSON.stringify(s??'');return s.length>n?s.slice(0,n)+'…':s;};
const req=JSON.parse(process.argv[2]||'{}');
// 12-06: {"agent":true} prints the live agent's tool settings (keys, booleans, timeouts – never the api_schema, which can
// hold the webhook secret) and the conversation limits, to see which interruption fields the platform offers.
if(req.agent){
 const a=await fetch(API+'/v1/convai/agents/'+AGENT,{headers:H}).then(r=>r.json());
 const tools=a?.conversation_config?.agent?.prompt?.tools||[];
 for(const t of tools){const o={};for(const [k,v] of Object.entries(t))if(k!=='api_schema'&&k!=='description'&&(v===null||['boolean','number','string'].includes(typeof v)||Array.isArray(v)&&!v.length))o[k]=v;else if(k!=='api_schema'&&k!=='description')o[k]='{'+Object.keys(v||{}).join(',')+'}';console.log('TOOL',JSON.stringify(o));}
 const pr=a?.conversation_config?.agent?.prompt||{};console.log('LLM',JSON.stringify({llm:pr.llm??null,temperature:pr.temperature??null,reasoning_effort:pr.reasoning_effort??null,backup_llm:a?.conversation_config?.agent?.prompt?.backup_llm_config??null,tts_model:a?.conversation_config?.tts?.model_id??null,asr:a?.conversation_config?.asr?.provider??null}));
 const c=a?.conversation_config||{};console.log('CONVCFG',JSON.stringify({conversation:c.conversation,turn:c.turn}));
 process.exit(0);
}
const list=await fetch(API+'/v1/convai/conversations?page_size='+(Number(req.last)||2)+'&agent_id='+AGENT,{headers:H}).then(r=>r.json());
for(const c of list.conversations||[]){
 const d=await fetch(API+'/v1/convai/conversations/'+c.conversation_id,{headers:H}).then(r=>r.json());
 if(d.agent_id!==AGENT)continue;
 console.log('CONV',JSON.stringify({id:d.conversation_id,status:d.status,start:d.metadata?.start_time_unix_secs,duration:d.metadata?.call_duration_secs,cost:d.metadata?.cost,termination:d.metadata?.termination_reason}));
 // Phone line metadata (numbers masked to the last 2 digits): is the caller's number delivered?
 const pc=d.metadata?.phone_call,m2=v=>typeof v==='string'&&v.length>4?'…'+v.slice(-2):v??null;
 if(pc)console.log('PHONECALL',JSON.stringify({type:pc.type,direction:pc.direction,external:m2(pc.external_number),agentNumber:m2(pc.agent_number),callSid:!!pc.call_sid}));
 const dv=d.conversation_initiation_client_data?.dynamic_variables;if(dv?.system__conversation_history){const h=String(dv.system__conversation_history);let s;try{const j=JSON.parse(h);s={len:h.length,entries:(j.entries||[]).length,roles:(j.entries||[]).map(e=>e.role[0]+(e.message?'m':e.tool_requests?'q':e.tool_results?'r':'?')).join('')};}catch{s={len:h.length};}console.log('HISTORY',JSON.stringify(s));}
 if(dv)console.log('DYNVARS',JSON.stringify(Object.fromEntries(Object.entries(dv).filter(([k])=>/caller|called|conversation/.test(k)).map(([k,v])=>[k,m2(String(v))]))));
 for(const t of d.transcript||[]){
  console.log('T',JSON.stringify({role:t.role,at:t.time_in_call_secs,msg:cut(t.message,500),
   tools:(t.tool_calls||[]).map(x=>({name:x.tool_name,params:cut(x.params_as_json,600)})),
   results:(t.tool_results||[]).map(x=>({name:x.tool_name,error:x.is_error,latency:x.tool_latency_secs,value:cut(x.result_value,700)})),
   ttfb:t.conversation_turn_metrics?.metrics?.convai_llm_service_ttfb?.elapsed_time??null}));
 }
}

// #9 7187594223 (2026-11-26): inventory – which number / WhatsApp account belongs to which agent, the agent's tools and
// endpoints, the plan's usage – plus a synthetic probe of the chain (ElevenLabs tool endpoint → voice-turn → shared
// engine → Previo TEST read; voice-request switch state). Read-only; numbers masked to the last 2 digits.
if(req.inventory){
 const mask=n=>typeof n==='string'&&n.length>4?'…'+n.slice(-2):n;
 const get=async p=>{const r=await fetch(API+p,{headers:H});let j=null;try{j=await r.json();}catch{}return {status:r.status,j};};
 const phones=await get('/v1/convai/phone-numbers');
 console.log('PHONES',phones.status,JSON.stringify((Array.isArray(phones.j)?phones.j:phones.j?.phone_numbers||[]).map(p=>({id:p.phone_number_id,provider:p.provider,label:p.label,number:mask(p.phone_number),agent:p.assigned_agent?.agent_id||null,inbound:p.supports_inbound??null}))));
 for(const p of ['/v1/convai/whatsapp-accounts','/v1/convai/whatsapp/accounts']){const w=await get(p);console.log('WHATSAPP',p,w.status,cut(JSON.stringify(w.j,(k,v)=>/phone|number|token|secret/i.test(k)&&typeof v==='string'?mask(v):v),600));}
 const agents=await get('/v1/convai/agents?page_size=50');
 console.log('AGENTS',agents.status,JSON.stringify((agents.j?.agents||[]).map(a=>({id:a.agent_id,name:a.name}))));
 const a=await get('/v1/convai/agents/'+AGENT),c=a.j?.conversation_config||{};
 console.log('AGENT',a.status,JSON.stringify({name:a.j?.name,tools:(c.agent?.prompt?.tools||[]).map(t=>({name:t.name,url:t.api_schema?.url})),phones:(a.j?.phone_numbers||[]).map(p=>({provider:p.provider,number:mask(p.phone_number)}))}));
 const s=await get('/v1/user/subscription');
 console.log('PLAN',s.status,JSON.stringify({tier:s.j?.tier,used:s.j?.character_count,limit:s.j?.character_limit,reset:s.j?.next_character_count_reset_unix}));
 const vk=process.env.VOICE_KEY;
 if(vk){
  const base='https://leafy-chimera-2403e5.netlify.app/.netlify/functions/';
  const post=async(fn,body)=>{const r=await fetch(base+fn,{method:'POST',headers:{'content-type':'application/json','x-sarberki-voice-key':vk},body:JSON.stringify(body)});let j=null;try{j=await r.json();}catch{}return {status:r.status,j};};
  const msgs=['Deluxe faházat szeretnénk 2027. április 20-tól 23-ig, két felnőtt.'];
  const t=await post('voice-turn',{caller_messages:msgs});
  console.log('PROBE voice-turn',t.status,JSON.stringify({source:t.j?.source,facts:t.j?.facts,offer:t.j?.offer,reply:cut(t.j?.reply,300)}));
  // Write-free checks (#9 7189067007): the acceptance asks for the e-mail; an invalid address stops before any save.
  const acc=await post('voice-turn',{caller_messages:[...msgs,'Szeretném lefoglalni.']});
  console.log('PROBE voice-turn accept',acc.status,JSON.stringify({source:acc.j?.source,reply:cut(acc.j?.reply,300)}));
  const q=await post('voice-request',{caller_messages:[...msgs,'Szeretném lefoglalni.','nem mondom meg'],email:'nem mondom meg',consent:true,conversation_id:'probe_claude_20261126b'});
  console.log('PROBE voice-request (invalid e-mail, no write)',q.status,JSON.stringify(q.j));
 }else console.log('PROBE skipped: no voice key');
}

// Owner 2026-12-02 („kapcsold be a nyelveket”): read-only – the TEST agent's language settings and which languages the
// TTS models support (is Slovenian there?), before the language presets are switched on. Nothing is changed.
if(req.langInspect){
 const g=await fetch(API+'/v1/convai/agents/'+AGENT,{headers:H}).then(r=>r.json());const c=g.conversation_config||{};
 console.log('CC_KEYS',JSON.stringify(Object.keys(c)));console.log('AGENT_KEYS',JSON.stringify(Object.keys(c.agent||{})),'PROMPT_KEYS',JSON.stringify(Object.keys(c.agent?.prompt||{})));
 console.log('LANG',c.agent?.language,'TTS',c.tts?.model_id,'ASR',JSON.stringify({...c.asr,keywords:undefined}));
 console.log('PRESETS',cut(c.language_presets,1500));console.log('BUILTIN',cut(c.agent?.prompt?.built_in_tools,1500));
 const models=await fetch(API+'/v1/models',{headers:H}).then(r=>r.json()).catch(()=>[]);
 for(const m of Array.isArray(models)?models:[])if(/flash_v2_5|turbo_v2_5|multilingual_v2|v3/.test(m.model_id))
  console.log('MODEL',m.model_id,(m.languages||[]).map(l=>l.language_id).join(','));
}
