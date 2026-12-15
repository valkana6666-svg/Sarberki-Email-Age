// Scheduled (every 10 minutes). Owner 2026-12-15: an undeliverable check letter → one Pushover (shared-core
// server-check-mail-bounce). No public input; the log carries counts only.
import {runCheckMailBounce} from '../../shared-core/server-check-mail-bounce.mjs';
export default async()=>{
 const r=await runCheckMailBounce();
 console.log('check-mail-bounce '+JSON.stringify(r));
 return new Response(JSON.stringify(r),{status:200,headers:{'content-type':'application/json','cache-control':'no-store'}});
};
export const config={schedule:'*/10 * * * *'};
