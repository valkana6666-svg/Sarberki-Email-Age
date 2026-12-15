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
// Owner 2026-12-07 („Minden legyen előkészítve az utolsó pillanatos bekötésig”): staff transfer (0 key / asking for staff,
// 08–20 transfer, otherwise call-back). OFF until the owner gives the number: only with the request line „staff-transfer on”
// AND the GitHub secret STAFF_TRANSFER_NUMBER (E.164; masked, never printed). „staff-transfer dry-run” checks the
// settings on a TEMPORARY agent (fictional test number, no phone line, deleted at once); the TEST agent is not touched.
const staffNote=readFileSync('docs/ELEVENLABS-AGENT-REQUEST.md','utf8').trimEnd().split('\n').at(-1);
const STAFF_DRY=staffNote.includes('staff-transfer dry-run');
const STAFF_NUMBER=process.env.STAFF_TRANSFER_NUMBER||'';
const STAFF_ON=staffNote.includes('staff-transfer on');
if(STAFF_ON&&!/^\+[1-9]\d{7,14}$/.test(STAFF_NUMBER)){console.log('BLOCKED: STAFF_TRANSFER_NUMBER missing or not E.164');process.exit(1);}
const staffFile=readFileSync('docs/V3-ELEVENLABS-STAFF-PROMPT.md','utf8'),staffPrompt=staffFile.slice(staffFile.indexOf('\n---\n')+5).trim();
const CALLBACK_URL=REQUEST_URL;
function staffTransferTool(number){
 return {type:'system',name:'transfer_to_number',description:'Csak akkor, ha a sarberki_reply válaszában transfer: true áll.',
  params:{system_tool_type:'transfer_to_number',enable_client_message:false,
   transfers:[{transfer_destination:{type:'phone',phone_number:number},condition:'A sarberki_reply válaszában transfer: true áll (a hívó munkatársat kért munkaidőben).',transfer_type:'sip_refer'}]}};
}
function callbackTool(){
 return {type:'webhook',name:'sarberki_callback',
  description:'Visszahívás-kérés rögzítése. Csak akkor hívd, ha a sarberki_reply callbackOffer: true választ adott, és a hívó igent mondott. A reply-t szó szerint mondd el.',
  response_timeout_secs:20,disable_interruptions:true,
  api_schema:{url:CALLBACK_URL,method:'POST',request_headers:{'x-sarberki-voice-key':voiceKey},
   request_body_schema:{type:'object',description:'A visszahívás-kérés',properties:{
    action:{type:'string',description:'Mindig: callback.',enum:['callback']},
    caller_messages:{type:'array',description:'A hívó EDDIGI ÖSSZES mondata szó szerint, időrendben.',items:{type:'string',description:'Egy hívói mondat szó szerint'}},
    phone:{type:'string',description:'Csak ha a rendszer telefonszámot kért: a szám úgy, ahogy elhangzott. Egyébként hagyd üresen.'},
    language:{type:'string',description:'A hívó nyelve: hu, de, en vagy si.',enum:['hu','de','en','si']},
    conversation_id:{type:'string',description:'',dynamic_variable:'system__conversation_id'},
    caller_id:{type:'string',description:'',dynamic_variable:'system__caller_id'},
    conversation_history:{type:'string',description:'',dynamic_variable:'system__conversation_history'}},required:['action','caller_messages','conversation_id']}}};
}
const STAFF_GREETING=' Ha munkatársunkkal szeretne beszélni, nyomja meg a nulla gombot.';
function withStaff(b,number){
 const a=b.conversation_config.agent;
 a.prompt.prompt+='\n'+staffPrompt;
 a.prompt.tools.push(callbackTool());
 a.prompt.built_in_tools.transfer_to_number=staffTransferTool(number);
 a.prompt.tools.push(staffTransferTool(number)); // like language_detection: the system tool is listed in both places
 // The caller's keypad (DTMF) reaches the agent, so the 0 key can be passed on as „0-s gomb”.
 b.conversation_config.conversation.dtmf_input_settings={enabled:true};
 a.first_message+=STAFF_GREETING;
 const more={de:' Wenn Sie mit unserem Team sprechen möchten, drücken Sie die Null.',en:' To speak with our team, press zero.',hr:' Če želite govoriti z našo ekipo, pritisnite ničlo.'};
 for(const [l,t] of Object.entries(more)){const o=b.conversation_config.language_presets?.[l]?.overrides?.agent;if(o?.first_message)o.first_message+=t;}
 return b;
}
const body={name:NAME,tags:['sarberki-test'],conversation_config:{
 agent:{first_message:'Üdvözlöm! A Sárberki Horgásztó automatikus asszisztense vagyok. Miben segíthetek?',language:'hu',
  prompt:{prompt,llm:'gemini-3.5-flash',temperature:0,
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
   // Owner's call 2026-12-15: the final request (option write + read-back + check letter) took over 20 s and the agent
   // gave up while the booking was made → 60 s.
   {type:'webhook',name:'sarberki_request',
   description:'Foglalási igény rögzítése. Csak akkor hívd, ha a hívó elfogadta az ajánlatot, megadta az e-mail-címét, a visszaolvasott címet megerősítette és hozzájárult a rögzítéshez. A válasz reply mezőjét szó szerint mondd el; rögzítést csak ok:true esetén állíts.',
   response_timeout_secs:60,disable_interruptions:true,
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
if(STAFF_ON)withStaff(body,STAFF_NUMBER);
if(STAFF_DRY){
 const probe=withStaff(structuredClone(body),'+15005550006'); // fictional test number; the probe agent has no phone line
 probe.name='Sárberki TEST – átkapcsolás próba (törlendő)';probe.tags=['sarberki-test','probe'];
 const c=await fetch(API+'/v1/convai/agents/create',{method:'POST',headers:H,body:JSON.stringify(probe)});
 const cj=await c.json().catch(()=>({}));
 if(!c.ok||!cj.agent_id){console.log('PROBE CREATE',c.status,JSON.stringify(cj?.detail??cj).slice(0,2500));process.exit(1);}
 try{
  const g=await fetch(API+'/v1/convai/agents/'+cj.agent_id,{headers:H}).then(x=>x.json());
  const cc=g.conversation_config||{},bt=cc.agent?.prompt?.built_in_tools||{};
  const paths=[];(function walk(o,p){if(o&&typeof o==='object')for(const [k,v] of Object.entries(o)){const q=p+'.'+k;if(/dtmf|keypad|transfer/i.test(k))paths.push(q+'='+JSON.stringify(v).slice(0,300));walk(v,q);}})(g,'');
  console.log('PROBE TRANSFER',JSON.stringify(bt.transfer_to_number?.params??null).replace(/\+15005550006/g,'<test-number>'));
  console.log('PROBE TOOLS',JSON.stringify((cc.agent?.prompt?.tools||[]).map(t=>t.name)));
  console.log('PROBE GREETING',JSON.stringify(cc.agent?.first_message));
  console.log('PROBE PROMPT has staff rules',(cc.agent?.prompt?.prompt||'').includes('transfer_to_number'));
  for(const p of paths)console.log('PROBE PATH',p.replace(/\+15005550006/g,'<test-number>'));
 }finally{
  const d=await fetch(API+'/v1/convai/agents/'+cj.agent_id,{method:'DELETE',headers:H});
  console.log('PROBE DELETED',d.status);
 }
 process.exit(0);
}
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
