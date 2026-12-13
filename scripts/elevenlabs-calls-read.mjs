// Owner 2026-11-28 („Az ElevenLabs-es agentet tanítgatni kellene”): read the TEST agent's latest calls so Claude can find
// where it misunderstands or answers badly. Output: plain log = counts/durations only; the transcripts (phone-number-like
// digit runs masked, caller id never included) ONLY encrypted to the public key in the request file.
import {createCipheriv,publicEncrypt,randomBytes,constants} from 'node:crypto';import {readFileSync} from 'node:fs';
const API='https://api.elevenlabs.io',AGENT='agent_4101m8aea94kfw6srp83xe9mn2d6';
const key=process.env.XI_KEY;if(!key){console.log('BLOCKED xi key');process.exit(1);}
const pub=readFileSync('docs/ELEVENLABS-CALLS-REQUEST.md','utf8').match(/-----BEGIN PUBLIC KEY-----[\s\S]*?-----END PUBLIC KEY-----/)?.[0];if(!pub){console.log('BLOCKED pubkey');process.exit(1);}
const H={'xi-api-key':key,Accept:'application/json'};
const j=async u=>{const r=await fetch(API+u,{headers:H});return {s:r.status,b:await r.json().catch(()=>null)};};
export const mask=t=>String(t||'').replace(/\+?\d[\d \-()\/]{6,}\d/g,'[szám]');
const seal=text=>{const k=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',k,iv),body=Buffer.concat([c.update(text,'utf8'),c.final()]);
 return [publicEncrypt({key:pub,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},k),iv,c.getAuthTag(),body].map(b=>b.toString('base64')).join('.');};
const list=await j(`/v1/convai/conversations?agent_id=${AGENT}&page_size=40`);
const convs=list.b?.conversations||[];console.log('LIST',list.s,convs.length);
// Optional focus from the request file: DAY=YYYY-MM-DD (only that day's calls) and FOCUS=email (only the name/e-mail part).
const reqText=readFileSync('docs/ELEVENLABS-CALLS-REQUEST.md','utf8'),DAY=(reqText.match(/DAY=(\d{4}-\d{2}-\d{2})/)||[])[1],FOCUS=(reqText.match(/FOCUS=(\w+)/)||[])[1];
const out=[];
for(const c of convs.filter(c=>!DAY||new Date((c.start_time_unix_secs||0)*1000).toISOString().startsWith(DAY))){const d=await j('/v1/convai/conversations/'+c.conversation_id);
 const P=x=>{try{return JSON.parse(x||'{}');}catch{return {};}};
 const tr=(d.b?.transcript||[]).flatMap(t=>{const tools=(t.tool_calls||[]).map(x=>x.tool_name).join(',');
  // What the agent passed to our request tool (name, e-mail as heard, preview/consent) and what came back – no history.
  const calls=(t.tool_calls||[]).filter(x=>x.tool_name==='sarberki_request').map(x=>{const a=P(x.params_as_json);return `   ↳ PARAMS name=${JSON.stringify(a.name??null)} email=${JSON.stringify(a.email??null)} preview=${a.preview} consent=${a.consent} action=${a.action??''}`;});
  const res=(t.tool_results||[]).filter(x=>x.tool_name==='sarberki_request').map(x=>{const r=P(x.result_value);return `   ↳ RESULT ok=${r.ok} reply=${JSON.stringify(mask(r.reply||'')).slice(0,300)}`;});
  // 12-06: the reply tool's outcome too (error flag, latency, the server's source and the start of the reply) – a silent
  // turn shows whether the tool timed out or returned nothing.
  const rr=(t.tool_results||[]).filter(x=>x.tool_name==='sarberki_reply').map(x=>{const r=P(x.result_value);return `   ↳ REPLY err=${x.is_error===true} secs=${x.tool_latency_secs??'?'} src=${r.source??'?'} reply=${JSON.stringify(mask(String(r.reply??x.result_value??'')).slice(0,120))}`;});
  // 12-13: what the agent sent to the reply tool – how many caller messages and the last two (masked), to see a stale list.
  const ra=(t.tool_calls||[]).filter(x=>x.tool_name==='sarberki_reply').map(x=>{const a=P(x.params_as_json),m=Array.isArray(a.caller_messages)?a.caller_messages:[];return `   ↳ ARGS n=${m.length} last=${JSON.stringify(m.slice(-2).map(v=>mask(String(v)).slice(0,90)))}`;});
  return [`${t.role==='agent'?'AGENT':'HÍVÓ'}${tools?' ['+tools+']':''}: ${mask(t.message)}`,...calls,...res,...ra,...rr];});
 console.log('CALL',JSON.stringify({start:new Date((c.start_time_unix_secs||0)*1000).toISOString(),secs:c.call_duration_secs,turns:tr.length,status:c.status}));
 let lines=tr;if(FOCUS==='email'){const keep=new Set();tr.forEach((l,i)=>{if(/sarberki_request|kukac|@|e-mail|email|nevét|név|nevem/i.test(l))for(let k=Math.max(0,i-2);k<=Math.min(tr.length-1,i+3);k++)keep.add(k);});lines=tr.filter((l,i)=>keep.has(i));}
 out.push(`=== ${new Date((c.start_time_unix_secs||0)*1000).toISOString()} ${c.call_duration_secs}s\n`+lines.join('\n'));}
const sealed=seal(out.join('\n\n'));
for(let i=0;i<sealed.length;i+=8000)console.log('SEALED',i/8000,sealed.slice(i,i+8000));
