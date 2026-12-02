// Owner 2026-12-02: „Oda kell figyelni, a GitHubon ne kerüljenek föl vendégadatok, ez a lényeg igazából.”
// Guard over every tracked file (this runs with `npm test`, which every agent runs before a push, and in CI): no
// guest-like personal e-mail address, no real-looking Hungarian phone number and no real-looking bank account /
// IBAN may be committed. Fictional test data uses reserved domains (.invalid, .test, example.*) or the listed
// fictional numbers. Known, owner-approved addresses are allow-listed by a one-way hash only (no address here).
// A hit is a FAIL: remove the data (and rewrite history if it was pushed), never extend the list for real guest data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';

// Consumer mail providers (where a guest's own address lives). Company / reserved domains are not personal mailboxes.
const CONSUMER=/@(?:gmail|googlemail|freemail|citromail|t-online|yahoo|hotmail|outlook|live|icloud|gmx|web|upcmail|vipmail|indamail|proton|protonmail|aol|mail)\.(?:com|hu|de|at|net|org|si|sk|cz|it|fr|me|ch|co\.uk)$/i; // exact provider domain (not mail.previo.app, not …example.test)
// sha256 (first 16 hex) of the allowed addresses: the TEST mailbox pair, the owner's own test address and its typo
// variant, and the fictional addresses of the spoken-e-mail tests (ime, janez.novak, kovacs.anna, name, nev, other,
// pelda6666, someone, max.muster@web.de).
const ALLOWED=new Set(['cde97b4de1514233','8dd683f8552ffb71','64dc9636a7544e79','a2153a155c4b7a5b','90d699867dd80fb4','18ae18f264c29442',
 'fd7e793422a215ef','eb52787d3f1db336','df9bc6f355ebc35a','fa5fbf8a030b1e76','90553f3e8e46ec3a','3fba7677cec96d5e','364636732167b319']);
// Fictional subscriber numbers used in tests (last 7 digits); 6407621 is the property's own public number.
const FICTIONAL_PHONE=/^(?:000\d{4}|555\d{4}|111\d{4}|222\d{4}|444\d{4}|1234567|7654321|6407621|(\d)\1\1(\d)\2\2\2)$/; // + repeated digits (666 7777)
const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,16);

function trackedTextFiles(){
 const out=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
 return out.filter(f=>{try{const s=statSync(f);return s.isFile()&&s.size<3_000_000&&!/\.(?:png|jpe?g|gif|webp|ico|pdf|zip|woff2?|ttf|mp3|mp4|wasm)$/i.test(f);}catch{return false;}});
}
export function findGuestData(text){
 const hits=[];
 for(const m of text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)){
  const a=m[0].toLowerCase();if(CONSUMER.test(a)&&!ALLOWED.has(hash(a)))hits.push('e-mail '+a.replace(/^(..)[^@]*/,'$1***'));
 }
 for(const m of text.matchAll(/(?<![\d/.])(?:\+36|06)[ -]?(20|30|31|50|70)[ -]?(\d{3})[ -]?(\d{4})(?![\d])/g)){
  const sub=m[2]+m[3];if(!FICTIONAL_PHONE.test(sub))hits.push('telefon +36 '+m[1]+' ***'+sub.slice(-2));
 }
 for(const m of text.matchAll(/HU\d{2}(?:[ ]?\d{4}){6}/g))if(/[1-9]/.test(m[0].slice(4)))hits.push('IBAN HU** ***');
 for(const m of text.matchAll(/(?<![\d-])\d{8}-\d{8}(?:-\d{8})?(?![\d-])/g))if(/[1-9]/.test(m[0]))hits.push('bankszámla ********-***');
 return hits;
}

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
