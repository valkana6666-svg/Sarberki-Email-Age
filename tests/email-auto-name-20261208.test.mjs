// Owner 2026-12-08: the name is read from the signature („Üdv, Nagy Péter”); without one the letter asks for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {threadMessages,planReply,missingLetter,threadValues,chatFacts,AUTO_GUEST,NAME_ASK} from '../shared-core/server-email-auto-plan.mjs';

const ACC='sarberkiprojecttest@gmail.com',T0=Date.parse('2026-12-08T09:00:00Z'),CLOCK=()=>new Date(T0+60000);
const one=text=>threadMessages({messages:[{id:'m1',threadId:'t1',internalDate:String(T0),payload:{headers:[
 {name:'From',value:AUTO_GUEST},{name:'To',value:ACC},{name:'Subject',value:'Foglalás'}],text}}]},{bodyOf:p=>p.text});
const AV=async()=>({status:'AVAILABLE',total:168300,text:'Ajánlat 168 300 Ft.'});
const draftFn=async({facts,language})=>missingLetter(facts,language);

test('the signature name reaches the booking facts',()=>{
 for(const [text,name] of [['Családi faház 2027. május 20-23.\n\nÜdvözlettel:\nNagy Péter','Nagy Péter'],['Családi faház 2027. május 20-23.\nÜdv, Nagy Péter','Nagy Péter']]){
  const f=chatFacts(threadValues(one(text).map(m=>({...m}))));
  assert.equal(f.name,name);
 }
});

test('incomplete letter without a name asks for the name with the missing items; with a name it does not',async()=>{
 const a=await planReply({msgs:one('A Családi faházat szeretnénk 2027. május 20-tól 23-ig.'),account:ACC,
  offerFn:async()=>({status:'MISSING',reason:'ADULTS'}),draftFn,clock:CLOCK});
 assert.match(a.text,/– hány felnőtt érkezik\n– az Ön nevét \(a foglaláshoz\)/);
 const b=await planReply({msgs:one('A Családi faházat szeretnénk 2027. május 20-tól 23-ig.\n\nÜdv, Nagy Péter'),account:ACC,
  offerFn:async()=>({status:'MISSING',reason:'ADULTS'}),draftFn,clock:CLOCK});
 assert.doesNotMatch(b.text,/nevét/);assert.match(b.text,/hány felnőtt/);
});

test('a complete request without a name still gets the offer, with the name asked at its end',async()=>{
 const a=await planReply({msgs:one('A Családi faházat szeretnénk 2027. május 20-tól 23-ig, 2 felnőtt.'),account:ACC,offerFn:AV,draftFn,clock:CLOCK});
 assert.equal(a.kind,'offer');assert.ok(a.text.includes(NAME_ASK.hu));
 const b=await planReply({msgs:one('A Családi faházat szeretnénk 2027. május 20-tól 23-ig, 2 felnőtt.\n\nÜdvözlettel:\nNagy Péter'),account:ACC,offerFn:AV,draftFn,clock:CLOCK});
 assert.equal(b.kind,'offer');assert.ok(!b.text.includes(NAME_ASK.hu));
});
