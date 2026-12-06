// Owner 2026-12-06: after a cancelled option the staff look back – the stored chat log reaches the daily view too
// (it was saved since 12-02, but only the phone log was passed on). Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {testMailboxView} from '../netlify/functions/booking-cases.mjs';

const rec=provider=>({tenantId:'sarberki-test',caseId:'tm-'+'ab'.repeat(8),revision:1,data:{sender:'intake:'+provider,testMailbox:{scope:'intake-source-v1',channel:provider},
 sourceReceipt:{provider,external_id:'x',received_at:'2026-12-06T10:44:00Z'},state:{approval:'pending',values:{name:'Teszt Kovács Anna',phone:'+36 30 000 0000',email:'sarberkito@gmail.com'}},
 messages:[{text:'összefoglaló',received_at:'2026-12-06T10:44:00Z'}],drafts:[{text:'tervezet'}],
 callTranscript:{updatedAt:'2026-12-06T10:44:00Z',lines:[{role:'agent',text:'Üdvözöljük!'},{role:'caller',text:'A Deluxe érdekelne.'}]}}});
for(const p of ['chat','phone'])test(`${p}: the whole conversation and the contact reach the daily view`,()=>{
 const v=testMailboxView(rec(p),{tenants:{'sarberki-test':['read']}});
 assert.equal(v.channel,p);assert.deepEqual(v.callTranscript.lines.map(l=>l.role),['agent','caller']);
 assert.equal(v.values.phone,'+36 30 000 0000');assert.equal(v.values.email,'sarberkito@gmail.com');
});
test('an e-mail case has no separate log (its letters are the messages)',()=>{
 const r=rec('chat');r.data.sourceReceipt.provider='gmail';assert.equal(testMailboxView(r,{tenants:{}}).callTranscript,null);
});
