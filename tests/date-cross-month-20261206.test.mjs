// Owner's phone battery 2026-12-06: a stay across a month end („október 29-től november 3-ig”) gave no dates at all (the
// second month name was dropped → departure 10-03). Shared parser: chat, e-mail and phone. Fictional, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeInquiryInput} from '../intake-normalize.mjs';
const NOW=new Date('2026-12-06T12:00:00Z');
const d=t=>normalizeInquiryInput({sourceChannel:'web_form',rawText:t,now:NOW}).normalized.dates;
const pair=t=>{const x=d(t);return x&&[x.arrival,x.departure];};
test('month end and year end ranges in Hungarian',()=>{
 assert.deepEqual(pair('október 29-től november 3-ig'),['2027-10-29','2027-11-03']);
 assert.deepEqual(pair('április 27-étől május 1-jéig'),['2027-04-27','2027-05-01']);
 assert.deepEqual(pair('október 30-ától november 1-jéig, két felnőtt'),['2027-10-30','2027-11-01']);
 assert.deepEqual(pair('december 30-tól január 2-ig'),['2026-12-30','2027-01-02']);
 assert.deepEqual(pair('2027. december 30-ától 2028. január 2-áig'),['2027-12-30','2028-01-02']);
 assert.deepEqual(pair('október 29. és november 3. között'),['2027-10-29','2027-11-03']);
});
test('same-month ranges unchanged',()=>{
 assert.deepEqual(pair('április 14-től 18-ig'),['2027-04-14','2027-04-18']);
 assert.deepEqual(pair('október 29-től 31-ig'),['2027-10-29','2027-10-31']);
 assert.deepEqual(pair('július 10. és 13. között'),['2027-07-10','2027-07-13']);
 assert.deepEqual(pair('2027. április 14-től 18-ig'),['2027-04-14','2027-04-18']);
});
