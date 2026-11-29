// Run by an authorized human from a protected operator terminal after HTTPS staging deployment.
// This exercises real authentication and read-only business API smoke, not full stakeholder UAT.
import {open,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

async function main(){
 const origin=new URL(process.env.CAMS_STAGING_ORIGIN??'');
 const sha=process.env.CAMS_EXPECTED_SHA??'';
 const file=process.env.CAMS_STAGING_ACCEPTANCE_INPUT??'';
 assert.ok(origin.protocol==='https:'&&!origin.username&&!origin.password&&!origin.search&&!origin.hash&&origin.pathname==='/'&&!origin.port&&origin.hostname!=='cams.rtiinstitute.id','isolated HTTPS staging origin required');
 assert.match(sha,/^[0-9a-f]{40}$/);
 assert.ok(path.isAbsolute(file),'absolute protected input required');
 const cwd=await realpath(process.cwd()), resolved=await realpath(file);
 assert.ok(resolved!==cwd&&!resolved.startsWith(cwd+path.sep),'credential input outside checkout required');
 const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
 let input;
 try{const stat=await handle.stat();assert.ok(stat.isFile()&&stat.size<=8192&&(stat.mode&0o077)===0,'private input file required');input=JSON.parse(await handle.readFile('utf8'));}finally{await handle.close();}
 assert.ok(typeof input.email==='string'&&typeof input.password==='string'&&typeof input.totpCode==='string'&&/^[0-9]{6}$/.test(input.totpCode),'operator credentials and current OTP required');
 const req=(route,init={})=>fetch(new URL(route,origin),{...init,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 const ready=await req('/api/ready');assert.equal(ready.status,200,'readiness');
 const state=await ready.json();assert.ok(state.ready===true&&state.commit===sha,'exact deployed SHA mismatch');
 assert.equal((await req('/api/v1/auth/session')).status,401,'anonymous session');
 const login=await req('/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:input.email,password:input.password,totpCode:input.totpCode})});
 assert.equal(login.status,200,'MFA login');
 const result=await login.json(),token=result.data?.token;
 assert.ok(typeof token==='string'&&token.length>0,'missing session token');
 const headers={Authorization:'Bearer '+token};
 let readinessSummaryPlaceholder='NOT VERIFIED';
 try{
  const session=await req('/api/v1/auth/session',{headers});assert.equal(session.status,200,'authenticated session');
  const s=(await session.json()).data?.session;
  assert.ok(s?.roleCode==='super_admin'&&s?.isHeadquarters===true&&s?.mfaVerified===true,'verified HQ super admin required');
  const business=await req('/api/v1/business-readiness',{headers});assert.equal(business.status,200,'business readiness');
  const readiness=(await business.json()).data;
  readinessSummaryPlaceholder=readiness.businessPrerequisitesReady?'PASS':'PENDING';
  assert.ok(readiness.technicalReady&&readiness.administratorReady&&readiness.authenticatedMfa&&readiness.auditIntegrity,'administrator or audit prerequisites');
  const governance=await req('/api/v1/governance',{headers});assert.equal(governance.status,200,'governance');
  const g=(await governance.json()).data;assert.equal(g.auditChainIntegrity?.valid,true,'global audit chain integrity');
  assert.equal((await req('/api/v1/partners',{headers})).status,200,'partner workspace');
  assert.equal((await req('/api/v1/programs',{headers})).status,200,'academic workspace');
  assert.equal((await req('/api/v1/cyberlab/sessions',{headers})).status,200,'cyber lab workspace');
  assert.equal((await req('/api/v1/integrations',{headers})).status,200,'integration workspace');
  assert.equal((await req('/api/v1/finance',{headers})).status,403,'super admin finance segregation');
 }finally{
  const logout=await req('/api/v1/auth/logout',{method:'POST',headers});assert.equal(logout.status,200,'logout');
  assert.equal((await req('/api/v1/auth/session',{headers})).status,401,'revoked token');
 }
 console.log(JSON.stringify({commit:sha,https:'PASS',readiness:'PASS',mfa:'PASS',audit:'PASS',partner:'PASS',academic:'PASS',cyberlab:'PASS',integration:'PASS',financeSegregation:'PASS',revocation:'PASS',businessMasterData:readinessSummaryPlaceholder,stakeholderUat:'NOT RUN'}));
}
main().catch(()=>{console.error('Staging business acceptance failed. Inspect protected operator diagnostics; no credentials or response bodies printed.');process.exitCode=1;});
