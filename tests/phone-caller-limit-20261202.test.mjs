// Owner 2026-12-02: at most 3 phone booking requests per caller number per hour (as for the chat), 30 in total.
// Real PostgreSQL engine (PGlite) runs the deployment SQL; synthetic numbers only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {callerFingerprint,limitedExternalId} from '../shared-core/voice-request.mjs';
import {createIntakeRequest} from '../shared-core/server-intake.mjs';

const KEY='ab'.repeat(32);
test('caller fingerprint: same number (any format) → same, other number → other, hidden → shared; never the number',()=>{
 const a=callerFingerprint('+36 30 000 0001',KEY),b=callerFingerprint('06300000001',KEY),c=callerFingerprint('+36300000002',KEY);
 assert.match(a,/^[a-f0-9]{16}$/);assert.equal(a,b);assert.notEqual(a,c);
 assert.equal(callerFingerprint('',KEY),callerFingerprint(undefined,KEY));assert.notEqual(callerFingerprint('',KEY),a);
 assert.equal(callerFingerprint('+36300000001','short'),null);
 const id=limitedExternalId('voice_conv_abc123',a);assert.equal(id,'voice_conv_abc123.c'+a);assert.doesNotMatch(id,/0000001/);
 assert.equal(limitedExternalId('voice_conv_abc123',null),'voice_conv_abc123');
});
test('the case id stays the call\'s own (transcript and post-call find it); the stored request id carries the suffix',async()=>{
 let body;const transport=async(path,o)=>{body=o.body;return {case_id:o.body.p_case,revision:1};};
 const facts={arrival:'2027-09-13',departure:'2027-09-16',adults:2,children:0,cabin:'family',email:'sarberkito@gmail.com',language:'hu'};
 await createIntakeRequest({channel:'phone',externalId:'voice_conv_abc123.c'+'1'.repeat(16),caseKey:'voice_conv_abc123',facts,summary:'Teszt hívás.',transport,attestationKey:'e5'.repeat(32)});
 const {createHash}=await import('node:crypto');
 assert.equal(body.p_case,'tm-'+createHash('sha256').update('phone:voice_conv_abc123').digest('hex').slice(0,24));
 assert.equal(body.p_data.sourceReceipt.external_id,'voice_conv_abc123.c'+'1'.repeat(16));
});
test('database: 3 per caller per hour, other callers still pass, 30 in total, old requests do not count, chat untouched',async()=>{
 const db=new PGlite();
 await db.exec(`create table public.sc_test_mailbox_cases(tenant_id text,case_id text,mailbox_id text,message_id text,body_sha256 text,created_by uuid,created_at timestamptz not null default now());
  create function public.sc_intake_create(text,text,jsonb,jsonb) returns jsonb language sql as 'select null::jsonb';
  create role anon;create role authenticated;
  select set_config('sarberki.tm_install_project_ref','mojnqizbcaczstguikpv',false),set_config('sarberki.tm_backup_sha256','${'a'.repeat(64)}',false);`);
 await db.exec(readFileSync(new URL('../deployment/intake/phone-caller-limit.sql',import.meta.url),'utf8'));
 const fp=n=>String(n).repeat(16).slice(0,16);
 let k=0;const add=(box,id,ago='0')=>db.query(`insert into public.sc_test_mailbox_cases(tenant_id,case_id,mailbox_id,message_id,created_at) values('t',$1,$2,$3,now()-($4||' minutes')::interval)`,['c'+(k++),box,id,ago]);
 for(let i=0;i<3;i++)await add('intake:phone','voice_a'+i+'.c'+fp(1));
 await assert.rejects(add('intake:phone','voice_a9.c'+fp(1)),/phone intake limit/);
 await add('intake:phone','voice_b0.c'+fp(2));                 // another caller
 await add('intake:phone','voice_old.c'+fp(3),'70');           // older than an hour …
 for(let i=0;i<3;i++)await add('intake:phone','voice_c'+i+'.c'+fp(3)); // … does not count
 for(let i=0;i<5;i++)await add('intake:chat','chat_x'+i);       // chat has its own limit
 for(let i=0;i<23;i++)await add('intake:phone','voice_t'+i+'.c'+(i+10).toString(16).padStart(16,'0'));
 await assert.rejects(add('intake:phone','voice_last.c'+fp(9)),/phone intake limit/,'30 phone requests per hour in total');
 await db.exec(readFileSync(new URL('../deployment/intake/phone-caller-limit.verify.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../deployment/intake/phone-caller-limit-rollback.sql',import.meta.url),'utf8'));
 await add('intake:phone','voice_after.c'+fp(1));
});
