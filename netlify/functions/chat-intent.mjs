// Owner 2026-12-02: the chatbot page asks the language model what the guest's message is (question / booking details /
// both / other) before the shared engine answers (shared-core/intent-classify.mjs). Same guards as chat-assist: same-
// origin JSON only, short input, a per-instance rate limit, nothing stored or logged. Any failure -> {labels:null}: the
// page answers with the rules only, as before.
import {classifyIntents,intentConfigured} from '../../shared-core/intent-classify.mjs';

const ORIGIN='https://leafy-chimera-2403e5.netlify.app';
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});

export function createChatIntentHandler({env=process.env,fetchImpl=fetch,now=()=>Date.now(),perMinute=30}={}){
 let windowStart=0,count=0;
 return async request=>{
  if(!intentConfigured(env))return json(503,{error:'INTENT_DISABLED'});
  if(request.method!=='POST')return json(405,{error:'METHOD_NOT_ALLOWED'});
  if(request.headers.get('origin')!==ORIGIN||request.headers.get('sec-fetch-site')!=='same-origin'||request.headers.get('content-type')?.split(';')[0]!=='application/json')return json(403,{error:'FORBIDDEN'});
  const raw=await request.text();if(raw.length>9000)return json(413,{error:'TOO_LARGE'});
  let input;try{input=JSON.parse(raw);}catch{return json(400,{error:'INVALID_INPUT'});}
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).join(',')!=='messages'||!Array.isArray(input.messages)||
   !input.messages.length||input.messages.length>8||input.messages.some(m=>typeof m!=='string'||!m.trim()||m.length>1000))return json(400,{error:'INVALID_INPUT'});
  const t=now();if(t-windowStart>60000){windowStart=t;count=0;}
  if(++count>perMinute)return json(429,{error:'TRY_LATER'});
  try{return json(200,{labels:await classifyIntents({messages:input.messages},{env,fetchImpl})});}
  catch{return json(200,{labels:null});}
 };
}
export default createChatIntentHandler();
