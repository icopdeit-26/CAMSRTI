import test from 'node:test';
import assert from 'node:assert/strict';
import {smokeAdmin,validateSmokeInput} from './production-admin-smoke.mjs';
const sha='a'.repeat(40);
const credentials={email:'fixture@example.invalid',password:'fixture-password-never-live',totpCode:'123456'};
const readiness={technicalReady:true,administratorReady:true,authenticatedMfa:true,auditIntegrity:true,programMasterReady:false,cohortMasterReady:false,academicApproversReady:false,financeUsersReady:false,chartOfAccountsReady:false,accountingPeriodReady:false,businessPrerequisitesReady:false};
const mock=(patch={})=>{
 let revoked=false;const calls=[];
 const f=async(url,opts)=>{
  assert.equal(url.origin,'https://cams.rtiinstitute.id');assert.equal(opts.redirect,'error');calls.push(url.pathname);
  const auth=opts.headers?.Authorization;
  const response=(status,data)=>({status,json:async()=>data});
  switch(url.pathname){
   case '/api/ready':return response(200,{ready:true,commit:patch.sha??sha});
   case '/api/v1/auth/login':assert.deepEqual(JSON.parse(opts.body),credentials);return response(200,{data:{token:'fixture-token'}});
   case '/api/v1/auth/session':return !auth||revoked?response(401,{}):response(200,{data:{session:{email:credentials.email,roleCode:'super_admin',isHeadquarters:true,mfaVerified:true,canApproveFinance:false,...patch.session}}});
   case '/api/v1/business-readiness':return response(200,{data:{...readiness,...patch.readiness}});
   case '/api/v1/finance':return response(patch.financeStatus??403,{});
   case '/api/v1/auth/logout':revoked=true;return response(200,{});
   default:throw Error('unexpected request');
  }
 };
 return {f,calls};
};
test('successful administrator smoke distinguishes pending master data from login acceptance',async()=>{const {f,calls}=mock();const result=await smokeAdmin(credentials,sha,f);assert.equal(result.mfa,'PASS');assert.equal(result.revocation,'PASS');assert.equal(result.masterReadiness.businessPrerequisitesReady,false);assert.equal(result.productionCertification,'NOT CERTIFIED');assert.equal(calls.at(-2),'/api/v1/auth/logout');});
test('rejects wrong deployed SHA before transmitting credentials',async()=>{const {f,calls}=mock({sha:'b'.repeat(40)});await assert.rejects(smokeAdmin(credentials,sha,f),/EXACT_RELEASE/);assert.deepEqual(calls,['/api/ready']);});
test('revokes session after scope or finance segregation failure',async()=>{for(const patch of [{session:{mfaVerified:false}},{financeStatus:200}]){const {f,calls}=mock(patch);await assert.rejects(smokeAdmin(credentials,sha,f));assert.equal(calls.at(-2),'/api/v1/auth/logout');assert.equal(calls.at(-1),'/api/v1/auth/session');}});
test('rejects missing OTP, extra fields and oversized password',()=>{for(const value of [{...credentials,totpCode:''},{...credentials,unexpected:true},{...credentials,password:'x'.repeat(73)}])assert.throws(()=>validateSmokeInput(value));});

test('accepts valid email and six-digit OTP before any request',()=>{assert.deepEqual(validateSmokeInput(credentials),credentials);for(const email of ['bad-address','a b@example.invalid','a@example'])assert.throws(()=>validateSmokeInput({...credentials,email}),/INVALID_PRIVATE_INPUT/);});
