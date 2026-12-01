import { withAtomicMutation } from '@/db/atomic';
import { setTenantContext, withTenantTransaction, readAuthorizedTenantScopes } from '@/db/tenant-context';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {
  graduationRecords,
  certificates,
  employers,
  jobVacancies,
  alumniProfiles,
  competencyPassports,
  students,
  enrollments,
} from '@/db/schema';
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
  assertTenantAccess,
  businessReadScope,
} from '@/lib/security/rbac';
import { issueGraduationCertificate } from '@/engines/operations-service';
import { verifyCertificatePublic } from '@/engines/enterprise-workflows';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const { searchParams } = new URL(request.url);
    const verifyCode = searchParams.get('verify');
    const db = getDb();

    // Public certificate verification endpoint (no auth required for public QR verification)
    if (verifyCode) {
      const verified = await verifyCertificatePublic(db, verifyCode);
      if (!verified) {
        throw new DomainValidationError('Certificate verification code not found.', 'CERTIFICATE_NOT_FOUND', 404);
      }
      return apiSuccess(verified, 200, corrId);
    }

    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);

    const selfService = ['student', 'alumni', 'employer'].includes(session.roleCode);
    if (selfService) {
      assertPermission(session,'career:view');
      const vacancies = await db.select({ id: jobVacancies.id, title: jobVacancies.title, specializationTrack: jobVacancies.specializationTrack, location: jobVacancies.location, employmentType: jobVacancies.employmentType, status: jobVacancies.status })
        .from(jobVacancies).innerJoin(employers, eq(jobVacancies.employerId, employers.id))
        .where(and(eq(jobVacancies.status, 'open'), eq(employers.verified, true)));
      if (session.roleCode === 'employer') return apiSuccess({ vacancies }, 200, corrId);
      return await withTenantTransaction(db, session.tenantId, async db => {
        const [student] = await db.select({ id: students.id }).from(students)
          .where(and(eq(students.userId, session.sub), eq(students.tenantId, session.tenantId)));
        if (!student) return apiSuccess({ vacancies, graduationRecords: [], certificates: [], competencyPassports: [], alumni: [] }, 200, corrId);
        const [gradList, certList, passportList, alumniList] = await Promise.all([
          db.select({ id: graduationRecords.id, enrollmentId: graduationRecords.enrollmentId, cohortId: graduationRecords.cohortId, programId: graduationRecords.programId, attendancePct: graduationRecords.attendancePct, finalScore: graduationRecords.finalScore, capstonePassed: graduationRecords.capstonePassed, tuitionCleared: graduationRecords.tuitionCleared, eligibilityStatus: graduationRecords.eligibilityStatus, graduatedAt: graduationRecords.graduatedAt }).from(graduationRecords).where(and(eq(graduationRecords.tenantId, session.tenantId), eq(graduationRecords.studentId, student.id))),
          db.select().from(certificates).where(and(eq(certificates.tenantId, session.tenantId), eq(certificates.studentId, student.id))),
          db.select().from(competencyPassports).where(and(eq(competencyPassports.tenantId, session.tenantId), eq(competencyPassports.studentId, student.id))),
          db.select().from(alumniProfiles).where(and(eq(alumniProfiles.tenantId, session.tenantId), eq(alumniProfiles.studentId, student.id))),
        ]);
        return apiSuccess({ vacancies, graduationRecords: gradList, certificates: certList, competencyPassports: passportList, alumni: alumniList }, 200, corrId);
      });
    }
    assertPermission(session, 'graduation:approve');
    const readGraduation = async (tx: typeof db, tenantId: string) => {
      const [gradList, certList, alumniList, passportList] = await Promise.all([
        tx.select().from(graduationRecords).where(eq(graduationRecords.tenantId, tenantId)),
        tx.select().from(certificates).where(eq(certificates.tenantId, tenantId)),
        tx.select().from(alumniProfiles).where(eq(alumniProfiles.tenantId, tenantId)),
        tx.select().from(competencyPassports).where(eq(competencyPassports.tenantId, tenantId)),
      ]);
      return {gradList, certList, alumniList, passportList};
    };
    const national = session.permissions.includes('graduation:approve') && businessReadScope(session, 'academic') === 'national';
    const scoped = national
      ? await readAuthorizedTenantScopes(db, session, 'academic', readGraduation)
      : [await withTenantTransaction(db, session.tenantId, tx => readGraduation(tx, session.tenantId))];
    const gradList = scoped.flatMap(r => r.gradList);
    const certList = scoped.flatMap(r => r.certList).sort((a,b) => (b.issuedAt?.getTime() ?? 0)-(a.issuedAt?.getTime() ?? 0));
    const alumniList = scoped.flatMap(r => r.alumniList);
    const passportList = scoped.flatMap(r => r.passportList);
    const [employerList, vacancyList] = await Promise.all([db.select().from(employers), db.select().from(jobVacancies)]);

    return apiSuccess(
      {
        graduationRecords: gradList,
        certificates: certList,
        employers: employerList,
        vacancies: vacancyList,
        alumni: alumniList,
        competencyPassports: passportList,
      },
      200,
      corrId
    );
  } catch (err) {
    return apiError(err, corrId);
  }
}

const issueSchema = z.object({
  enrollmentId: z.string().uuid(),
});

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'graduation:approve');
    if(!session.permissions.includes('graduation:approve'))throw new DomainValidationError('Explicit graduation approval permission required.','GRADUATION_APPROVAL_DENIED',403);

    const body = await request.json();
    const parsed = issueSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid graduation issuance payload.', 'INVALID_GRADUATION_PAYLOAD');
    }

    return await withAtomicMutation(async db => {
    await setTenantContext(db, session.tenantId);
    const [enrollment] = await db.select({ tenantId: enrollments.tenantId }).from(enrollments).where(and(eq(enrollments.id, parsed.data.enrollmentId), eq(enrollments.tenantId, session.tenantId)));
    if (!enrollment) throw new DomainValidationError('Enrollment not found.', 'ENROLLMENT_NOT_FOUND', 404);
    assertTenantAccess(session, enrollment.tenantId);
    const result = await issueGraduationCertificate(db, {
      enrollmentId: parsed.data.enrollmentId,
      actorUserId: session.sub,
      actorRole: session.roleCode,
    });

    return apiSuccess(result, 201, corrId);
    });
  } catch (err) {
    return apiError(err, corrId);
  }
}
