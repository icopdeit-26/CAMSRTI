import { withAtomicMutation } from '@/db/atomic';
import { recordAuditEvent } from '@/lib/security/audit';
import { z } from 'zod';
import { eq, desc, and, inArray, lte } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { withTenantTransaction,setTenantContext } from '@/db/tenant-context';
import { labTemplates, labSessions, students, enrollments } from '@/db/schema';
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
import {
  provisionLabSession,
  emergencyShutdownLabSession,
} from '@/engines/operations-service';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'cyberlab:view');

    return await withTenantTransaction(getDb(),session.tenantId,async db=>{
    const templates = await db.select().from(labTemplates).where(eq(labTemplates.isActive, true));
    const operator = ['super_admin','lab_administrator','lab_instructor','lead_trainer','security_administrator'].includes(session.roleCode);
    const eligibleStudents = operator ? await db.select({ id: students.id, fullName: students.fullName, cohortId: enrollments.cohortId }).from(students).innerJoin(enrollments,eq(enrollments.studentId,students.id)).where(and(eq(students.tenantId, session.tenantId),eq(enrollments.tenantId,session.tenantId),eq(enrollments.status,'active'),eq(enrollments.paymentStatus,'paid'))) : [];
    const [ownStudent] = operator ? [] : await db.select({ id: students.id }).from(students).where(and(eq(students.tenantId, session.tenantId), eq(students.userId, session.sub)));
    const sessions = operator || ownStudent ? await db.select().from(labSessions).where(and(eq(labSessions.tenantId, session.tenantId), operator ? undefined : eq(labSessions.studentId, ownStudent!.id))).orderBy(desc(labSessions.startedAt)).limit(200) : [];

    // Strip ephemeralTokenHash before returning
    const safeSessions = sessions.map(({ ephemeralTokenHash: _h, ...rest }) => rest);

    return apiSuccess({ templates, sessions: safeSessions, eligibleStudents }, 200, corrId);
    });
  } catch (err) {
    return apiError(err, corrId);
  }
}

const labActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('provision'),
    templateId: z.string().uuid(),
    studentId: z.string().uuid(),
    cohortId: z.string().uuid(),
    durationMinutes: z.number().int().min(15).max(240).optional(),
  }),
  z.object({ action: z.literal('expire_local_sessions') }),
  z.object({
    action: z.literal('emergency_shutdown'),
    sessionId: z.string().uuid(),
    reason: z.string().min(4),
  }),
]);

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);

    const body = await request.json();
    const parsed = labActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid cyber lab action payload.', 'INVALID_LAB_ACTION');
    }

    return await withAtomicMutation(async db => {
    await setTenantContext(db,session.tenantId);
    if (parsed.data.action === 'expire_local_sessions') {
      assertPermission(session, 'cyberlab:shutdown');
      const expired = await db.update(labSessions).set({ status: 'expired', terminatedAt: new Date(), terminationReason: 'Local control-plane expiry' }).where(and(eq(labSessions.tenantId, session.tenantId), inArray(labSessions.status, ['reserved','active','provisioned']), lte(labSessions.expiresAt, new Date()))).returning();
      await recordAuditEvent(db,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'cyberlab.local_expiry',entityType:'lab_session',payload:{expired:expired.length,remoteShutdownVerified:false}});
      return apiSuccess({ expired: expired.length, remoteShutdownVerified: false }, 200, corrId);
    }
    if (parsed.data.action === 'provision') {
      assertPermission(session, 'cyberlab:provision');
      const studentId = parsed.data.studentId;
      const [student] = await db.select().from(students).where(and(eq(students.id, studentId), eq(students.tenantId, session.tenantId)));
      if (!student) throw new DomainValidationError('Student not found in tenant.', 'STUDENT_REQUIRED', 404);
      {
        const [enrollment] = await db.select().from(enrollments).where(and(eq(enrollments.studentId, studentId), eq(enrollments.cohortId, parsed.data.cohortId), eq(enrollments.tenantId, session.tenantId), eq(enrollments.status, 'active'),eq(enrollments.paymentStatus,'paid')));
        if (!enrollment) throw new DomainValidationError('Active cohort enrollment required.', 'ENROLLMENT_REQUIRED', 403);
      }
      const result = await provisionLabSession(db, {
        tenantId: session.tenantId,
        templateId: parsed.data.templateId,
        studentId,
        cohortId: parsed.data.cohortId,
        durationMinutes: parsed.data.durationMinutes,
        actorUserId: session.sub,
        actorRole: session.roleCode,
      });

      const { ephemeralTokenHash: _h, ...safeSession } = result.session!;
      return apiSuccess(
        { session: safeSession, ephemeralAccessToken: result.ephemeralAccessToken, remoteProvisioningVerified:false },
        201,
        corrId
      );
    }

    assertPermission(session, 'cyberlab:shutdown');
    const [target] = await db.select().from(labSessions).where(and(eq(labSessions.id, parsed.data.sessionId), eq(labSessions.tenantId, session.tenantId)));
    if (!target) throw new DomainValidationError('Lab session not found in tenant.', 'LAB_NOT_FOUND', 404);
    const updated = await emergencyShutdownLabSession(db, {
      sessionId: parsed.data.sessionId,
      reason: parsed.data.reason,
      actorUserId: session.sub,
      actorRole: session.roleCode,
    });
    const { ephemeralTokenHash: _h, ...safe } = updated!;
    return apiSuccess({...safe,remoteShutdownVerified:false}, 200, corrId);
    });
  } catch (err) {
    return apiError(err, corrId);
  }
}
