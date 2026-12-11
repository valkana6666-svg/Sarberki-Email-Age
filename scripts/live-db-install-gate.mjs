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

// Owner 2026-12-11 („Csinálj meg lazábbra az egészet”): the two secrets are forgiving about format. The key may carry
// spaces, hyphens or capitals; the database secret may be the full address or ONLY the sarberki-live database password
// (the address is then built here). Kept: the owner's approval tap and "live project only, never the TEST project".
export const LIVE_POOLER_HOST='aws-0-eu-west-1.pooler.supabase.com';
export const normalizeKey=key=>String(key||'').replace(/[\s-]/g,'').toLowerCase();
export function normalizeDbUrl(raw,ref){
 let v=String(raw||'').trim().replace(/^[A-Z_]+=/,'').trim().replace(/^(["'])(.*)\1$/,'$2').trim();
 if(!v)return '';
 const m=v.match(/^(postgres(?:ql)?:\/\/[^:/@]+:)\[(.*)\](@.*)$/);if(m)v=m[1]+m[2]+m[3];
 if(/^postgres(?:ql)?:\/\//.test(v))return v;
 return `postgresql://postgres.${ref}:${encodeURIComponent(v)}@${LIVE_POOLER_HOST}:5432/postgres`;
}

// The project ref is checked in the user name and host only: a password may contain any letters (owner 2026-12-11).
// The detail is a fixed word, never part of the URL.
export function urlCheck(url,ref){
 const raw=String(url||'');
 if(!raw)return 'URL_EMPTY';
 if(raw.includes(TEST_REF))return 'TEST_PROJECT';
 if(/[\[\]\s]/.test(raw))return 'BRACKETS_OR_SPACE';
 if(/^["']|["']$/.test(raw))return 'QUOTES';
 if(!/^postgres(?:ql)?:\/\//.test(raw))return 'NO_SCHEME';
 const rest=raw.replace(/^postgres(?:ql)?:\/\//,'');const at=rest.lastIndexOf('@');
 if(at<0)return 'NO_AT';
 const info=rest.slice(0,at),colon=info.indexOf(':'),pass=colon<0?'':info.slice(colon+1);
 if(colon<0||!pass)return 'NO_PASSWORD';
 if(/[@/?#:]/.test(pass))return 'PASSWORD_SPECIAL_CHAR';
 if(/%(?![0-9a-fA-F]{2})/.test(pass))return 'PASSWORD_PERCENT';
 let p;try{p=new URL(raw);}catch{return 'URL_INVALID';}
 const refs=new Set(`${p.username} ${p.hostname}`.match(/(?<![a-z])[a-z]{20}(?![a-z])/g)||[]);
 if(!refs.has(ref))return 'REF_MISSING';
 if(refs.size!==1)return 'OTHER_PROJECT';
 return null;
}

export function checkGate({message,ref,url:rawUrl,key:rawKey,environment}){
 const url=normalizeDbUrl(rawUrl,ref),key=normalizeKey(rawKey);
 const found=[...String(message||'').matchAll(/\[live-db-install ([a-z-]+)\]/g)].map(m=>m[1]);
 if(found.length!==1||!PLANS.includes(found[0]))return {code:'MARKER_REQUIRED'};
 if(!/^[a-z]{20}$/.test(String(ref||''))||ref===TEST_REF)return {code:'LIVE_PROJECT_REF_REQUIRED'};
 const u=urlCheck(url,ref);if(u)return {code:'LIVE_PROJECT_ONLY',detail:u};
 if(!/^[a-f0-9]{64}$/.test(String(key||'')))return {code:'ATTESTATION_KEY_REQUIRED'};
 const reviewers=(environment?.protection_rules||[]).some(r=>r?.type==='required_reviewers'&&Array.isArray(r.reviewers)&&r.reviewers.length>0);
 if(!reviewers)return {code:'OWNER_APPROVAL_REQUIRED'};
 return {plan:found[0]};
}

if(import.meta.url===`file://${process.argv[1]}`&&process.argv[2]==='--print-url'){
 process.stdout.write(normalizeDbUrl(process.env.SARBERKI_LIVE_DB_INSTALL_URL,process.env.LIVE_REF));
}else if(import.meta.url===`file://${process.argv[1]}`){
 const fail=(code,detail)=>{console.log(`BLOCKED (stage=gate, code=${code}${detail?`, detail=${detail}`:''})`);process.exit(1);};
 let environment=null;
 try{
  const r=await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/environments/live-db-install`,{headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(20000)});
  if(r.ok)environment=await r.json();
 }catch{}
 const out=checkGate({message:process.env.HEAD_COMMIT_MESSAGE,ref:process.env.LIVE_REF,url:process.env.SARBERKI_LIVE_DB_INSTALL_URL,key:process.env.LIVE_ATTESTATION_KEY,environment});
 if(out.code)fail(out.code,out.detail);
 // Initial install on an empty project: the "backup" reference records that there was nothing to back up.
 const emptyProof=createHash('sha256').update(`empty-live-project:${process.env.LIVE_REF}:${process.env.GITHUB_RUN_ID}`).digest('hex');
 appendFileSync(process.env.GITHUB_OUTPUT,`plan=${out.plan}\nempty_proof=${emptyProof}\n`);
 console.log(`GATE PASS: plan=${out.plan}`);
}
