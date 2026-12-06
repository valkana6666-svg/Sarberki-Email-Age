// Owner 2026-11-25 („csináld meg”, „Megadom az engedélyt”): an ElevenLabs Agents TEST agent that answers ONLY through
// our shared engine – webhook tool sarberki_reply → voice-turn (same endpoint and prompt as the Retell test agent).
// Voice on create: David (Hungarian, eleven_flash_v2_5); later chosen in the ElevenLabs app and kept. No phone number, no publishing. Idempotent (same name → update).
// The voice-turn key comes from VOICE_KEY (masked in the workflow) and is never printed.
import {readFileSync} from 'node:fs';
const API='https://api.elevenlabs.io',NAME='Sárberki TEST – saját AI (ElevenLabs)';
const VOICE='M336tBVZHWWiWb4R54ui',URL='https://leafy-chimera-2403e5.netlify.app/.netlify/functions/voice-turn';
const REQUEST_URL='https://leafy-chimera-2403e5.netlify.app/.netlify/functions/voice-request';
const key=process.env.XI_KEY,voiceKey=process.env.VOICE_KEY;
if(!key||!voiceKey||voiceKey.length<32){console.log('BLOCKED',!key?'xi key':'voice key');process.exit(1);}
// Owner 2026-11-26: ElevenLabs is the phone platform; its own prompt with the booking steps (e-mail → sarberki_request).
const file=readFileSync('docs/V3-ELEVENLABS-PROMPT.md','utf8'),prompt=file.slice(file.indexOf('\n---\n')+5).trim();
const H={'xi-api-key':key,'Content-Type':'application/json',Accept:'application/json'};
const body={name:NAME,tags:['sarberki-test'],conversation_config:{
 agent:{first_message:'Üdvözlöm! A Sárberki Horgásztó automatikus asszisztense vagyok. Miben segíthetek?',language:'hu',
  prompt:{prompt,llm:'gemini-2.5-flash',temperature:0,
   built_in_tools:{language_detection:{type:'system',name:'language_detection',description:'',params:{system_tool_type:'language_detection'}}},tools:[{type:'system',name:'language_detection',description:'',params:{system_tool_type:'language_detection'}},{type:'webhook',name:'sarberki_reply',
   description:'A Sárberki saját rendszerének válasza. Minden hívói megszólalás után kötelező meghívni; a válasz reply mezőjét szó szerint kell elmondani.',
   response_timeout_secs:8,disable_interruptions:true,
   api_schema:{url:URL,method:'POST',request_headers:{'x-sarberki-voice-key':voiceKey},
    request_body_schema:{type:'object',description:'A hívás eddigi hívói mondatai',properties:{
     caller_messages:{type:'array',description:'A hívó EDDIGI ÖSSZES mondata szó szerint, időrendben (a legutóbbi is).',items:{type:'string',description:'Egy hívói mondat szó szerint'}},
     language:{type:'string',description:'A hívó nyelve, ha egyértelmű: hu, de, en vagy si.',enum:['hu','de','en','si']},
     booked:{type:'boolean',description:'true, ha ebben a hívásban a foglalási igény már sikeresen rögzült (a sarberki_request ok:true-t adott); egyébként false.'},
     // Real phone line only (owner 2026-11-26: the TEST line answers only the owner's test callers).
     caller_id:{type:'string',description:'',dynamic_variable:'system__caller_id'},
     // Owner 2026-11-27: the whole conversation for the daily view (after the booking) – the case of this call.
     conversation_id:{type:'string',description:'',dynamic_variable:'system__conversation_id'},
     conversation_history:{type:'string',description:'',dynamic_variable:'system__conversation_history'}},required:['caller_messages']}}},
   // Owner 2026-11-26 (PERM-20261126-VOICE-OPTION): the booking request with the e-mail address (voice-request).
   {type:'webhook',name:'sarberki_request',
   description:'Foglalási igény rögzítése. Csak akkor hívd, ha a hívó elfogadta az ajánlatot, megadta az e-mail-címét, a visszaolvasott címet megerősítette és hozzájárult a rögzítéshez. A válasz reply mezőjét szó szerint mondd el; rögzítést csak ok:true esetén állíts.',
   response_timeout_secs:20,disable_interruptions:true,
   api_schema:{url:REQUEST_URL,method:'POST',request_headers:{'x-sarberki-voice-key':voiceKey},
    request_body_schema:{type:'object',description:'A foglalási igény',properties:{
     caller_messages:{type:'array',description:'A hívó EDDIGI ÖSSZES mondata szó szerint, időrendben.',items:{type:'string',description:'Egy hívói mondat szó szerint'}},
     name:{type:'string',description:'A hívó neve úgy, ahogy megadta és megerősítette (pl. „Kovács Anna”).'},
     email:{type:'string',description:'A hívó e-mail-címe úgy, ahogy elhangzott és megerősítette (pl. „kovacs pont anna kukac gmail pont com”).'},
     phone:{type:'string',description:'Csak ha a rendszer telefonszámot kért, vagy a hívó másik számot ad meg: a szám úgy, ahogy elhangzott (pl. „plusz harminchat húsz egy kettő…”). Ha nem akar számot adni: „nincs”. Egyébként hagyd üresen.'},
     action:{type:'string',description:'Csak a foglalás rögzítése után, ha a hívó dézsát kér (napokra, főre): add_hot_tub. Egyébként hagyd üresen.',enum:['add_hot_tub']},
     preview:{type:'boolean',description:'true: csak visszaolvasás, semmi nem rögzül (a név és a cím első megadása után). false: rögzítés a hívó igenje után.'},
     accepted_total:{type:'number',description:'Csak ha a hívó a CONFIRM_PRICE válasz után igent mondott: az ott kapott acceptedTotal szám, pontosan, változtatás nélkül.'},
     consent:{type:'boolean',description:'true, ha a hívó igent mondott a rögzítésre ezzel a címmel; visszaolvasáskor false.'},
     conversation_id:{type:'string',description:'',dynamic_variable:'system__conversation_id'},
     // Real phone line only: the caller's number (owner 2026-11-26: no need to ask for it).
     caller_id:{type:'string',description:'',dynamic_variable:'system__caller_id'},
     conversation_history:{type:'string',description:'',dynamic_variable:'system__conversation_history'},
     language:{type:'string',description:'A hívó nyelve: hu, de, en vagy si.',enum:['hu','de','en','si']}},required:['caller_messages','name','email','consent','conversation_id']}}}]}},
 tts:{voice_id:VOICE,model_id:'eleven_flash_v2_5'},
 // Owner 2026-12-02 („kapcsold be a nyelveket”): German and English next to Hungarian, with automatic language
 // detection. Slovenian is not offered by the chosen voice model (eleven_flash_v2_5 has no „sl”) – owner's decision.
 language_presets:{
  de:{overrides:{agent:{first_message:'Grüß Gott! Ich bin der automatische Assistent des Sárberki Angelsees. Wie kann ich Ihnen helfen?',language:'de'}}},
  en:{overrides:{agent:{first_message:'Hello! I am the automatic assistant of Sárberki Fishing Lake. How can I help you?',language:'en'}}},
  // Owner 2026-12-02: „Ha szlovén nem szerepel, állítsd horvátra” – Slovenian callers are heard and answered with the
  // Croatian speech setting (closest language the voice model has); our engine still writes the reply in Slovenian.
  hr:{overrides:{agent:{first_message:'Pozdravljeni! Sem samodejni asistent ribnika Sárberki. Kako vam lahko pomagam?',language:'hr'}}}},
 // Owner 2026-11-26: a call lasts at most 5 minutes (prepaid number + agent minutes).
 conversation:{max_duration_seconds:600}, // owner 2026-12-06: „Igen emeld” (5 → 10 perc)
 // Owner's call 2026-11-26: „horgászjegyeket” was heard as „horgászigényeket” – our own words for the speech recogniser.
 asr:{keywords:['sarberkito','horgászjegy','napijegy','napijegyet','horgászjegyet','rekord tó','normál tó','dézsa','dézsafürdő','Deluxe','VIP','Családi','faház','Sárberki','kukac','pont','foglaló']}}};
// The approved loyalty release updates the existing TEST agent only.
const requestNote=readFileSync('docs/ELEVENLABS-AGENT-REQUEST.md','utf8').trimEnd().split('\n').at(-1);
const loyaltyRelease=requestNote.includes('accepted_total schema');
const listResult=await fetch(API+'/v1/convai/agents?page_size=100&search='+encodeURIComponent('Sárberki TEST'),{headers:H});
if(!listResult.ok)throw new Error('TEST agent list failed: HTTP '+listResult.status);
const list=await listResult.json();
const found=(list.agents||[]).find(a=>a.name===NAME);
// Owner 2026-11-28 (chose the voice in the ElevenLabs app): an update never touches the voice or its settings
// (voice, TTS model, stability, speed, similarity) – the voice is only set when the agent is first created.
if(loyaltyRelease&&!found)throw new Error('Existing TEST agent was not found');
if(found)delete body.conversation_config.tts;
const r=found?await fetch(API+'/v1/convai/agents/'+found.agent_id,{method:'PATCH',headers:H,body:JSON.stringify(body)})
 :await fetch(API+'/v1/convai/agents/create',{method:'POST',headers:H,body:JSON.stringify(body)});
const j=await r.json().catch(()=>({}));
const id=j.agent_id||found?.agent_id;
if(!r.ok||!id){console.log('DETAIL',JSON.stringify(j?.detail??j).slice(0,1500));throw new Error('TEST agent update failed: HTTP '+r.status);}
console.log('AGENT',r.status,found?'updated':'created',id);
if(id){const g=await fetch(API+'/v1/convai/agents/'+id,{headers:H}).then(x=>x.json());
 const c=g.conversation_config||{};const tools=c.agent?.prompt?.tools||[];
 if(loyaltyRelease){
  const requestTool=tools.find(tool=>tool.name==='sarberki_request');
  const priceField=requestTool?.api_schema?.request_body_schema?.properties?.accepted_total;
  if(g.name!==NAME||c.agent?.prompt?.prompt!==prompt||requestTool?.api_schema?.url!==REQUEST_URL||priceField?.type!=='number'){
   throw new Error('TEST agent loyalty prompt or webhook schema could not be verified');
  }
  console.log('LOYALTY CHECK PASS: TEST prompt and accepted_total schema read back');
 }
 console.log('LANGS',JSON.stringify(Object.keys(c.language_presets||{})),'DETECTION',JSON.stringify({builtIn:!!c.agent?.prompt?.built_in_tools?.language_detection,inTools:tools.some(t=>t.name==='language_detection'),toolIds:(c.agent?.prompt?.tool_ids||[]).length}),'TTS',c.tts?.model_id);
 console.log('CHECK',JSON.stringify({name:g.name,language:c.agent?.language,voice:c.tts?.voice_id,model:c.tts?.model_id,llm:c.agent?.prompt?.llm,
  tools:tools.map(t=>({name:t.name,type:t.type,url:t.api_schema?.url,hasHeader:!!t.api_schema?.request_headers})),promptStart:(c.agent?.prompt?.prompt||'').slice(0,60)}));}
