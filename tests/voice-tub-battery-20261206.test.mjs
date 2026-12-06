// Owner 2026-12-06: „ez általánosan így működjön … futtass le több tesztet mindenféle formában”. Only two things can be
// booked: a cabin and the hot tub – the cabin, the dates, the guests and the tub days must be right in every form and order.
// Generated phone booking calls: cabin + dates + guests + hot tub in many forms and orders. Checks the final facts, the tub
// days (state, read-back, Previo note). Fictional, local, no network.
import {voiceTurn,voiceFacts} from '../shared-core/voice-turn.mjs';
import {stayTubLines,stayUtterances} from '../shared-core/voice-request.mjs';
import {speakable} from '../shared-core/voice-turn.mjs';
import {isTubTurn} from '../shared-core/voice-tub.mjs';
import {callTubState} from '../shared-core/voice-tub.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const N=250,SEED=20261206;
let seed=SEED;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};const pick=a=>a[Math.floor(rnd()*a.length)];const int=(a,b)=>a+Math.floor(rnd()*(b-a+1));
const MON=['január','február','március','április','május','június','július','augusztus','szeptember','október','november','december'];
const ORD={1:'elsej',2:'második',3:'harmadik',4:'negyedik',5:'ötödik',6:'hatodik',7:'hetedik',8:'nyolcadik',9:'kilencedik',10:'tizedik',20:'huszadik',30:'harmincadik'};
const U={1:'egyedik',2:'kettedik',3:'harmadik',4:'negyedik',5:'ötödik',6:'hatodik',7:'hetedik',8:'nyolcadik',9:'kilencedik'};
const word=d=>d<=10||d===20||d===30?ORD[d]:(d<20?'tizen':d<30?'huszon':'harminc')+U[d%10];
const back=w=>/(?:adik|odik|elsej)$/.test(w)?'a':'e';// harmadik→a, negyedik→e (elsej special)
const wForm=(d,k)=>{const w=word(d);if(w==='elsej')return {re:'elsejére',tol:'elsejétől',ig:'elsejéig'}[k];const v=/[ao]dik$/.test(w)?'á':'é';return w+{re:v+'ra',tol:v+'tól',ig:v+'ig'}[k].replace(/^é(ra|tól)$/,m=>m).replace('éra','ére').replace('étól','étől');};
const dForm=(d,k)=>{const w=word(d),v=/[ao]dik$/.test(w)?'á':'é';if(d===1)return {re:'1-jére',tol:'1-jétől',ig:'1-jéig'}[k];return d+'-'+{re:v==='á'?'ára':'ére',tol:v==='á'?'ától':'étől',ig:v==='á'?'áig':'éig'}[k];};
const iso=(y,m,d)=>`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const addDays=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const CABINS=[{say:'Deluxe faházat',label:'Deluxe',max:6},{say:'családi faházat',label:'Családi',max:8},{say:'VIP apartmant',label:'VIP',max:7},{say:'különálló kétfős faházat',label:'small',max:2}];
const NUMW={1:'egy',2:'két',3:'három',4:'négy',5:'öt',6:'hat'};
const offerFn=async({facts})=>({status:'AVAILABLE',text:'Jó hír: van szabad hely. Ár: 200 000 Ft.',total:200000,deposit:100000,depositPct:50,arrival:facts.arrival,cabin:facts.cabin});
const clock=()=>new Date('2026-12-06T12:00:00Z');
test('generated phone bookings: cabin, dates, guests and hot tub days right in every form and order (250 calls)',async()=>{
const fails={};let n=0;
const fail=(kind,info)=>{(fails[kind]??=[]).push(info);};
for(let k=0;k<N;k++){
 const cabin=pick(CABINS),adults=cabin.max===2?2:int(2,4),children=int(0,Math.min(2,cabin.max-adults)),ages=Array.from({length:children},()=>int(3,12));
 const m=rnd()<0.1?12:int(3,10),nights=int(2,6),startDay=int(1,28-0);let arrival=iso(2027,m,startDay);if(rnd()<0.2)arrival=iso(2027,m,int(26,30>[0,31,28,31,30,31,30,31,31,30,31,30,31][m]?28:30));
 const departure=addDays(arrival,nights);if(departure.slice(0,4)!==arrival.slice(0,4)&&rnd()<0.5){}const nightsList=Array.from({length:nights},(_,i)=>addDays(arrival,i));
 const ad=+arrival.slice(8),am=+arrival.slice(5,7),dd=+departure.slice(8),dm=+departure.slice(5,7);
 const yr=am===12?'2027. ':'';const stayPhrase=yr+(am===dm?`${MON[am-1]} ${dForm(ad,'tol')} ${dForm(dd,'ig')}`:`${MON[am-1]} ${dForm(ad,'tol')} ${MON[dm-1]} ${dForm(dd,'ig')}`);
 const guests=`${NUMW[adults]} felnőtt`+(children?`, ${NUMW[children]} gyerek, ${ages.join(' és ')} évesek`:'')+(children?'':', gyerek nélkül');
 // tub plan
 const form=pick(['none','list','listw','range','rangew','all','single','singlew']);
 let tubDays=[],tubText='';
 if(form!=='none'){
  if(form==='all'){tubDays=nightsList;tubText='minden napra';}
  else if(form==='single'||form==='singlew'){const d=pick(nightsList);tubDays=[d];tubText=form==='single'?dForm(+d.slice(8),'re'):wForm(+d.slice(8),'re');}
  else if(form==='list'||form==='listw'){const a=int(0,nights-1);let b=int(0,nights-1);if(b===a)b=(a+1)%nights;const ds=[nightsList[a],nightsList[b]].sort();tubDays=ds;
   const f=form==='list'?dForm:wForm;tubText=`${f(+ds[0].slice(8),'re')} és ${f(+ds[1].slice(8),'re')}`;}
  else{const a=int(0,nights-1),b=int(a+1,nights);const ds=nightsList.slice(a,b);tubDays=ds;const end=addDays(arrival,b);
   const f=form==='range'?dForm:wForm;tubText=`${f(+nightsList[a].slice(8),'tol')} ${f(+end.slice(8),'ig')}`;}
 }
 const order=form==='none'?pick(['none','refuse']):pick(['inStay','withYes','afterOffer','afterYes','askedAfterYes','correction','wrongThenFix','check','persons']);
 const utt=[];const stayS=`${cabin.say} szeretnénk ${stayPhrase}, ${guests}`;
 let correctionFrom=null;
 if(order==='inStay')utt.push(`${stayS}, és dézsát is kérünk ${tubText}.`);else utt.push(stayS+'.');
 if(order==='afterOffer')utt.push(`Dézsát is kérünk ${tubText}.`);
 if(order==='withYes')utt.push(`Igen, szeretném lefoglalni, és dézsát is ${tubText}.`);else if(order==='askedAfterYes')utt.push('Igen, szeretném lefoglalni, és dézsa is érdekelne.');else utt.push('Igen, szeretném lefoglalni.');
 if(order==='afterYes')utt.push(`Dézsát is szeretnénk ${tubText}.`);
 if(order==='askedAfterYes')utt.push(`A dézsát ${tubText} kérjük.`);
 if(order==='wrongThenFix'){const bad=((+departure.slice(8))+int(2,8))%28+1;const inStayDay=nightsList.some(x=>+x.slice(8)===bad);if(!inStayDay){utt.push('Dézsát is szeretnénk.');utt.push(dForm(bad,'re')+'.');utt.push(`A dézsát ${tubText} kérjük.`);}else{utt.push(`Dézsát is szeretnénk ${tubText}.`);}}
 if(order==='check'){utt.push(`Dézsát is szeretnénk ${tubText}.`);utt.push('Nagy Teszt vagyok.');utt.push('A dézsát is rögzítette?');}
 if(order==='persons'){utt.push(`Dézsát is szeretnénk ${tubText}, ${NUMW[Math.min(adults+children,6)]} főre, 18 órától.`);}
 if(order==='refuse'){utt.push('Dézsát is kérünk minden napra.');utt.push('Mégse kérünk dézsát.');}
 if(order==='correction'){utt.push('Dézsát is kérünk minden napra.');utt.push(`A dézsát inkább csak ${tubText} kérjük.`);correctionFrom='all';}
 n++;
 const id=`#${k} ${cabin.label} ${arrival}→${departure} ${adults}+${children} tub=${form}/${order}`;
 try{
  const stayU=stayUtterances(utt.filter((u,i)=>!isTubTurn(utt,i)));const facts=voiceFacts(stayU.length?stayU:utt,{clock}).facts;
  if(!facts){fail('facts-null',id+' | '+utt.join(' / '));continue;}
  const exp={arrival,departure,adults,children};
  for(const [kk,v] of Object.entries(exp))if(facts[kk]!==v){fail('facts-'+kk,id+` got ${facts[kk]} | `+utt.join(' / '));}
  if(String(facts.cabin||'').toLowerCase()!==cabin.label.toLowerCase()&&!(cabin.label==='Családi'&&/csal|family/i.test(facts.cabin))&&!(cabin.label==='VIP'&&/vip/i.test(facts.cabin)))fail('facts-cabin',id+` got ${facts.cabin}`);
  const st=callTubState(utt,{arrival,departure,guests:adults+children});
  if(form==='none'){if(st.wished)fail('tub-phantom',id+' | '+utt.join(' / '));}
  else{if(!st.wished)fail('tub-missed',id+' | '+utt.join(' / '));
   else if(JSON.stringify(st.days)!==JSON.stringify(tubDays))fail('tub-days',id+` exp ${tubDays} got ${st.days} | `+utt.at(-1));}
  if(order==='persons'&&st.hour!==18)fail('tub-hour',id+` got ${st.hour} | `+utt.at(-1));
  const lines=stayTubLines(utt,facts),noteDays=lines.map(l=>l.slice(11,21).replaceAll('.','-')).filter(x=>/^\d{4}-/.test(x));
  if(form!=='none'&&JSON.stringify(noteDays)!==JSON.stringify(tubDays))fail('note-days',id+` exp ${tubDays} note ${JSON.stringify(lines)}`);
  // turns: every turn must keep the stay; never ask the stay again; the last reply names the tub days when in booking
  for(let i=1;i<=utt.length;i++){const r=await voiceTurn({utterances:utt.slice(0,i),clock,offerFn,intake:true});
   if(/érkezés és távozás dátumát|melyik év|hány főre szeretné|keresnek szállást/i.test(r.reply)&&i>1&&!/^Nagy Teszt/.test(utt[i-1]))fail('restart',id+` turn ${i} [${r.source}] ${r.reply.slice(0,120)} | ${utt[i-1]}`);
   if(i===utt.length&&order==='check'&&!/már megadta|e-mail-címét is|^Igen, a dézsát felírtam/.test(r.reply))fail('check',id+` [${r.source}] ${r.reply.slice(0,200)}`);
   if(i===utt.length&&form!=='none'&&!['afterOffer','check','persons'].includes(order)){
    const said=tubDays.map(d=>speakable(`${MON[+d.slice(5,7)-1]} ${+d.slice(8)}.`,200,'hu').replace(/\.$/,''));
    const allOk=tubDays.length===nights&&nights>2&&/teljes tartózkodás minden napjára/.test(r.reply);
    if(!allOk&&!said.every(x=>r.reply.includes(x)))fail('readback',id+` [${r.source}] exp ${said.join(',')} :: ${r.reply.slice(0,260)} | ${utt.at(-1)}`);
   }}
 }catch(e){fail('crash',id+' '+e.message);}
}
assert.equal(n,N);assert.deepEqual(Object.fromEntries(Object.entries(fails).map(([k,v])=>[k,v.slice(0,3)])),{});
});
