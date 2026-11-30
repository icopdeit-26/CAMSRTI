import { sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { withTenantTransaction } from '@/db/tenant-context';
import { apiError,apiSuccess,getCorrelationId,getRequestSession,enforceRateLimit,DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated,assertMfaIfPrivileged } from '@/lib/security/rbac';
import { readGovernanceAudit } from '@/lib/security/audit';
import { GET as technicalReadiness } from '@/app/api/ready/route';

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
   const result=await tx.execute(sql`
    SELECT EXISTS(SELECT 1 FROM public.tenant_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.roles r ON r.id=m.role_id
      WHERE m.tenant_id=${session.tenantId} AND m.is_active AND u.is_active AND u.mfa_enabled AND r.code='super_admin' AND r.is_privileged AND NOT r.can_approve_finance) AS admin,
    EXISTS(SELECT 1 FROM public.programs WHERE status='published') AS program,
    EXISTS(SELECT 1 FROM public.cohorts WHERE tenant_id=${session.tenantId}) AS cohort
   `);
   const rows=(Array.isArray(result)?result:(result as {rows?:unknown[]}).rows??[]) as {admin:boolean;program:boolean;cohort:boolean}[];
   return rows[0]??{admin:false,program:false,cohort:false};
  });
  const audit=await readGovernanceAudit(db,session);
  const prerequisitesReady=technicalReady&&checks.admin&&checks.program&&checks.cohort&&audit.chainStatus.valid&&audit.chainStatus.totalChecked>0;
  // This is not a release authorization. Real HTTPS smoke and stakeholder acceptance are external evidence.
  const response=apiSuccess({technicalReady,authenticatedMfa:true,administratorReady:checks.admin,programMasterReady:checks.program,cohortMasterReady:checks.cohort,auditIntegrity:audit.chainStatus.valid&&audit.chainStatus.totalChecked>0,businessPrerequisitesReady:prerequisitesReady,businessAcceptance:'REQUIRES_ACTUAL_HTTPS_SMOKE',productionCertification:'NOT_CERTIFIED'},200,corr);
  response.headers.set('Cache-Control','no-store');
  return response;
 }catch(err){return apiError(err,corr);}
}
