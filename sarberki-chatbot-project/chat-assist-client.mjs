// V3-SMALLTALK client: asks the server for a fact-bound answer to a question the rule-based chatbot did not understand.
// Returns the answer text or null (switch off, error, or no approved fact) – then the existing answer stays.
export function createChatAssistProvider({request=fetch}={}){
 return async ({message,language})=>{
  try{
   const r=await request('/.netlify/functions/chat-assist',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({message,language})});
   if(!r.ok)return null;const body=await r.json();
   return typeof body?.answer==='string'&&body.answer.trim()?body.answer.trim():null;
  }catch{return null;}
 };
}
// Owner 2026-12-02: the language model's reading of the guest's last message (with up to 7 earlier ones as context):
// 'question' | 'stay' | 'both' | 'other', or null (then the rules answer alone). Waits at most 4 seconds.
export function createChatIntentProvider({request=fetch,timeoutMs=4000}={}){
 return async ({messages})=>{
  try{
   const r=await request('/.netlify/functions/chat-intent',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    signal:AbortSignal.timeout(timeoutMs),headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:messages.slice(-8)})});
   if(!r.ok)return null;const body=await r.json();
   const l=Array.isArray(body?.labels)?body.labels.at(-1):null;
   return ['question','stay','both','other'].includes(l)?l:null;
  }catch{return null;}
 };
}
