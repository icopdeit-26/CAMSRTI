import { and, eq, asc, inArray } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { students, enrollments, learningModules, learningProgress } from '@/db/schema';
import { apiSuccess, apiError, getRequestSession, getCorrelationId, enforceRateLimit, DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated, assertMfaIfPrivileged } from '@/lib/security/rbac';

export async function GET(request: Request) {
  const correlationId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    const db = getDb();
    const [student] = await db.select().from(students).where(and(eq(students.userId, session.sub), eq(students.tenantId, session.tenantId)));
    if (!student) throw new DomainValidationError('Student profile required.', 'STUDENT_REQUIRED', 403);
    const active = await db.select().from(enrollments).where(and(eq(enrollments.studentId, student.id), eq(enrollments.tenantId, session.tenantId), eq(enrollments.status, 'active')));
    const ids = [...new Set(active.map(e => e.programId))];
    const modules = ids.length ? await db.select().from(learningModules).where(inArray(learningModules.programId, ids)).orderBy(asc(learningModules.sequenceOrder)) : [];
    const progress = await db.select().from(learningProgress).where(and(eq(learningProgress.studentId, student.id), eq(learningProgress.tenantId, session.tenantId)));
    const completed = new Set(progress.filter(p => p.status === 'completed').map(p => p.moduleId));
    return apiSuccess({ modules: modules.map(m => {
      const unlocked = !m.prerequisiteModuleId || completed.has(m.prerequisiteModuleId);
      return { id: m.id, title: m.title, moduleCode: m.moduleCode, contentType: m.contentType, estimatedMinutes: m.estimatedMinutes, unlocked, contentBody: unlocked ? m.contentBody : null, progressPct: progress.find(p => p.moduleId === m.id)?.progressPct ?? 0 };
    }) }, 200, correlationId);
  } catch (err) { return apiError(err, correlationId); }
}
