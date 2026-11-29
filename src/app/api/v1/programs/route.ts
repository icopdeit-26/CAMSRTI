import { withAtomicMutation } from '@/db/atomic';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {readAuthorizedTenantScopes,setTenantContext} from '@/db/tenant-context';
import { programs, specializations, competencyLevels, cohorts, classSessions } from '@/db/schema';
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
import { roundMoney } from '@/lib/money';
import { recordAuditEvent } from '@/lib/security/audit';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const db = getDb();
    const session = await getRequestSession(request);
    if(session)assertMfaIfPrivileged(session);
    const canViewAcademic=!!session&&(session.roleCode==='super_admin'||session.permissions.includes('academic:view'));
    const [progList,specList,levelList]=await Promise.all([
      canViewAcademic?db.select().from(programs):db.select().from(programs).where(eq(programs.status,'published')),
      db.select().from(specializations),db.select().from(competencyLevels)
    ]);
    const batches=session&&canViewAcademic?await readAuthorizedTenantScopes(db,session,'academic',async(tx,tenantId)=>({
      cohorts:await tx.select().from(cohorts).where(eq(cohorts.tenantId,tenantId)),
      sessions:await tx.select().from(classSessions).where(eq(classSessions.tenantId,tenantId))
    })):[];
    const cohortList=batches.flatMap(b=>b.cohorts),sessionList=batches.flatMap(b=>b.sessions);
    return apiSuccess(
      {
        programs: progList,
        specializations: specList,
        competencyLevels: levelList,
        cohorts: cohortList,
        sessions: sessionList,
      },
      200,
      corrId
    );
  } catch (err) {
    return apiError(err, corrId);
  }
}

const createCohortSchema = z.object({
  cohortCode: z.string().min(4),
  name: z.string().min(4),
  programId: z.string().uuid(),
  startDate: z.string(),
  endDate: z.string(),
  minEnrollment: z.number().int().min(1).default(10),
  maxCapacity: z.number().int().min(1).default(25),
  deliveryMethod: z.enum(['online', 'offline', 'hybrid']).default('hybrid'),
  approvedBudgetAmount: z.number().positive(),
});

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'cohort:create');

    const body = await request.json();
    const parsed = createCohortSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid cohort proposal payload (approvedBudgetAmount > 0 is required before opening).', 'INVALID_COHORT_PAYLOAD');
    }

    return await withAtomicMutation(async db => {
    await setTenantContext(db,session.tenantId);
    const [program] = await db.select().from(programs).where(and(eq(programs.id, parsed.data.programId),eq(programs.status,'published')));
    if (!program) {
      throw new DomainValidationError('Program not found.', 'PROGRAM_NOT_FOUND');
    }

    const [created] = await db
      .insert(cohorts)
      .values({
        tenantId: session.tenantId,
        cohortCode: parsed.data.cohortCode,
        name: parsed.data.name,
        programId: program.id,
        curriculumVersion: program.currentVersion,
        startDate: new Date(parsed.data.startDate),
        endDate: new Date(parsed.data.endDate),
        minEnrollment: parsed.data.minEnrollment,
        maxCapacity: parsed.data.maxCapacity,
        deliveryMethod: parsed.data.deliveryMethod,
        approvedBudgetAmount: roundMoney(parsed.data.approvedBudgetAmount),
        status: 'open',
        approvedBy: session.sub,
      })
      .returning();

    await recordAuditEvent(db, {
      tenantId: session.tenantId,
      actorUserId: session.sub,
      actorRole: session.roleCode,
      action: 'academic.cohort.opened',
      entityType: 'cohort',
      entityId: created?.id,
      payload: { cohortCode: parsed.data.cohortCode, approvedBudgetAmount: parsed.data.approvedBudgetAmount },
    });

    return apiSuccess(created, 201, corrId);
    });
  } catch (err) {
    return apiError(err, corrId);
  }
}
