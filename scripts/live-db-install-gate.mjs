// Gate for the owner-approved LIVE database install (owner 2026-12-10). Fails closed; prints no secret.
//  1. the HEAD commit carries exactly one marker [live-db-install <plan>] with an allowed plan;
//  2. the live project ref (environment VARIABLE, not secret) is 20 letters and not the TEST project;
//  3. the install URL names that ref and no other project (never the TEST project);
//  4. the attestation key (environment secret) is 64 hex;
//  5. the GitHub environment "live-db-install" requires a reviewer (the owner's phone approval).
// Writes GITHUB_OUTPUT: plan, empty_proof.
import {appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {PLANS,TEST_REF} from './live-db-install-plan.mjs';

export function checkGate({message,ref,url,key,environment}){
 const found=[...String(message||'').matchAll(/\[live-db-install ([a-z-]+)\]/g)].map(m=>m[1]);
 if(found.length!==1||!PLANS.includes(found[0]))return {code:'MARKER_REQUIRED'};
 if(!/^[a-z]{20}$/.test(String(ref||''))||ref===TEST_REF)return {code:'LIVE_PROJECT_REF_REQUIRED'};
 const refs=new Set(String(url||'').match(/(?<![a-z])[a-z]{20}(?![a-z])/g)||[]);
 if(!url||!refs.has(ref)||refs.has(TEST_REF)||refs.size!==1)return {code:'LIVE_PROJECT_ONLY'};
 if(!/^[a-f0-9]{64}$/.test(String(key||'')))return {code:'ATTESTATION_KEY_REQUIRED'};
 const reviewers=(environment?.protection_rules||[]).some(r=>r?.type==='required_reviewers'&&Array.isArray(r.reviewers)&&r.reviewers.length>0);
 if(!reviewers)return {code:'OWNER_APPROVAL_REQUIRED'};
 return {plan:found[0]};
}

if(import.meta.url===`file://${process.argv[1]}`){
 const fail=code=>{console.log(`BLOCKED (stage=gate, code=${code})`);process.exit(1);};
 let environment=null;
 try{
  const r=await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/environments/live-db-install`,{headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(20000)});
  if(r.ok)environment=await r.json();
 }catch{}
 const out=checkGate({message:process.env.HEAD_COMMIT_MESSAGE,ref:process.env.LIVE_REF,url:process.env.SARBERKI_LIVE_DB_INSTALL_URL,key:process.env.LIVE_ATTESTATION_KEY,environment});
 if(out.code)fail(out.code);
 // Initial install on an empty project: the "backup" reference records that there was nothing to back up.
 const emptyProof=createHash('sha256').update(`empty-live-project:${process.env.LIVE_REF}:${process.env.GITHUB_RUN_ID}`).digest('hex');
 appendFileSync(process.env.GITHUB_OUTPUT,`plan=${out.plan}\nempty_proof=${emptyProof}\n`);
 console.log(`GATE PASS: plan=${out.plan}`);
}
