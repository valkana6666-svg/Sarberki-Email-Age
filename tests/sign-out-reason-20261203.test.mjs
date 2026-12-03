// Owner 2026-12-03: an early sign-out shows its server reason (fixed codes only).
import test from 'node:test';
import assert from 'node:assert/strict';
import {signOutReason} from '../shared-core/sign-out-reason.mjs';
import {createOperatorSession} from '../sarberki-chatbot-project/operator-session.mjs';
test('reason text for the fixed codes only',()=>{
 assert.equal(signOutReason({reason:'SESSION_IDLE'}),' (Oka: 4 óra tétlenség.)');
 assert.match(signOutReason({reason:'AUTH_REFRESH_REJECTED'}),/elutasította/);
 assert.equal(signOutReason({reason:'<script>'}),'');assert.equal(signOutReason(null),'');
});
test('the session client keeps the server category on a 401',async()=>{
 const request=async()=>new Response(JSON.stringify({error:'AUTH_REQUIRED',diagnostic:{category:'SESSION_IDLE'}}),{status:401,headers:{'Content-Type':'application/json'}});
 const s=createOperatorSession({request});
 await assert.rejects(s.restore(),e=>e.message==='AUTH_REQUIRED'&&e.reason==='SESSION_IDLE');
});
