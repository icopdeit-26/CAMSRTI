import {canAccessReleasedModule} from '@/lib/learning/release-scope';
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { withAtomicMutation } from '@/db/atomic';
import { recordAuditEvent } from '@/lib/security/audit';
import { getDb } from '@/db/client';
import {withTenantTransaction,setTenantContext} from '@/db/tenant-context';
import { students, enrollments, cohorts, learningModules, learningProgress, assessmentResults, learningReleases, assessments } from '@/db/schema';
import { apiError, apiSuccess, enforceRateLimit, getCorrelationId, getRequestSession, DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated, assertMfaIfPrivileged, assertPermission } from '@/lib/security/rbac';

export async function GET(request: Request) {
  const corr = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'learning:view');
    return await withTenantTransaction(getDb(),session.tenantId,async db=>{
    const [student] = await db.select({ id: students.id }).from(students)
      .where(and(eq(students.userId, session.sub), eq(students.tenantId, session.tenantId)));
    if (!student) return apiSuccess({ modules: [], results: [] }, 200, corr);
    const ownEnrollments = await db.select({ programId: enrollments.programId, cohortId: enrollments.cohortId, curriculumVersion: cohorts.curriculumVersion }).from(enrollments).innerJoin(cohorts,and(eq(cohorts.id,enrollments.cohortId),eq(cohorts.tenantId,enrollments.tenantId)))
      .where(and(eq(enrollments.studentId, student.id), eq(enrollments.tenantId, session.tenantId),
        eq(enrollments.paymentStatus, 'paid'), inArray(enrollments.status, ['active','completed'])));
    const programIds = [...new Set(ownEnrollments.map(e => e.programId))];
    if (!programIds.length) return apiSuccess({ modules: [], results: [] }, 200, corr);
    const [allModules, progress, results] = await Promise.all([
      db.select().from(learningModules).where(and(inArray(learningModules.programId, programIds),eq(learningModules.publicationStatus,'published'),or(...ownEnrollments.map(e=>and(eq(learningModules.programId,e.programId),or(isNull(learningModules.curriculumVersion),eq(learningModules.curriculumVersion,e.curriculumVersion))))))).orderBy(asc(learningModules.sequenceOrder)),
      db.select().from(learningProgress).where(and(eq(learningProgress.studentId, student.id), eq(learningProgress.tenantId, session.tenantId))),
      db.select({ id: assessmentResults.id, assessmentId: assessmentResults.assessmentId,
        score: assessmentResults.score, passed: assessmentResults.passed, feedback: assessmentResults.feedback,
        gradedAt: assessmentResults.gradedAt }).from(assessmentResults)
        .where(and(eq(assessmentResults.studentId, student.id), eq(assessmentResults.tenantId, session.tenantId))),
    ]);
    const releaseRows = allModules.length ? await db.select().from(learningReleases).where(inArray(learningReleases.moduleId,allModules.map(m=>m.id))) : [];
    const modules = allModules.filter(m=>{const release=releaseRows.find(r=>r.moduleId===m.id);return canAccessReleasedModule(m,release,ownEnrollments);});
    const exams=await db.select({id:assessments.id,title:assessments.title,assessmentType:assessments.assessmentType,scheduledAt:assessments.scheduledAt,maxScore:assessments.maxScore,passingScore:assessments.passingScore}).from(assessments).where(and(eq(assessments.tenantId,session.tenantId),inArray(assessments.cohortId,ownEnrollments.map(e=>e.cohortId)),inArray(assessments.publicationStatus,['legacy','published'])));
    const scopedResults=results.filter(r=>exams.some(e=>e.id===r.assessmentId));
    const complete = new Set(progress.filter(p => p.status === 'completed').map(p => p.moduleId));
    return apiSuccess({ modules: modules.map(m => {
      const locked = !!m.prerequisiteModuleId && !complete.has(m.prerequisiteModuleId);
      return { ...m, locked, unlocked: !locked, contentBody: locked ? null : m.contentBody,
        progressPct: progress.find(p => p.moduleId === m.id)?.progressPct ?? 0 };
    }), results:scopedResults, assessments:exams.map(e=>({...e,result:scopedResults.find(r=>r.assessmentId===e.id)??null})) }, 200, corr);
    });
  } catch (err) { return apiError(err, corr); }
}

export async function POST(request: Request) {
  const corr = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session); assertMfaIfPrivileged(session); assertPermission(session,'learning:view');
    if (session.roleCode !== 'student') throw new DomainValidationError('Student role required.', 'STUDENT_ROLE_REQUIRED',403);
    const parsed = z.object({ moduleId:z.string().uuid(), progressPct:z.number().int().min(1).max(100).default(100) }).safeParse(await request.json());
    if (!parsed.success) throw new DomainValidationError('Invalid learning progress.', 'INVALID_PROGRESS');
    return await withAtomicMutation(async db => {
      await setTenantContext(db,session.tenantId);
      const [student] = await db.select().from(students).where(and(eq(students.userId,session.sub),eq(students.tenantId,session.tenantId)));
      if (!student) throw new DomainValidationError('Student profile not found.', 'STUDENT_NOT_FOUND',404);
      const [module] = await db.select().from(learningModules).where(eq(learningModules.id,parsed.data.moduleId));
      if (!module || module.publicationStatus !== 'published') throw new DomainValidationError('Module not found.', 'MODULE_NOT_FOUND',404);
      const [release] = await db.select().from(learningReleases).where(eq(learningReleases.moduleId,module.id));
      if(module.moduleCode.startsWith('REL-')&&!release)throw new DomainValidationError('Scoped release unavailable.','MODULE_NOT_FOUND',404);
      const [enrollment] = await db.select({id:enrollments.id}).from(enrollments).innerJoin(cohorts,and(eq(cohorts.id,enrollments.cohortId),eq(cohorts.tenantId,enrollments.tenantId))).where(and(eq(enrollments.studentId,student.id),eq(enrollments.tenantId,session.tenantId),eq(enrollments.programId,module.programId),eq(enrollments.paymentStatus,'paid'),eq(enrollments.status,'active'),module.curriculumVersion ? eq(cohorts.curriculumVersion,module.curriculumVersion) : undefined,release ? eq(enrollments.cohortId,release.cohortId) : undefined));
      if (!enrollment) throw new DomainValidationError('Active paid enrollment required.', 'ENROLLMENT_REQUIRED',403);
      if (!['lesson','reading','video'].includes(module.contentType) || !module.contentBody?.trim()) throw new DomainValidationError('Assessment or lab completion requires verified evidence.', 'VERIFIED_COMPLETION_REQUIRED',409);
      const scope = and(eq(learningProgress.tenantId,session.tenantId),eq(learningProgress.studentId,student.id));
      if (module.prerequisiteModuleId) {
        const [prereq] = await db.select().from(learningProgress).where(and(scope,eq(learningProgress.moduleId,module.prerequisiteModuleId),eq(learningProgress.status,'completed')));
        if (!prereq) throw new DomainValidationError('Complete prerequisite first.', 'PREREQUISITE_REQUIRED',409);
      }
      const [prior] = await db.select().from(learningProgress).where(and(scope,eq(learningProgress.moduleId,module.id)));
      const pct=parsed.data.progressPct;
      if (prior && prior.progressPct >= pct) return apiSuccess(prior,200,corr);
      const patch={progressPct:pct,status:pct===100?'completed':'in_progress',completedAt:pct===100?new Date():null,updatedAt:new Date()};
      const [row]=prior ? await db.update(learningProgress).set(patch).where(eq(learningProgress.id,prior.id)).returning() :
        await db.insert(learningProgress).values({...patch,tenantId:session.tenantId,studentId:student.id,moduleId:module.id}).returning();
      await recordAuditEvent(db,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'learning.progress.recorded',entityType:'learning_progress',entityId:row?.id,payload:{moduleId:module.id,progressPct:pct}});
      return apiSuccess(row,200,corr);
    });
  } catch(err) {return apiError(err,corr);}
}
