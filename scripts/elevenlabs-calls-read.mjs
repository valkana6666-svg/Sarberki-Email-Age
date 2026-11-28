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
const list=await j(`/v1/convai/conversations?agent_id=${AGENT}&page_size=8`);
const convs=list.b?.conversations||[];console.log('LIST',list.s,convs.length);
const out=[];
for(const c of convs){const d=await j('/v1/convai/conversations/'+c.conversation_id);
 const tr=(d.b?.transcript||[]).map(t=>{const tools=(t.tool_calls||[]).map(x=>x.tool_name).join(',');return `${t.role==='agent'?'AGENT':'HÍVÓ'}${tools?' ['+tools+']':''}: ${mask(t.message)}`;});
 console.log('CALL',JSON.stringify({start:new Date((c.start_time_unix_secs||0)*1000).toISOString(),secs:c.call_duration_secs,turns:tr.length,status:c.status}));
 out.push(`=== ${new Date((c.start_time_unix_secs||0)*1000).toISOString()} ${c.call_duration_secs}s\n`+tr.join('\n'));}
const sealed=seal(out.join('\n\n'));
for(let i=0;i<sealed.length;i+=8000)console.log('SEALED',i/8000,sealed.slice(i,i+8000));
