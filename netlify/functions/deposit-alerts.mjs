// Scheduled (hourly). Owner 2026-11-24: Pushover to the owner's phone 48 hours before a deposit deadline and when it
// has passed without the deposit marked. Off unless DEPOSIT_ALERTS=test-only, the existing Pushover switch
// (INTAKE_NOTIFY=pushover) and the TEST project. Reads with the existing intake account through the narrow
// sc_deposit_watch function (sc_deposit_alerts before it is installed). Owner 2026-12-03: a deposit found in the
// Previo TEST skips the alert and is told once (sc_deposit_notice). No public input; no guest data in the log.
import {createSupabaseTransport} from '../../shared-core/supabase-case-repository.mjs';
import {depositAlerts,depositArrivedText,ARRIVED_STATES} from '../../shared-core/server-deposit-alerts.mjs';
import {previoCaseLink} from '../../shared-core/server-previo-finance.mjs';
import {notifyPushover} from '../../shared-core/operator-notify.mjs';

const TEST_PROJECT='https://mojnqizbcaczstguikpv.supabase.co',TENANT='sarberki-test';

export async function runDepositAlerts({env=process.env,fetchImpl=globalThis.fetch,now=()=>Date.now(),notify=notifyPushover,caseLink=previoCaseLink}={}){
 if(env.DEPOSIT_ALERTS!=='test-only'||env.INTAKE_NOTIFY!=='pushover'||env.SUPABASE_URL!==TEST_PROJECT)return {status:'off'};
 let token;
 try{
  const r=await fetchImpl(TEST_PROJECT+'/auth/v1/token?grant_type=password',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
   headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:env.INTAKE_ACCOUNT_EMAIL,password:env.INTAKE_ACCOUNT_PASSWORD})});
  if(!r.ok)return {status:'auth_failed'};
  token=(await r.json())?.access_token;
 }catch{return {status:'auth_failed'};}
 if(typeof token!=='string'||!token)return {status:'auth_failed'};
 let rows,watch=false,transport;
 try{transport=createSupabaseTransport({url:TEST_PROJECT+'/',publishableKey:env.SUPABASE_PUBLISHABLE_KEY,token,fetchImpl});}catch{return {status:'read_failed'};}
 // Owner 2026-12-03: deposit-watch (bookings + Previo reference + deposit + told-once flag); before it is installed,
 // or if it fails, the original alert-only read.
 try{rows=await transport('/rest/v1/rpc/sc_deposit_watch',{method:'POST',body:{p_tenant:TENANT}});watch=Array.isArray(rows);}catch{watch=false;}
 if(!watch){try{rows=await transport('/rest/v1/rpc/sc_deposit_alerts',{method:'POST',body:{p_tenant:TENANT}});}catch{return {status:'read_failed'};}}
 const list=Array.isArray(rows)?rows:[];
 // Previo TEST, exact link (payment → advance document → our room reservation), read-only; any doubt = not arrived.
 const arrived=new Map();let previoChecked=0;
 if(watch){
  for(const r of list){
   const ref=/^V2-(\d{1,12})$/.exec(String(r?.reference||''));if(!ref)continue;
   let link=null;try{link=await caseLink(env,fetchImpl,{resId:Number(ref[1]),deposit:Number.isSafeInteger(r.deposit)?r.deposit:null,now});}catch{link=null;}
   if(link)previoChecked++;
   if(ARRIVED_STATES.has(link?.state))arrived.set(String(r.caseId),link);
  }
 }
 const alerts=depositAlerts(list.filter(r=>!arrived.has(String(r?.caseId))),now());
 let sent=0,arrivedSent=0;
 for(const a of alerts){if(await notify(env,fetchImpl,a.text,{caseId:a.caseId,view:'finance'}))sent++;}
 for(const r of list){
  const link=arrived.get(String(r?.caseId));if(!link||r.noticed===true)continue;
  const text=depositArrivedText(r,link);if(!text)continue;
  // Told once: the notice row is written first; only its first insert sends.
  let first=false;try{first=await transport('/rest/v1/rpc/sc_deposit_notice',{method:'POST',body:{p_tenant:TENANT,p_case:String(r.caseId)}})===true;}catch{first=false;}
  if(first&&await notify(env,fetchImpl,text,{caseId:String(r.caseId),view:'finance'}))arrivedSent++;
 }
 return {status:'ran',checked:list.length,alerts:alerts.length,sent,...(watch?{previoChecked,arrived:arrived.size,arrivedSent}:{})};
}

export default async()=>{
 const r=await runDepositAlerts();
 console.log('deposit-alerts',JSON.stringify(r));
 return new Response(JSON.stringify(r),{status:200,headers:{'content-type':'application/json','cache-control':'no-store'}});
};
export const config={schedule:'7 * * * *'};
