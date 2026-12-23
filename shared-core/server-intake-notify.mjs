// Server-only (moved from netlify/functions/intake.mjs, owner 2026-12-09).
// V3-4: one Pushover note to the operator for a new phone/chat request. OFF unless INTAKE_NOTIFY=pushover (AGENTS:
// automatic Pushover only with the owner's explicit permission). No personal data in the note; best effort only.
// Owner 2026-12-03: the link opens THIS request in the daily view (?case=tm-…), no searching.
export async function notifyOperator(env,fetchImpl,channel,extra='',caseId=null,site={origin:'https://leafy-chimera-2403e5.netlify.app',notifyTitle:'Sárberki TEST'}){
 if(env.INTAKE_NOTIFY!=='pushover')return false;
 const token=env.PUSHOVER_API_TOKEN?.trim(),user=env.PUSHOVER_USER_KEY?.trim();
 if(!token||!user)return false;
 const message=({phone:'Új telefonos foglalási igény érkezett a napi kezelőbe.',email:'Új e-mailes foglalási igény (automatikus TEST-lánc) érkezett a napi kezelőbe.',
  // Owner 2026-12-23: a date change / booking change request also alerts (no guest data; the link opens the booking).
  'chat-modification':'Foglalásmódosítási kérelem (chat) érkezett a napi kezelőbe.','phone-modification':'Foglalásmódosítási kérelem (telefon) érkezett a napi kezelőbe.'}[channel]||'Új chates foglalási igény érkezett a napi kezelőbe.')+(extra?' '+extra:'');
 try{
  const r=await fetchImpl('https://api.pushover.net/1/messages.json',{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
   headers:{'Content-Type':'application/json'},body:JSON.stringify({token,user,title:site.notifyTitle,message,url:site.origin+'/napi-kezelo/'+(/^tm-[a-f0-9]{12,32}$/.test(String(caseId||''))?'?case='+caseId:''),url_title:'Napi kezelő'})});
  return r.ok;
 }catch{return false;}
}
