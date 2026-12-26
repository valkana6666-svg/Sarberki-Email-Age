// Owner 2026-12-26 call analysis: two fixes, synthetic only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SPELL_AGAIN} from '../shared-core/voice-request.mjs';
import {GUEST_FACTS} from '../business/sarberki/guest-facts.mjs';

const fact=id=>GUEST_FACTS.find(f=>f.id===id);
const asks=(f,t)=>typeof f.ask==='function'?f.ask(t):f.ask.test(t);

test('misheard „fűteni” as „szúrni” with the hot tub → firewood answer; without the tub nothing',()=>{
 for(const t of ['Hogyan tudjuk szúrni a dézsát?','Mivel szúrjuk a dézsát?','Hogyan kell begyújtani a dézsát?','Mivel melegítjük a dézsát?'])assert.ok(asks(fact('firewood'),t),t);
 for(const t of ['Szúr a szúnyog a tónál?','Mivel lehet fűteni a faházat?'])assert.equal(asks(fact('firewood'),t),false,t);
});

test('spell-again requests, also as the transcript heard them',()=>{
 for(const t of ['De tűzz el még egyszer az e-mail címet!','Elbetűzd el még egyszer!','Tűzd el!','Te betűzd be, amit az előbb elbetűztél.'])assert.match(t,SPELL_AGAIN,t);
 for(const t of ['Jól értetted.','Igen, rögzítheti.','Tűzifa van?'])assert.doesNotMatch(t,SPELL_AGAIN,t);
});

test('agent prompt: a spell-again request re-reads via the request tool, never asks the caller to spell',()=>{
 const p=readFileSync(new URL('../docs/V3-ELEVENLABS-PROMPT.md',import.meta.url),'utf8');
 assert.match(p,/azt kéri, hogy \*\*te\*\* betűzd[\s\S]{0,400}preview: true-val[\s\S]{0,120}a hívót ilyenkor ne kérd betűzésre/);
});

test('phone turn: after the tub price, „Hogyan tudjuk szúrni a dézsát?” gets the firewood answer, not the price again',async()=>{
 const {voiceTurn}=await import('../shared-core/voice-turn.mjs');
 const r=await voiceTurn({utterances:['Mennyibe kerül egy dézsa egy- egy napra?','Hogyan tudjuk szúrni a dézsát?'],clock:()=>new Date('2026-12-26T13:00:00Z')});
 assert.match(r.reply,/tűzifa/);assert.doesNotMatch(r.reply,/harminc ezer|30 000/);
});
