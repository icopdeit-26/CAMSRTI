import { and, eq, asc, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { students, enrollments, learningModules, learningProgress, assessments, assessmentResults, learningReleases } from '@/db/schema';
import { apiSuccess, apiError, getRequestSession, getCorrelationId, enforceRateLimit, DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated, assertMfaIfPrivileged, assertPermission } from '@/lib/security/rbac';

export async function GET(request: Request) {
  const correlationId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'learning:view');
    const db = getDb();
    const [student] = await db.select().from(students).where(and(eq(students.userId, session.sub), eq(students.tenantId, session.tenantId)));
    if (!student) throw new DomainValidationError('Student profile required.', 'STUDENT_REQUIRED', 403);
    const active = await db.select().from(enrollments).where(and(eq(enrollments.studentId, student.id), eq(enrollments.tenantId, session.tenantId), eq(enrollments.status, 'active')));
    const ids = [...new Set(active.map(e => e.programId))];
    const allModules = ids.length ? await db.select().from(learningModules).where(inArray(learningModules.programId, ids)).orderBy(asc(learningModules.sequenceOrder)) : [];
    const releases = await db.select().from(learningReleases);
    const modules = allModules.filter(m => { const release = releases.find(r=>r.moduleId===m.id); return !release || active.some(e=>e.cohortId===release.cohortId); });
    const progress = await db.select().from(learningProgress).where(and(eq(learningProgress.studentId, student.id), eq(learningProgress.tenantId, session.tenantId)));
    const completed = new Set(progress.filter(p => p.status === 'completed').map(p => p.moduleId));
    const cohortIds = [...new Set(active.map(e => e.cohortId))];
    const exams = cohortIds.length ? await db.select({ id: assessments.id, title: assessments.title, assessmentType: assessments.assessmentType, scheduledAt: assessments.scheduledAt, maxScore: assessments.maxScore, passingScore: assessments.passingScore }).from(assessments).where(and(eq(assessments.tenantId, session.tenantId), inArray(assessments.cohortId, cohortIds))) : [];
    const examIds = exams.map(e => e.id);
    const results = examIds.length ? await db.select({ assessmentId: assessmentResults.assessmentId, score: assessmentResults.score, passed: assessmentResults.passed, feedback: assessmentResults.feedback }).from(assessmentResults).where(and(eq(assessmentResults.tenantId, session.tenantId), eq(assessmentResults.studentId, student.id), inArray(assessmentResults.assessmentId, examIds))) : [];
    return apiSuccess({ assessments: exams.map(e => ({...e, result: results.find(r => r.assessmentId === e.id) ?? null})), modules: modules.map(m => {
      const unlocked = !m.prerequisiteModuleId || completed.has(m.prerequisiteModuleId);
      return { id: m.id, title: m.title, moduleCode: m.moduleCode, contentType: m.contentType, estimatedMinutes: m.estimatedMinutes, unlocked, contentBody: unlocked ? m.contentBody : null, progressPct: progress.find(p => p.moduleId === m.id)?.progressPct ?? 0 };
    }) }, 200, correlationId);
  } catch (err) { return apiError(err, correlationId); }
}

const progressInput = z.object({ moduleId: z.string().uuid() });
export async function POST(request: Request) {
  const correlationId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'learning:view');
    const parsed = progressInput.safeParse(await request.json());
    if (!parsed.success) throw new DomainValidationError('Invalid module.', 'INVALID_MODULE');
    const db = getDb();
    const [student] = await db.select().from(students).where(and(eq(students.userId, session.sub), eq(students.tenantId, session.tenantId)));
    if (!student) throw new DomainValidationError('Student profile required.', 'STUDENT_REQUIRED', 403);
    const [module] = await db.select().from(learningModules).where(eq(learningModules.id, parsed.data.moduleId));
    if (!module || !['lesson', 'reading', 'video'].includes(module.contentType) || !module.contentBody?.trim()) throw new DomainValidationError('Self-attested completion is unavailable.', 'MODULE_NOT_ELIGIBLE', 403);
    const [enrollment] = await db.select().from(enrollments).where(and(eq(enrollments.studentId, student.id), eq(enrollments.tenantId, session.tenantId), eq(enrollments.programId, module.programId), eq(enrollments.status, 'active')));
    if (!enrollment) throw new DomainValidationError('Active enrollment required.', 'ENROLLMENT_REQUIRED', 403);
    const [release] = await db.select().from(learningReleases).where(eq(learningReleases.moduleId,module.id));
    if (release) {
      const [eligible] = await db.select().from(enrollments).where(and(eq(enrollments.studentId,student.id),eq(enrollments.tenantId,session.tenantId),eq(enrollments.cohortId,release.cohortId),eq(enrollments.programId,module.programId),eq(enrollments.status,'active')));
      if (!eligible) throw new DomainValidationError('Cohort release not available.', 'RELEASE_DENIED',403);
    }
    if (module.prerequisiteModuleId) {
      const [previous] = await db.select().from(learningProgress).where(and(eq(learningProgress.tenantId, session.tenantId), eq(learningProgress.studentId, student.id), eq(learningProgress.moduleId, module.prerequisiteModuleId), eq(learningProgress.status, 'completed')));
      if (!previous) throw new DomainValidationError('Complete prerequisite first.', 'PREREQUISITE_REQUIRED', 409);
    }
    await db.insert(learningProgress).values({ tenantId: session.tenantId, studentId: student.id, moduleId: module.id, status: 'completed', progressPct: 100, completedAt: new Date() }).onConflictDoUpdate({ target: [learningProgress.tenantId, learningProgress.studentId, learningProgress.moduleId], set: { status: 'completed', progressPct: 100, completedAt: sql`coalesce(learning_progress.completed_at, now())`, updatedAt: new Date() } });
    return apiSuccess({ moduleId: module.id, progressPct: 100 }, 200, correlationId);
  } catch (err) { return apiError(err, correlationId); }
}
