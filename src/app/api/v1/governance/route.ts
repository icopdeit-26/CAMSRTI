import { canToggleFeature } from '@/lib/security/integration-gates';
import { withAtomicMutation } from '@/db/atomic';
import { z } from 'zod';
import { eq, desc, count } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { auditEvents, featureFlags, qualityFindings, roles, integrationOutbox, labSessions } from '@/db/schema';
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
import { verifyAuditChain, recordAuditEvent } from '@/lib/security/audit';
import { generateAiAdvisory } from '@/engines/enterprise-workflows';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'governance:audit');
    if (!session.isHeadquarters || !session.mfaVerified) throw new DomainValidationError('Verified headquarters session required.', 'GOVERNANCE_SCOPE_DENIED',403);

    const db = getDb();
    const [audits, chainStatus, flags, findings, roleList, integrationSummary, labSummary] = await Promise.all([
      db.select().from(auditEvents).orderBy(desc(auditEvents.sequenceNumber)).limit(50),
      verifyAuditChain(db),
      db.select().from(featureFlags),
      db.select().from(qualityFindings).orderBy(desc(qualityFindings.createdAt)),
      db.select().from(roles),
      db.select({ targetSystem: integrationOutbox.targetSystem, status: integrationOutbox.status, total: count() }).from(integrationOutbox).groupBy(integrationOutbox.targetSystem, integrationOutbox.status),
      db.select({ status: labSessions.status, total: count() }).from(labSessions).groupBy(labSessions.status),
    ]);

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
    const advisory = generateAiAdvisory({
      topic: parsed.data.topic,
      context: parsed.data.context,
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
