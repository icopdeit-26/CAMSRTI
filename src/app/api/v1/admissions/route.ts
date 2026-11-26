import { z } from 'zod';
import { eq, desc } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { admissionApplications, enrollments, students, cohorts, programs } from '@/db/schema';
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
} from '@/lib/security/rbac';
import { convertAdmissionToEnrollment } from '@/engines/enterprise-workflows';
import { recordAuditEvent } from '@/lib/security/audit';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'admission:view');

    const db = getDb();
    const applications = session.isHeadquarters
      ? await db.select().from(admissionApplications).orderBy(desc(admissionApplications.createdAt))
      : await db
          .select()
          .from(admissionApplications)
          .where(eq(admissionApplications.tenantId, session.tenantId))
          .orderBy(desc(admissionApplications.createdAt));

    const enrollmentList = session.isHeadquarters
      ? await db.select().from(enrollments).orderBy(desc(enrollments.enrolledAt))
      : await db
          .select()
          .from(enrollments)
          .where(eq(enrollments.tenantId, session.tenantId))
          .orderBy(desc(enrollments.enrolledAt));

    const studentList = session.isHeadquarters
      ? await db.select().from(students)
      : await db.select().from(students).where(eq(students.tenantId, session.tenantId));

    const cohortList = session.isHeadquarters
      ? await db.select().from(cohorts)
      : await db.select().from(cohorts).where(eq(cohorts.tenantId, session.tenantId));

    const programList = await db.select().from(programs);

    return apiSuccess(
      {
        applications,
        enrollments: enrollmentList,
        students: studentList,
        cohorts: cohortList,
        programs: programList,
      },
      200,
      corrId
    );
  } catch (err) {
    return apiError(err, corrId);
  }
}

const admissionCreateSchema = z.object({
  action: z.enum(['apply', 'convert_to_enrollment']),
  // apply fields
  applicantName: z.string().min(2).optional(),
  applicantEmail: z.string().email().optional(),
  applicantPhone: z.string().min(6).optional(),
  programCode: z.string().optional(),
  educationBackground: z.string().optional(),
  priorExperienceYears: z.number().int().min(0).optional(),
  placementTestScore: z.number().min(0).max(100).optional(),
  // convert_to_enrollment fields
  admissionId: z.string().uuid().optional(),
  cohortId: z.string().uuid().optional(),
  discountAmount: z.number().min(0).optional(),
});

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);

    const body = await request.json();
    const parsed = admissionCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid admission payload.', 'INVALID_ADMISSION_PAYLOAD');
    }

    const db = getDb();

    if (parsed.data.action === 'apply') {
      assertPermission(session, 'admission:view');
      if (!parsed.data.applicantName || !parsed.data.applicantEmail || !parsed.data.applicantPhone || !parsed.data.programCode) {
        throw new DomainValidationError('Missing required applicant fields.', 'MISSING_APPLICANT_FIELDS');
      }
      const applicationNumber = `ADM-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;
      const [created] = await db
        .insert(admissionApplications)
        .values({
          tenantId: session.tenantId,
          applicationNumber,
          applicantName: parsed.data.applicantName,
          applicantEmail: parsed.data.applicantEmail.toLowerCase(),
          applicantPhone: parsed.data.applicantPhone,
          programCode: parsed.data.programCode,
          educationBackground: parsed.data.educationBackground ?? null,
          priorExperienceYears: parsed.data.priorExperienceYears ?? 0,
          placementTestScore: parsed.data.placementTestScore ? String(parsed.data.placementTestScore) : null,
          documentsVerified: 'verified',
          status: 'approved',
        })
        .returning();

      await recordAuditEvent(db, {
        tenantId: session.tenantId,
        actorUserId: session.sub,
        actorRole: session.roleCode,
        action: 'admission.application.created',
        entityType: 'admission_application',
        entityId: created?.id,
        payload: { applicationNumber, programCode: parsed.data.programCode },
      });

      return apiSuccess(created, 201, corrId);
    }

    // convert_to_enrollment
    assertPermission(session, 'enrollment:create');
    if (!parsed.data.admissionId || !parsed.data.cohortId) {
      throw new DomainValidationError('admissionId and cohortId are required.', 'MISSING_ENROLLMENT_IDS');
    }

    const [app] = await db
      .select()
      .from(admissionApplications)
      .where(eq(admissionApplications.id, parsed.data.admissionId));
    if (!app) {
      throw new DomainValidationError('Admission application not found.', 'ADMISSION_NOT_FOUND');
    }
    assertTenantAccess(session, app.tenantId, { allowHqReadConsolidation: true });

    const result = await convertAdmissionToEnrollment(db, {
      admissionId: parsed.data.admissionId,
      cohortId: parsed.data.cohortId,
      discountAmount: parsed.data.discountAmount,
      actorUserId: session.sub,
      actorRole: session.roleCode,
    });

    return apiSuccess(result, 201, corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}
