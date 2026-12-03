// Owner's German phone test 2026-12-02: „ich komme mit zwei Kinder … und noch eine, äh, Mann, große Mann” – the
// caller plus a companion is 2 adults; the engine counted only the children. „I + my husband/wife/partner” = 2 adults
// only when no other adult (friends, parents, mother…) is mentioned; an explicit adult number always wins.
import test from 'node:test';
import assert from 'node:assert/strict';
import {partyCountsFromText} from '../sarberki-core.mjs';
const a=t=>partyCountsFromText(t).adults;
test('caller plus spouse or partner is two adults, in four languages',()=>{
 for(const t of ['Ich komme mit meinem Mann und zwei Kindern.','Ich komme mit zwei Kindern und meinem Mann.',
  'ich, äh, komme mit, äh, zwei Kinder, eine zwei Jahre alt und eine drei Jahre alt und, äh, noch eine, äh, Mann, große Mann.',
  'Én jövök a férjemmel és két gyerekkel.','én és a feleségem, meg a két gyerek','I am coming with my husband and two kids.'])
  assert.equal(a(t),2,t);
});
test('other adults or an explicit number are not overridden',()=>{
 assert.equal(a('A feleségemmel és az anyámmal jönnék.'),null);
 assert.equal(a('Ich komme mit meiner Frau und meinen Eltern.'),null);
 assert.equal(a('3 felnőtt jön, a párommal.'),3);
 assert.equal(a('Két gyerekkel jövünk.'),null);
});
