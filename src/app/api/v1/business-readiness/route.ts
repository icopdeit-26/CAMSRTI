import { getDb } from '@/db/client';
import { withTenantTransaction } from '@/db/tenant-context';
import { apiError,apiSuccess,getCorrelationId,getRequestSession,enforceRateLimit,DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated,assertMfaIfPrivileged } from '@/lib/security/rbac';
import { readGovernanceAudit } from '@/lib/security/audit';
import { GET as technicalReadiness } from '@/app/api/ready/route';
import { evaluateBusinessPrerequisites } from '@/engines/business-readiness-policy';

import { readBusinessPrerequisites } from '@/engines/business-readiness-checks';

export const dynamic='force-dynamic';
export async function GET(request:Request){
 const corr=getCorrelationId(request);
 try{
  enforceRateLimit(request,'business-readiness');
  const session=await getRequestSession(request);
  assertAuthenticated(session);assertMfaIfPrivileged(session);
  if(!session.isHeadquarters||!session.mfaVerified||!session.permissions.includes('governance:audit')||!['super_admin','academy_director','internal_auditor'].includes(session.roleCode))throw new DomainValidationError('Verified HQ audit entitlement required.','READINESS_SCOPE_DENIED',403);
  const technical=await technicalReadiness();
  const technicalReady=technical.status===200&&(await technical.json()).ready===true;
  const db=getDb();
  const checks=await withTenantTransaction(db,session.tenantId,async tx=>{
   return readBusinessPrerequisites(tx,session.tenantId);
  });
  const audit=await readGovernanceAudit(db,session);
  const prerequisitesReady=evaluateBusinessPrerequisites(checks,technicalReady,audit.chainStatus.valid&&audit.chainStatus.totalChecked>0);
  // This is not a release authorization. Real HTTPS smoke and stakeholder acceptance are external evidence.
  const response=apiSuccess({technicalReady,authenticatedMfa:true,administratorReady:checks.admin,programMasterReady:checks.program,cohortMasterReady:checks.cohort,academicApproversReady:checks.academic_users,financeUsersReady:checks.finance_users,chartOfAccountsReady:checks.coa,accountingPeriodReady:checks.period,auditIntegrity:audit.chainStatus.valid&&audit.chainStatus.totalChecked>0,businessPrerequisitesReady:prerequisitesReady,businessAcceptance:'REQUIRES_ACTUAL_HTTPS_SMOKE',productionCertification:'NOT_CERTIFIED'},200,corr);
  response.headers.set('Cache-Control','no-store');
  return response;
 }catch(err){return apiError(err,corr);}
}
