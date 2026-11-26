import { z } from 'zod';
import { eq, desc } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { labTemplates, labSessions, students } from '@/db/schema';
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

    const db = getDb();
    const templates = await db.select().from(labTemplates);
    const sessions = session.isHeadquarters
      ? await db.select().from(labSessions).orderBy(desc(labSessions.startedAt))
      : await db
          .select()
          .from(labSessions)
          .where(eq(labSessions.tenantId, session.tenantId))
          .orderBy(desc(labSessions.startedAt));

    // Strip ephemeralTokenHash before returning
    const safeSessions = sessions.map(({ ephemeralTokenHash: _h, ...rest }) => rest);

    return apiSuccess({ templates, sessions: safeSessions }, 200, corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}

const labActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('provision'),
    templateId: z.string().uuid(),
    studentId: z.string().uuid().optional(),
    cohortId: z.string().uuid().optional(),
    durationMinutes: z.number().int().min(15).max(240).optional(),
  }),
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

    const db = getDb();
    if (parsed.data.action === 'provision') {
      assertPermission(session, 'cyberlab:provision');
      let studentId = parsed.data.studentId;
      if (!studentId) {
        const [firstStudent] = await db.select().from(students).limit(1);
        if (!firstStudent) {
          throw new DomainValidationError('No student record available for lab provisioning.', 'STUDENT_REQUIRED');
        }
        studentId = firstStudent.id;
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
        { session: safeSession, ephemeralAccessToken: result.ephemeralAccessToken },
        201,
        corrId
      );
    }

    assertPermission(session, 'cyberlab:shutdown');
    const updated = await emergencyShutdownLabSession(db, {
      sessionId: parsed.data.sessionId,
      reason: parsed.data.reason,
      actorUserId: session.sub,
      actorRole: session.roleCode,
    });
    return apiSuccess(updated, 200, corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}
