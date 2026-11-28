import test from 'node:test';import assert from 'node:assert/strict';
import {ownBlock,clean} from '../scripts/previo-live-hotel-block-read.mjs';
test('guest in <supplier> is never selected',()=>assert.equal(ownBlock('<supplier><name>Vendég Elek</name><city>X</city></supplier><customer><name>Más</name></customer>'),null));
test('the block whose name is Sárberki is selected, tax id removed',()=>{const b=ownBlock('<supplier><name>Vendég</name></supplier><hotel><name>Sárberki Kft</name><vatNumber>1</vatNumber><iban>HU00</iban></hotel>');
 assert.equal(b.tag,'hotel');const c=clean(b.body);assert.match(c,/HU00/);assert.doesNotMatch(c,/vatNumber|Vendég/);});
