import { and, asc, eq, inArray } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { students, enrollments, learningModules, learningProgress, assessmentResults } from '@/db/schema';
import { apiError, apiSuccess, enforceRateLimit, getCorrelationId, getRequestSession } from '@/lib/http/api';
import { assertAuthenticated, assertMfaIfPrivileged, assertPermission } from '@/lib/security/rbac';

export async function GET(request: Request) {
  const corr = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'learning:view');
    const db = getDb();
    const [student] = await db.select({ id: students.id }).from(students)
      .where(and(eq(students.userId, session.sub), eq(students.tenantId, session.tenantId)));
    if (!student) return apiSuccess({ modules: [], results: [] }, 200, corr);
    const ownEnrollments = await db.select({ programId: enrollments.programId }).from(enrollments)
      .where(and(eq(enrollments.studentId, student.id), eq(enrollments.tenantId, session.tenantId),
        eq(enrollments.paymentStatus, 'paid'), inArray(enrollments.status, ['active','completed'])));
    const programIds = [...new Set(ownEnrollments.map(e => e.programId))];
    if (!programIds.length) return apiSuccess({ modules: [], results: [] }, 200, corr);
    const [modules, progress, results] = await Promise.all([
      db.select().from(learningModules).where(inArray(learningModules.programId, programIds)).orderBy(asc(learningModules.sequenceOrder)),
      db.select().from(learningProgress).where(and(eq(learningProgress.studentId, student.id), eq(learningProgress.tenantId, session.tenantId))),
      db.select({ id: assessmentResults.id, assessmentId: assessmentResults.assessmentId,
        score: assessmentResults.score, passed: assessmentResults.passed, feedback: assessmentResults.feedback,
        gradedAt: assessmentResults.gradedAt }).from(assessmentResults)
        .where(and(eq(assessmentResults.studentId, student.id), eq(assessmentResults.tenantId, session.tenantId))),
    ]);
    const complete = new Set(progress.filter(p => p.status === 'completed').map(p => p.moduleId));
    return apiSuccess({ modules: modules.map(m => {
      const locked = !!m.prerequisiteModuleId && !complete.has(m.prerequisiteModuleId);
      return { ...m, locked, contentBody: locked ? null : m.contentBody,
        progressPct: progress.find(p => p.moduleId === m.id)?.progressPct ?? 0 };
    }), results }, 200, corr);
  } catch (err) { return apiError(err, corr); }
}
