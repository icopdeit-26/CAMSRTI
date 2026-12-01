import { canToggleFeature } from '@/lib/security/integration-gates';
import { withAtomicMutation } from '@/db/atomic';
import { z } from 'zod';
import { eq, desc, count } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { withTenantTransaction, setTenantContext } from '@/db/tenant-context';
import { featureFlags, qualityFindings, roles, integrationOutbox, labSessions, tenants } from '@/db/schema';
import {
  apiError,
  apiSuccess,
  enforceRateLimit,
  getCorrelationId,
  getRequestSession,
  DomainValidationError,
} from '@/lib/http/api';
import {
  assertAuthenticated,
  assertMfaIfPrivileged,
  assertPermission,
} from '@/lib/security/rbac';
import { readGovernanceAudit, recordAuditEvent } from '@/lib/security/audit';
import { generateAiAdvisory } from '@/engines/enterprise-workflows';
import { studentRiskInput } from '@/engines/student-risk-input';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'governance:audit');
    if (!session.isHeadquarters || !session.mfaVerified) throw new DomainValidationError('Verified headquarters session required.', 'GOVERNANCE_SCOPE_DENIED',403);

    if (!session.permissions.includes('governance:audit') || !['super_admin','academy_director','internal_auditor','quality_assurance_officer','compliance_officer','security_administrator'].includes(session.roleCode)) throw new DomainValidationError('Explicit HQ audit entitlement required.', 'GOVERNANCE_SCOPE_DENIED',403);
    const db = getDb();
    const [{audits,chainStatus}, flags, roleList, tenantList] = await Promise.all([
      readGovernanceAudit(db,session),
      db.select().from(featureFlags),
      db.select().from(roles),
      db.select({id:tenants.id}).from(tenants).where(eq(tenants.status,'active')),
    ]);
    // Only explicitly entitled, MFA-verified HQ governance roles may consolidate.
    const national = session.permissions.includes('governance:audit') &&
      ['super_admin','academy_director','internal_auditor','quality_assurance_officer','compliance_officer','security_administrator'].includes(session.roleCode);
    const ids=national?tenantList.map(t=>t.id):[session.tenantId];
    const scoped=[];
    for(const tenantId of ids){
      scoped.push(await withTenantTransaction(db,tenantId,async tx=>{
        const [findings,integrationSummary,labSummary]=await Promise.all([
          tx.select().from(qualityFindings).where(eq(qualityFindings.tenantId,tenantId)).orderBy(desc(qualityFindings.createdAt)),
          tx.select({targetSystem:integrationOutbox.targetSystem,status:integrationOutbox.status,total:count()}).from(integrationOutbox).where(eq(integrationOutbox.tenantId,tenantId)).groupBy(integrationOutbox.targetSystem,integrationOutbox.status),
          tx.select({status:labSessions.status,total:count()}).from(labSessions).where(eq(labSessions.tenantId,tenantId)).groupBy(labSessions.status),
        ]);
        return {findings,integrationSummary,labSummary};
      }));
    }
    const findings=scoped.flatMap(s=>s.findings).sort((a,b)=>(b.createdAt?.getTime()??0)-(a.createdAt?.getTime()??0));
    const integrationTotals=new Map<string,{targetSystem:string;status:string;total:number}>();
    const labTotals=new Map<string,{status:string;total:number}>();
    for(const s of scoped){
      for(const item of s.integrationSummary){
        const key=JSON.stringify([item.targetSystem,item.status]);
        const old=integrationTotals.get(key);
        integrationTotals.set(key,{...item,total:(old?.total??0)+item.total});
      }
      for(const item of s.labSummary){
        const old=labTotals.get(item.status);
        labTotals.set(item.status,{...item,total:(old?.total??0)+item.total});
      }
    }
    const integrationSummary=[...integrationTotals.values()];
    const labSummary=[...labTotals.values()];

    return apiSuccess(
      {
        auditChainIntegrity: chainStatus,
        recentAuditEvents: audits,
        featureFlags: flags,
        qualityFindings: findings,
        roles: roleList,
        integrationSummary,
        labSummary,
        sampledAt: new Date().toISOString(),
      },
      200,
      corrId
    );
  } catch (err) {
    return apiError(err, corrId);
  }
}

const govActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('toggle_flag'),
    flagKey: z.string().min(2),
    isEnabled: z.boolean(),
  }),
  z.object({
    action: z.literal('ai_advisory'),
    topic: z.enum(['student_risk', 'trainer_recommendation', 'pricing_advice', 'curriculum_hint']),
    context: z.record(z.string(), z.unknown()),
  }),
]);

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);

    if (!session.isHeadquarters || !session.mfaVerified) throw new DomainValidationError('Verified headquarters session required.', 'GOVERNANCE_SCOPE_DENIED',403);
    const body = await request.json();
    const parsed = govActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid governance action payload.', 'INVALID_GOV_ACTION');
    }

    return await withAtomicMutation(async db => {
    await setTenantContext(db, session.tenantId);

    if (parsed.data.action === 'toggle_flag') {
      assertPermission(session, 'system:configure');
      if (!canToggleFeature(parsed.data.flagKey,parsed.data.isEnabled)) throw new DomainValidationError('External integration activation requires separate release approval.', 'EXTERNAL_INTEGRATION_GATE',409);
      const [updated] = await db
        .update(featureFlags)
        .set({
          isEnabled: parsed.data.isEnabled,
          updatedBy: session.sub,
          updatedAt: new Date(),
        })
        .where(eq(featureFlags.flagKey, parsed.data.flagKey))
        .returning();

      if (!updated) throw new DomainValidationError('Feature flag not found.', 'FLAG_NOT_FOUND',404);
      await recordAuditEvent(db, {
        tenantId: session.tenantId,
        actorUserId: session.sub,
        actorRole: session.roleCode,
        action: 'governance.feature_flag.toggled',
        entityType: 'feature_flag',
        entityId: updated?.id,
        payload: { flagKey: parsed.data.flagKey, isEnabled: parsed.data.isEnabled },
      });
      return apiSuccess(updated, 200, corrId);
    }

    // AI Advisory (strictly advisory, human-in-the-loop)
    assertPermission(session, 'governance:audit');
    if (!session.permissions.includes('ai:advisory')) throw new DomainValidationError('Explicit AI advisory permission required.', 'AI_PERMISSION_DENIED',403);
    let context=parsed.data.context;
    if(parsed.data.topic==='student_risk'){
      const risk=studentRiskInput.safeParse(context);
      if(!risk.success)throw new DomainValidationError('Attendance and assessment score must each be numeric values from 0 to 100.','INVALID_STUDENT_RISK_INPUT',400);
      context=risk.data;
    }
    const advisory = generateAiAdvisory({
      topic: parsed.data.topic,
      context,
    });
    await recordAuditEvent(db, {
      tenantId: session.tenantId,
      actorUserId: session.sub,
      actorRole: session.roleCode,
      action: 'ai.advisory.generated',
      entityType: 'ai_advisory',
      payload: { topic: parsed.data.topic, advisoryOnly: true },
    });
    return apiSuccess(advisory, 200, corrId);
    });
  } catch (err) {
    return apiError(err, corrId);
  }
}
