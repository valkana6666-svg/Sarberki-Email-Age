// Owner 2026-12-23 („kamu mozgásokat kell csinálni a Supabase-en … hogy ez ne következzen be”): Supabase pauses a Free
// project after 7 days of low activity (supabase.com/pricing). The sarberki-live database has no traffic until the live
// chat is switched on, so the daily health run makes real, READ-ONLY requests to it: the Auth health endpoint and one
// database query through the public REST API with the public (publishable) key. Nothing is written – no guests,
// bookings, e-mails or other made-up data (owner and ChatGPT, #9 7982617588). The TEST project is refused here.
// A paused or unreachable project is a failure (the daily report alerts). Not configured → a heads-up, not a failure.
const TEST_REF='mojnqizbcaczstguikpv';
export async function liveDbActivity({url,key,fetchImpl=fetch,timeoutMs=20000}={}){
 if(!url||!key)return {warn:'nincs beállítva (GitHub: SARBERKI_LIVE_SUPABASE_URL változó és SARBERKI_LIVE_PUBLISHABLE_KEY titok) – az éles adatbázis nem kap napi olvasást'};
 const ref=/^https:\/\/([a-z]{20})\.supabase\.co\/?$/.exec(String(url))?.[1];
 if(!ref)throw Error('az éles adatbázis címe hibás formátumú');
 if(ref===TEST_REF)throw Error('a megadott cím a TEST adatbázisé, nem az élesé');
 const base='https://'+ref+'.supabase.co',headers={apikey:key,authorization:'Bearer '+key,accept:'application/json'};
 const get=path=>fetchImpl(base+path,{method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
 const auth=await get('/auth/v1/health');
 if(!auth.ok)throw Error(`az éles adatbázis nem válaszol (Auth HTTP ${auth.status}) – lehet, hogy szünetel; a Supabase-felületen egy kattintással visszaállítható`);
 // One real database query (read only). With the public key the row-level security returns nothing or refuses it –
 // either way the database ran the query. Any other answer (5xx, paused) is a failure.
 const db=await get('/rest/v1/sc_tenants?select=tenant_id&limit=1');
 let code='';try{code=String((await db.clone().json())?.code||'');}catch{}
 const reached=db.ok||[401,403].includes(db.status)&&/^(?:42501|PGRST\d+)$/.test(code);
 if(!reached)throw Error(`az éles adatbázis-lekérdezés nem futott le (HTTP ${db.status}${code?' '+code:''})`);
 return `elérhető, olvasó lekérdezés lefutott (${db.ok?'0 sor, csak olvasás':'jogosultság szerint elutasítva, az adatbázis válaszolt'})`;
}
