// READ-ONLY (Claude, owner 2026-12-02 „A 30 perces belépést ellenőrizd le … kiléptem belőle, és újra vissza kellett
// lépni”): does the daily-view sign-in end before 30 minutes of inactivity? The approver test account signs in on the
// TEST site; only the operator-session endpoint is called (GET restore, POST login/logout). No case, no guest data.
// Checks: (1) three parallel restores with the same cookie (page return + tap), (2) a lost restore response (the page
// was put in the background before the new cookie arrived) – the old cookie is sent again after 3 s and after 15 s,
// then the newest cookie, (3) 25 minutes idle → still signed in; 31 more minutes → signed out (SESSION_IDLE).
// Credentials only from the environment, never printed; cookies are never printed.
import {chromium} from 'playwright';
const ORIGIN='https://leafy-chimera-2403e5.netlify.app',SESSION='/.netlify/functions/operator-session',NAME='__Host-sarberki-operator';
const email=process.env.SARBERKI_TEST_APPROVER_EMAIL,password=process.env.SARBERKI_TEST_APPROVER_PASSWORD;
if(!email||!password){console.log('MISSING_ENV');process.exit(2);}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const IDLE_OK_MIN=Number(process.env.IDLE_OK_MIN||25),IDLE_OUT_MIN=Number(process.env.IDLE_OUT_MIN||31);
const browser=await chromium.launch();
const results=[];const note=(step,value,expect)=>{const ok=expect===undefined?null:value===expect;results.push({step,value,expect,ok});console.log(new Date().toISOString().slice(11,19),step,value,expect===undefined?'':ok?'PASS':'FAIL (expected '+expect+')');};
async function newSession(){
 const context=await browser.newContext({serviceWorkers:'block'});
 await context.route('**/*',route=>{const u=new URL(route.request().url());return u.origin===ORIGIN&&(u.pathname===SESSION||!u.pathname.startsWith('/.netlify/'))?route.continue():route.abort();});
 const page=await context.newPage();await page.goto(ORIGIN+'/napi-kezelo/',{waitUntil:'domcontentloaded'});
 const call=(method='GET',body,csrf)=>page.evaluate(async([path,method,body,csrf])=>{
  const r=await fetch(path,{method,cache:'no-store',headers:{'Content-Type':'application/json','X-Sarberki-Operator':'1',...(csrf?{'X-CSRF-Token':csrf}:{})},...(body?{body:JSON.stringify(body)}:{})});
  let j=null;try{j=await r.json();}catch{}return {status:r.status,category:j?.diagnostic?.category||null,csrf:j?.csrfToken||null};},[SESSION,method,body,csrf]);
 const cookie=async()=>(await context.cookies(ORIGIN)).find(c=>c.name===NAME)||null;
 const setCookie=async c=>{await context.clearCookies();await context.addCookies([c]);};
 const login=await call('POST',{action:'login',email,password});
 const restore=async()=>{const r=await call();return r.status+(r.category?' '+r.category:'');};
 const logout=async()=>{const s=await call();if(s.csrf)await call('POST',{action:'logout'},s.csrf);await context.close();};
 return {login:login.status,call,restore,cookie,setCookie,logout};
}
try{
 // (1)+(2) rotation
 const a=await newSession();note('A login',a.login,200);note('A restore',await a.restore(),'200');
 const par=await a.restore().then(()=>Promise.all([a.call(),a.call(),a.call()]));note('A 3 parallel restores',par.map(r=>r.status).join(','),'200,200,200');
 note('A restore after parallel',await a.restore(),'200');
 for(const wait of [3,15]){
  const old=await a.cookie();note(`A restore (response will be "lost")`,await a.restore(),'200');const newest=await a.cookie();
  await sleep(wait*1000);await a.setCookie(old);note(`A old cookie again after ${wait}s`,await a.restore());
  await a.setCookie(newest);note(`A newest cookie after that (${wait}s case)`,await a.restore(),'200');
 }
 await a.logout();
 // (3) idle
 const b=await newSession();note('B login',b.login,200);note('B restore',await b.restore(),'200');
 await sleep(IDLE_OK_MIN*60000);note(`B after ${IDLE_OK_MIN} min idle`,await b.restore(),'200');
 await sleep(IDLE_OUT_MIN*60000);note(`B after ${IDLE_OUT_MIN} more min idle`,await b.restore(),'401 SESSION_IDLE');
 await b.logout();
}finally{await browser.close();}
const fails=results.filter(r=>r.ok===false).length;console.log('RESULT',fails?'FAIL '+fails:'PASS');process.exit(fails?1:0);
