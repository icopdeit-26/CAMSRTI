import { z } from 'zod';
import { eq, desc } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {
  graduationRecords,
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

    const [gradList, certList, employerList, vacancyList, alumniList, passportList] =
      await Promise.all([
        session.isHeadquarters
          ? db.select().from(graduationRecords)
          : db
              .select()
              .from(graduationRecords)
              .where(eq(graduationRecords.tenantId, session.tenantId)),
        session.isHeadquarters
          ? db.select().from(certificates).orderBy(desc(certificates.issuedAt))
          : db.select().from(certificates).where(eq(certificates.tenantId, session.tenantId)),
        db.select().from(employers),
        db.select().from(jobVacancies),
        session.isHeadquarters
          ? db.select().from(alumniProfiles)
          : db.select().from(alumniProfiles).where(eq(alumniProfiles.tenantId, session.tenantId)),
        session.isHeadquarters
          ? db.select().from(competencyPassports)
          : db
              .select()
              .from(competencyPassports)
              .where(eq(competencyPassports.tenantId, session.tenantId)),
      ]);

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
