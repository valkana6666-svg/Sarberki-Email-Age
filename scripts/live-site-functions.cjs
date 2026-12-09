// Owner 2026-12-07 („Igen, kezdd el” – live profile): the live site carries ONLY the V1 functions (operator login,
// mailbox routes of booking-cases, health). Chat, phone, Previo, intake, translation and test fixtures are removed from
// the build container before Netlify bundles the functions, so they do not exist on the live site at all.
const fs=require('node:fs');
const path=require('node:path');
const LIVE_FUNCTIONS=Object.freeze(['booking-cases.mjs','operator-session.mjs','health.mjs']);
// Owner 2026-12-09 („C plusz B”): the website chat (answer, offer from the live Previo READ only, request to the daily
// view) joins only with its own switch LIVE_CHAT=on set for the live build; default off = exactly the V1 list above.
const LIVE_CHAT_FUNCTIONS=Object.freeze(['chat-assist.mjs','chat-intent.mjs','chat-offer.mjs','chat-intake.mjs']);
function liveFunctions(env){return env.LIVE_CHAT==='on'?[...LIVE_FUNCTIONS,...LIVE_CHAT_FUNCTIONS]:LIVE_FUNCTIONS;}
// The live site does not publish the public chat page; the daily view still uses three modules from that folder
// (operator-session, remote-chat-client, version-status), so only the page itself is left out.
const LIVE_STATIC_SKIP=Object.freeze(['sarberki-chatbot-project/index.html','sarberki-chatbot-project/manifest.webmanifest']);
function isLiveBuild(env){return env.SARBERKI_DEPLOYMENT==='live';}
// Removes every function file that is not on the live list; returns the removed names. Runs only inside a Netlify
// build container (NETLIFY=true), never on a developer checkout.
function pruneLiveFunctions(dir,env){
 if(!isLiveBuild(env))return [];
 if(env.NETLIFY!=='true'&&env.SARBERKI_PRUNE_TEST_DIR!==dir)throw Error('LIVE_PRUNE_OUTSIDE_NETLIFY');
 const removed=[],keep=liveFunctions(env);
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  if(entry.isFile()&&keep.includes(entry.name))continue;
  fs.rmSync(path.join(dir,entry.name),{recursive:true,force:true});removed.push(entry.name);
 }
 const missing=keep.filter(n=>!fs.existsSync(path.join(dir,n)));
 if(missing.length)throw Error('LIVE_FUNCTION_MISSING '+missing.join(','));
 return removed;
}
module.exports={LIVE_FUNCTIONS,LIVE_CHAT_FUNCTIONS,liveFunctions,LIVE_STATIC_SKIP,isLiveBuild,pruneLiveFunctions};
