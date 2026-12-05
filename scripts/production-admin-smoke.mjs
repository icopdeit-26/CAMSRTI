// Authorized human-only HTTPS smoke after production bootstrap; never creates master data.
import {open,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateInputs} from './production-activation-preflight.mjs';
import {assertActivationCheckout} from './production-activate.mjs';
const origin='https://cams.rtiinstitute.id';
const check=(ok,code)=>{if(!ok)throw new Error(code);};
export function validateSmokeInput(input){
 check(input&&Object.keys(input).sort().join(',')==='email,password,totpCode'&&typeof input.email==='string'&&/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(input.email)&&input.email.length<=180&&typeof input.password==='string'&&input.password.length>=16&&Buffer.byteLength(input.password,'utf8')<=72&&typeof input.totpCode==='string'&&/^\\d{6}$/.test(input.totpCode),'INVALID_PRIVATE_INPUT');
 return {...input,email:input.email.trim().toLowerCase()};
}
export async function smokeAdmin(input,sha,fetcher=fetch){
 const credentials=validateSmokeInput(input);
 check(/^[a-f0-9]{40}$/.test(sha),'INVALID_RELEASE_SHA');
 const req=(path,init={})=>fetcher(new URL(path,origin),{...init,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 const ready=await req('/api/ready');
 check(ready.status===200,'HTTPS_READINESS');
 const state=await ready.json();
 check(state.ready===true&&state.commit===sha,'EXACT_RELEASE');
 check((await req('/api/v1/auth/session')).status===401,'ANONYMOUS_DENIAL');
 const login=await req('/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(credentials)});
 check(login.status===200,'MFA_LOGIN');
 const token=(await login.json()).data?.token;
 check(typeof token==='string'&&token.length>0,'SESSION_TOKEN');
 const headers={Authorization:'Bearer '+token};
 let readiness;
 try{
  const session=await req('/api/v1/auth/session',{headers});
  check(session.status===200,'AUTHENTICATED_SESSION');
  const s=(await session.json()).data?.session;
  check(s?.email===credentials.email&&s.roleCode==='super_admin'&&s.isHeadquarters===true&&s.mfaVerified===true&&s.canApproveFinance===false,'HQ_ADMIN_SEGREGATION');
  const business=await req('/api/v1/business-readiness',{headers});
  check(business.status===200,'BUSINESS_READINESS_API');
  const b=(await business.json()).data;
  check(b?.technicalReady===true&&b.administratorReady===true&&b.authenticatedMfa===true&&b.auditIntegrity===true,'ADMIN_OR_AUDIT_READINESS');
  const keys=['programMasterReady','cohortMasterReady','academicApproversReady','financeUsersReady','chartOfAccountsReady','accountingPeriodReady','businessPrerequisitesReady'];
  check(keys.every(k=>typeof b[k]==='boolean'),'MASTER_READINESS_SCHEMA');
  readiness=Object.fromEntries(keys.map(k=>[k,b[k]]));
  check((await req('/api/v1/finance',{headers})).status===403,'FINANCE_ACCESS_DENIAL');
 }finally{
  const logout=await req('/api/v1/auth/logout',{method:'POST',headers});
  check(logout.status===200,'LOGOUT');
  check((await req('/api/v1/auth/session',{headers})).status===401,'REVOKED_SESSION_DENIAL');
 }
 return {commit:sha,https:'PASS',mfa:'PASS',adminScope:'PASS',audit:'PASS',financeSegregation:'PASS',revocation:'PASS',masterReadiness:readiness,stakeholderUat:'NOT RUN',productionCertification:'NOT CERTIFIED'};
}
async function main(){
 check(process.stdin.isTTY&&process.stdout.isTTY&&!process.env.CI&&process.argv.length===2,'TRUSTED_TERMINAL');
 const env=process.env;
 validateInputs(env);
 check(env.CAMS_PRODUCTION_SMOKE_CONFIRM==='APPROVED_ADMIN_SMOKE','OPERATOR_CONFIRMATION');
 const git=args=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 assertActivationCheckout(env.CAMS_EXPECTED_RELEASE_SHA,git(['rev-parse','HEAD']),git(['status','--porcelain','--untracked-files=normal']));
 const file=env.CAMS_PRODUCTION_SMOKE_INPUT_FILE;
 check(typeof file==='string'&&isAbsolute(file),'PRIVATE_INPUT_PATH');
 const cwd=await realpath(process.cwd()),target=await realpath(file);
 check(target!==cwd&&!target.startsWith(cwd+sep),'PRIVATE_INPUT_OUTSIDE_CHECKOUT');
 const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
 let input;
 try{const st=await handle.stat();check(st.isFile()&&st.size<=8192&&(st.mode&0o777)===0o600,'PRIVATE_INPUT_MODE');input=JSON.parse(await handle.readFile('utf8'));}finally{await handle.close();}
 console.log(JSON.stringify(await smokeAdmin(input,env.CAMS_EXPECTED_RELEASE_SHA)));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(()=>{console.error('Production administrator smoke failed. Inspect protected operator diagnostics and verify session revocation if login succeeded. No credentials or response bodies printed.');process.exitCode=1;});
