// Owner 2026-12-06: the caller may say the hot tub anywhere – in the stay sentence, with the booking yes, later – and may
// correct it. One tub wish per call, the latest days count, never assumed for every day; the cabin and the tub days are
// read back; the Previo note has exactly those days. Fictional data, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceTurn,voiceFacts} from '../shared-core/voice-turn.mjs';
import {stayTubLines} from '../shared-core/voice-request.mjs';
import {callTubState} from '../shared-core/voice-tub.mjs';

const clock=()=>new Date('2026-12-06T12:06:00Z');
const offerFn=async({facts})=>({status:'AVAILABLE',text:'Jó hír: van szabad hely. Ár: 278 600 Ft.',total:278600,deposit:139300,depositPct:50,arrival:facts.arrival,cabin:facts.cabin});
const STAY='Deluxe faházat szeretnék április 14-től 18-ig, három felnőtt és két gyerek, 4 és 6 évesek';
const turn=u=>voiceTurn({utterances:u,clock,offerFn,intake:true});
const note=u=>stayTubLines(u,voiceFacts(u,{clock}).facts);
const S={arrival:'2027-04-14',departure:'2027-04-18',guests:5};

test('all in one sentence: the offer names the tub with its days; the yes keeps them; the note has those days',async()=>{
 const U=[STAY+', és dézsát csak 14-ére és 15-ére.'];
 const o=await turn(U);assert.equal(o.source,'offer');
 assert.match(o.reply,/A faház ára: .*A faház mellé dézsát is kért \(április 14\. és április 15\.\), öt főre: a dézsa díja összesen hatvan ezer forint, ezt a helyszínen kell rendezni\. Szeretné lefoglalni\?$/);
 const a=await turn([...U,'Igen, lefoglalnám.']);assert.match(a.reply,/A dézsát is felírtam \(április 14\. és április 15\.\)\. A foglaló csak a faházra vonatkozik: a dézsa díját, összesen hatvan ezer forintot, a helyszínen külön kell fizetni\. A foglaláshoz/);
 assert.deepEqual(note([...U,'Igen, lefoglalnám.']).map(l=>l.slice(11,21)),['2027.04.14','2027.04.15']);
});
test('tub with the stay but no days: never every day – the days are asked at the booking, a bare day answer is the tub',async()=>{
 const U=[STAY+', dézsával.'];
 assert.match((await turn(U)).reply,/a foglalásnál megkérdezem, melyik napokra/);
 assert.match((await turn([...U,'Igen.'])).reply,/melyik napokra szeretné a dézsát\.$/);
 const d=await turn([...U,'Igen.','Tizennegyedikére.']);assert.equal(d.source,'tub');
 assert.match(d.reply,/A faház mellé dézsafürdőt is kért: április 14\., öt főre, összesen harminc ezer forint.*mondja meg a nevét/);
 assert.equal(note([...U,'Igen.','Tizennegyedikére.']).length,1);
});
test('correction: „minden napra” → „inkább csak 14-ére és 15-ére” replaces the days, read back, note follows',async()=>{
 const U=[STAY+'.','Dézsát kérünk minden napra.','Igen, lefoglalom.','A dézsát inkább csak 14-ére és 15-ére kérjük.'];
 const r=await turn(U);assert.equal(r.source,'tub');
 assert.match(r.reply,/A faház mellé dézsafürdőt is kért: április 14\. és április 15\., öt főre, összesen hatvan ezer forint/);
 assert.equal(note(U).length,2);
});
test('state: a wrong day then the right one adds; „mégse” clears; ages are never days',()=>{
 assert.deepEqual(callTubState(['Dézsát is szeretnénk.','Tizennegyedikére és ötödikére.','Április 15-ére szeretném a dézsát.'],S).days,['2027-04-14','2027-04-15']);
 const no=callTubState(['Dézsát kérünk 15-ére.','Mégse kérünk dézsát.'],S);assert.equal(no.wished,false);assert.deepEqual(no.days,[]);
 assert.deepEqual(callTubState([STAY+', dézsát a 4 és 6 éves gyerekekkel.'],S).days,[]);
});

// Owner 2026-12-06: „X-től Y-ig” = from X for Y−X days (14-től 15-ig = 1 day); „X-ére és Y-ára” = both days – for every
// date, in digits or in words, across a month end too.
test('range vs day list, every date, digits and words, month end',()=>{
 const d=(u,a,b)=>callTubState([u],{arrival:a,departure:b,guests:4}).days;
 assert.deepEqual(d('A dézsát 9-től 10-ig kérjük.','2027-09-06','2027-09-12'),['2027-09-09']);
 assert.deepEqual(d('A dézsát 9-ére és 10-ére kérjük.','2027-09-06','2027-09-12'),['2027-09-09','2027-09-10']);
 assert.deepEqual(d('A dézsát 6-tól 9-ig kérjük.','2027-09-06','2027-09-12'),['2027-09-06','2027-09-07','2027-09-08']);
 assert.deepEqual(d('Dézsát kérünk hetedikétől kilencedikéig.','2027-09-06','2027-09-12'),['2027-09-07','2027-09-08']);
 assert.deepEqual(d('Dézsát kérünk tizennegyedikétől tizenötödikéig.','2027-04-14','2027-04-18'),['2027-04-14']);
 assert.deepEqual(d('A dézsát 31-től 2-ig kérjük.','2027-07-29','2027-08-03'),['2027-07-31','2027-08-01']);
 assert.deepEqual(d('A dézsát 31-ére és 1-jére kérjük.','2027-07-29','2027-08-03'),['2027-07-31','2027-08-01']);
});
