// Owner 2026-12-10 („Igen, készítsd elő.”): the ONE fixed install plan for the LIVE case store of the website chat
// (docs/CHAT-HONLAP-ELESITES.md). Used by .github/workflows/sarberki-live-db-install.yml (rendered to psql) and by
// tests/live-db-install-plan-pglite.test.mjs (run on real PostgreSQL), so the test exercises exactly what runs live.
// Initial install only: the project must be empty (nothing to back up yet). No other plan exists here.
export const TEST_REF='mojnqizbcaczstguikpv';
export const PLANS=Object.freeze(['chat-store']);
const REF=/^[a-z]{20}$/,HEX=/^[a-f0-9]{64}$/;

export function liveInstallPlan({plan,projectRef,attestationKey,emptyProof}){
 if(!PLANS.includes(plan))throw Error('PLAN_NOT_ALLOWED');
 if(!REF.test(String(projectRef))||projectRef===TEST_REF)throw Error('LIVE_PROJECT_REF_REQUIRED');
 if(!HEX.test(String(attestationKey)))throw Error('ATTESTATION_KEY_REQUIRED');
 if(!HEX.test(String(emptyProof)))throw Error('EMPTY_PROOF_REQUIRED');
 const settings=['tm','approval','receipt'].map(p=>`select set_config('sarberki.${p}_install_project_ref','${projectRef}',false),set_config('sarberki.${p}_backup_sha256','${emptyProof}',false);`).join('\n');
 return [
  {sql:`do $$ begin if to_regclass('public.sc_tenants') is not null or to_regclass('public.sc_cases') is not null then raise exception 'LIVE_PROJECT_NOT_EMPTY' using errcode='55000'; end if; end $$;`},
  {file:'supabase/migrations/202610090001_case_store.sql'},
  {sql:`begin;\nselect set_config('sarberki.deployment_environment','live',true);\nselect set_config('sarberki.deployment_project_ref','${projectRef}',true);`},
  {file:'deployment/deployment-profile/install.sql'},
  {sql:'commit;'},
  {sql:`insert into public.sc_tenants(tenant_id,name) values('sarberki-live','Sárberki');`},
  {sql:settings},
  {file:'deployment/cloud-approval/install.sql'},
  {file:'deployment/cloud-approval/separate-approver-permission.sql'},
  {sql:`insert into public.sc_isolated_approval_key(key_hex) values('${attestationKey}');`,secret:true},
  {file:'deployment/test-mailbox/install.sql'},
  {file:'deployment/test-mailbox/booking-status.sql'},
  {file:'deployment/test-mailbox/booking-unit.sql'},
  {file:'deployment/test-mailbox/booking-cancel.sql'},
  {file:'deployment/test-mailbox/booking-multiunit.sql'},
  {sql:'update public.sc_test_mailbox_config set enabled=true;'},
  // Needs the Supabase Auth user intake-live@sarberki.invalid (created beforehand, no membership).
  {file:'deployment/intake/enable-chat.sql'},
  {file:'deployment/intake/enable-chat.verify.sql'}
 ];
}

// psql script (ON_ERROR_STOP: the first error stops everything).
export function renderPsql(steps){
 return ['\\set ON_ERROR_STOP 1',...steps.map(s=>s.file?`\\echo STEP ${s.file}\n\\i ${s.file}`:s.sql)].join('\n')+'\n';
}

if(import.meta.url===`file://${process.argv[1]}`){
 // node scripts/live-db-install-plan.mjs <plan> > install.psql   (values from the environment; never printed)
 try{process.stdout.write(renderPsql(liveInstallPlan({plan:process.argv[2],projectRef:process.env.LIVE_REF,attestationKey:String(process.env.LIVE_ATTESTATION_KEY||'').replace(/[\s-]/g,'').toLowerCase(),emptyProof:process.env.EMPTY_PROOF})));}
 catch(e){console.error('BLOCKED (stage=plan, code='+e.message+')');process.exit(1);}
}
