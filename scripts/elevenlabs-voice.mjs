// Owner 2026-11-28 („Ezt a hangot akarom, állítsd be” – screenshot: Elison - Fresh, Crisp, Hungarian; Flash): set ONLY the
// TEST agent's voice to the named voice. Reads the current voice, finds the voice by name (own library, then the shared
// library – added to the library first), PATCHes tts.voice_id only, reads back. Model and sliders untouched.
const API='https://api.elevenlabs.io',AGENT='agent_4101m8aea94kfw6srp83xe9mn2d6',WANT=/^Elison\b/i;
const key=process.env.XI_KEY;if(!key){console.log('BLOCKED xi key');process.exit(1);}
const H={'xi-api-key':key,'Content-Type':'application/json',Accept:'application/json'};
const j=async(u,o={})=>{const r=await fetch(API+u,{...o,headers:H});let b=null;try{b=await r.json();}catch{}return {s:r.status,b};};
const agentTts=async()=>{const a=await j('/v1/convai/agents/'+AGENT);const t=a.b?.conversation_config?.tts||{};return {http:a.s,voice_id:t.voice_id,model:t.model_id,stability:t.stability,speed:t.speed,similarity:t.similarity_boost};};
const now=await agentTts();
const name=async id=>id?((await j('/v1/voices/'+id)).b?.name||'?'):null;
console.log('CURRENT',JSON.stringify({...now,voice_name:await name(now.voice_id)}));
let v=((await j('/v2/voices?page_size=100&search=Elison')).b?.voices||[]).find(x=>WANT.test(x.name));
if(!v){const sh=((await j('/v1/shared-voices?page_size=50&search=Elison&language=hu')).b?.voices||[]).find(x=>WANT.test(x.name));
 console.log('SHARED',sh?JSON.stringify({name:sh.name,voice_id:sh.voice_id}):'none');
 if(sh){const add=await j(`/v1/voices/add/${sh.public_owner_id}/${sh.voice_id}`,{method:'POST',body:JSON.stringify({new_name:sh.name})});console.log('ADD',add.s);v={voice_id:add.b?.voice_id||sh.voice_id,name:sh.name};}}
if(!v){console.log('NOT FOUND Elison');process.exit(2);}
console.log('TARGET',JSON.stringify({name:v.name,voice_id:v.voice_id}));
if(now.voice_id===v.voice_id){console.log('ALREADY SET – nothing changed');process.exit(0);}
const p=await j('/v1/convai/agents/'+AGENT,{method:'PATCH',body:JSON.stringify({conversation_config:{tts:{voice_id:v.voice_id}}})});
console.log('PATCH',p.s,p.s===200?'':JSON.stringify(p.b).slice(0,300));
const after=await agentTts();console.log('AFTER',JSON.stringify({...after,voice_name:await name(after.voice_id)}));
