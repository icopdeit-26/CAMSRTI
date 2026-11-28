import { z } from 'zod';
import { eq, and, desc } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {
  graduationRecords,
  students,
  enrollments,
  certificates,
  employers,
  jobVacancies,
  alumniProfiles,
  competencyPassports,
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

    const staff = ['super_admin','academy_director','national_academic_manager'].includes(session.roleCode);
    if (staff) assertPermission(session, 'graduation:approve');
    else assertPermission(session, 'career:view');
    const [own] = staff ? [] : await db.select().from(students).where(and(eq(students.userId, session.sub), eq(students.tenantId, session.tenantId)));
    const [gradList, certList, alumniList, passportList] = staff || own ? await Promise.all([
      db.select().from(graduationRecords).where(and(eq(graduationRecords.tenantId, session.tenantId), staff ? undefined : eq(graduationRecords.studentId, own!.id))),
      db.select().from(certificates).where(and(eq(certificates.tenantId, session.tenantId), staff ? undefined : eq(certificates.studentId, own!.id))).orderBy(desc(certificates.issuedAt)),
      db.select().from(alumniProfiles).where(and(eq(alumniProfiles.tenantId, session.tenantId), staff ? undefined : eq(alumniProfiles.studentId, own!.id))),
      db.select().from(competencyPassports).where(and(eq(competencyPassports.tenantId, session.tenantId), staff ? undefined : eq(competencyPassports.studentId, own!.id))),
    ]) : [[],[],[],[]];
    const employerList = staff ? await db.select().from(employers) : [];
    const vacancyList = await db.select().from(jobVacancies).where(eq(jobVacancies.status, 'open'));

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

    const body = await request.json();
    const parsed = issueSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid graduation issuance payload.', 'INVALID_GRADUATION_PAYLOAD');
    }

    const db = getDb();
    const [enrollment] = await db.select().from(enrollments).where(and(eq(enrollments.id, parsed.data.enrollmentId), eq(enrollments.tenantId, session.tenantId)));
    if (!enrollment) throw new DomainValidationError('Enrollment not found in tenant.', 'ENROLLMENT_NOT_FOUND', 404);
    const result = await issueGraduationCertificate(db, {
      enrollmentId: parsed.data.enrollmentId,
      actorUserId: session.sub,
      actorRole: session.roleCode,
    });

    return apiSuccess(result, 201, corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}
