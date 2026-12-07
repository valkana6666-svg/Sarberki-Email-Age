// Scheduled (every 5 minutes). Owner 2026-12-07 (PERM-20261207-EMAIL-AUTO): the automatic e-mail TEST chain – the
// owner's own Gmail thread with the test mailbox is answered without a human click (missing data / offer / 48-hour
// Previo 73521 TEST option after acceptance). OFF unless EMAIL_AUTO=test-only; stop in one step by removing it.
// No public input; the log carries thread ids, kinds and fixed codes only (no letter text, no guest data).
import {runEmailAuto} from '../../shared-core/server-email-auto.mjs';
import {chatOfferCapacity} from './chat-offer.mjs';
import {intakeAccountToken} from './chat-intake.mjs';
import {notifyOperator} from './intake.mjs';

export default async()=>{
 const env=process.env;
 const r=await runEmailAuto({env,fetchImpl:fetch,capacityFn:chatOfferCapacity(env,fetch),intakeToken:intakeAccountToken,notify:notifyOperator,log:line=>console.log(line)});
 console.log('email-auto '+JSON.stringify(r));
 return new Response(JSON.stringify({status:r.status}),{status:200,headers:{'content-type':'application/json','cache-control':'no-store'}});
};
export const config={schedule:'*/5 * * * *'};
