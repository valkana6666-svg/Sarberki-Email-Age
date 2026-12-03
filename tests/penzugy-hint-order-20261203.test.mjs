// Owner screenshots 2026-12-03: open cases with a Previo number get their "💰 Previo" line first; old cases without a
// number no longer use up the slots. At most 40 hint requests per load.
import test from 'node:test';
import assert from 'node:assert/strict';
import {hintOrder} from '../napi-kezelo/penzugy-view.mjs';
const row=(id,group,reference,kind='test-mailbox')=>({group,row:{caseId:id,kind,summary:{finance:{reference}}}});
test('V2-linked open cases first, then the rest; Previo-only rows and closed groups never asked',()=>{
 const list=[...Array.from({length:14},(_,i)=>row('demo'+i,'overdue','DEMO-'+i)),row('a','waiting','V2-118814467'),row('b','soon','V2-118814503'),
  row('p','waiting','V2-1','previo'),row('c','done','V2-2'),row('d','waiting',undefined)];
 const ids=hintOrder(list).map(x=>x.row.caseId);
 assert.deepEqual(ids.slice(0,2),['a','b']);
 assert.equal(ids.length,17);assert.ok(!ids.includes('p')&&!ids.includes('c'));assert.equal(ids.at(-1),'d');
});
test('at most 40 requests',()=>{
 assert.equal(hintOrder(Array.from({length:60},(_,i)=>row('x'+i,'waiting','V2-'+(i+1)))).length,40);
});
