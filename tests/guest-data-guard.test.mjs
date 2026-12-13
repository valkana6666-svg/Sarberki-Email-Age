// Owner 2026-12-02: „Oda kell figyelni, a GitHubon ne kerüljenek föl vendégadatok, ez a lényeg igazából.”
// Guard over every tracked file (this runs with `npm test`, which every agent runs before a push, and in CI): no
// guest-like personal e-mail address, no real-looking Hungarian phone number and no real-looking bank account /
// IBAN may be committed. Fictional test data uses reserved domains (.invalid, .test, example.*) or the listed
// fictional numbers. Known, owner-approved addresses are allow-listed by a one-way hash only (no address here).
// A hit is a FAIL: remove the data (and rewrite history if it was pushed), never extend the list for real guest data.
import test from 'node:test';
import assert from 'node:assert/strict';

import {readFileSync} from 'node:fs';
import {findGuestData,trackedTextFiles} from '../scripts/guest-data-scan.mjs';

test('the guard recognises guest-like data and lets fictional data through',()=>{
 assert.deepEqual(findGuestData('Vendég: kiss.janos.minta1987@gmail.com, +36 30 912 3456, HU42 1177 3016 1111 1018 0000 0000, 11773016-11111018'),
  ['e-mail ki***@gmail.com','telefon +36 30 ***56','IBAN HU** ***','bankszámla ********-***']);
 assert.deepEqual(findGuestData('guest@example.invalid, sarberkito@gmail.com, +36 30 000 0000, +36 30 555 1234, HU00 0000 0000 0000 0000 0000 0000, run 40630616874'),[]);
});
test('no guest data in any tracked file',()=>{
 const bad=[];
 for(const f of trackedTextFiles()){let t;try{t=readFileSync(f,'utf8');}catch{continue;}
  if(f==='tests/guest-data-guard.test.mjs')t=t.replace(/findGuestData\('Vendég:[^)]*\)/,'');
  for(const h of findGuestData(t))bad.push(f+': '+h);}
 assert.deepEqual(bad,[],'Guest-like personal data in the repository – remove it (AGENTS.md: no real guest data on GitHub).');
});
