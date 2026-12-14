// Owner 2026-12-13 („jöhet a chat gyakori kérdéseinek átnézése”): what the chat page did wrong in the 140-question run.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatInquirySession,assistWanted} from '../sarberki-chatbot-project/chat-session.mjs';
import {languageFromText} from '../sarberki-core.mjs';
const ask=q=>{const s=createChatInquirySession();const r=s.reply(q,{question:true});return {s,r,model:assistWanted(q,r)};};

test('a Hungarian question with ö/ü only ("között", "különbség") stays Hungarian',()=>{
 assert.equal(languageFromText('Mi a különbség a normál és a rekord tó között?'),'hu');
 assert.equal(ask('Mi a különbség a normál és a rekord tó között?').s.language,'hu');
 assert.equal(languageFromText('Gibt es einen Spielplatz für Kinder?'),'de');
});
test('a fish size question is not the cabin capacity list',()=>{
 for(const q of ['Mekkora a minimális méret a pontynál?','Mennyi a gyerek napijegy a normál tóra és mekkora a minimum méret a csukánál?']){
  const {r,model}=ask(q);assert.notEqual(r.response?.intent,'capacity',q);assert.doesNotMatch(r.text,/Férőhelyek/,q);assert.equal(model,true,q);}
 assert.equal(ask('Mekkora a Deluxe ház?').r.response?.intent,'capacity');
});
test('two questions in one message and a late arrival go to the model as well',()=>{
 for(const q of ['Hozhatunk kutyát, és mennyibe kerül a dézsa?','Mikor kell kijelentkezni és mennyi az idegenforgalmi adó?','Késő este is érkezhetünk?','Mi van, ha később érkezünk?','Can we check out late?'])
  assert.equal(ask(q).model,true,q);
 for(const q of ['Hozhatunk kutyát?','Mikor lehet érkezni?','Mennyi az előleg?','Van wifi?'])assert.equal(ask(q).model,false,q);
});
test('a stay message is never sent to the model',()=>{
 const s=createChatInquirySession();const r=s.reply('Deluxe faházat szeretnénk 2027.06.10.-től 2027.06.13.-ig, 2 felnőtt és mennyi lesz?');
 assert.ok(r.decision);assert.equal(assistWanted('x és mennyi',r),false);
});
test('owner facts 12-13: free entry to the lake grounds; a booking date change only through the staff',async()=>{
 const {chatAssistKnowledge}=await import('../shared-core/chat-assist.mjs');const k=chatAssistKnowledge();
 assert.match(k,/nincs belépődíj[^\n]*ingyenesen bejöhet, akár csak sétálni/);
 assert.match(k,/foglalás dátumát csak munkatársainkon keresztül lehet módosítani/);
});
test('owner fact 12-13: arriving after 2 a.m. is possible when announced in advance',async()=>{
 const {chatAssistKnowledge}=await import('../shared-core/chat-assist.mjs');
 assert.match(chatAssistKnowledge(),/éjjel 2:00 után is lehet érkezni \(például hajnali 3-kor is\), ha a vendég ezt előre jelzi/);
});
