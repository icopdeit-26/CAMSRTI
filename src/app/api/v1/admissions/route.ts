import { withAtomicMutation } from '@/db/atomic';
import { z } from 'zod';
import { and, eq, desc } from 'drizzle-orm';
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
import { validateAdmissionReview } from '@/engines/admission-policy';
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
  action: z.enum(['apply', 'review', 'convert_to_enrollment']),
  // apply fields
  applicantName: z.string().min(2).optional(),
  applicantEmail: z.string().email().optional(),
  applicantPhone: z.string().min(6).optional(),
  programCode: z.string().optional(),
  educationBackground: z.string().optional(),
  priorExperienceYears: z.number().int().min(0).optional(),
  placementTestScore: z.number().min(0).max(100).optional(),
  decision: z.enum(['approve', 'reject']).optional(),
  documentsVerified: z.boolean().optional(),
  reviewReason: z.string().trim().min(4).max(1000).optional(),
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

    return await withAtomicMutation(async db => {

    if (parsed.data.action === 'apply') {
      assertPermission(session, 'admission:view');
      if (!parsed.data.applicantName || !parsed.data.applicantEmail || !parsed.data.applicantPhone || !parsed.data.programCode) {
        throw new DomainValidationError('Missing required applicant fields.', 'MISSING_APPLICANT_FIELDS');
      }
      if (!['super_admin','academy_director','national_academic_manager','admission_officer','academic_administrator','partner_administrator'].includes(session.roleCode)) {
        throw new DomainValidationError('Role cannot create applications.', 'ADMISSION_CREATE_DENIED', 403);
      }
      const [program] = await db.select({ id: programs.id }).from(programs).where(and(eq(programs.code, parsed.data.programCode), eq(programs.status, 'published')));
      if (!program) throw new DomainValidationError('Published program not found.', 'PROGRAM_NOT_FOUND', 404);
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
          placementTestScore: null,
          documentsVerified: 'pending',
          status: 'submitted',
          metadata: { makerUserId: session.sub },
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

    if (parsed.data.action === 'review') {
      assertPermission(session, 'admission:approve');
      const { admissionId, decision, documentsVerified, placementTestScore, reviewReason } = parsed.data;
      if (!admissionId || !decision || !reviewReason) throw new DomainValidationError('Review ID, decision and reason are required.', 'REVIEW_FIELDS_REQUIRED');
      const [app] = await db.select().from(admissionApplications)
        .where(and(eq(admissionApplications.id, admissionId), eq(admissionApplications.tenantId, session.tenantId)));
      if (!app) throw new DomainValidationError('Application not found in current tenant.', 'ADMISSION_NOT_FOUND', 404);
      const status = validateAdmissionReview({ status: app.status, maker: app.metadata.makerUserId, reviewer: session.sub, decision, documentsVerified: documentsVerified === true, score: placementTestScore });
      const [updated] = await db.update(admissionApplications).set({
        status, documentsVerified: documentsVerified ? 'verified' : 'pending',
        placementTestScore: placementTestScore === undefined ? null : String(placementTestScore),
        reviewedBy: session.sub, reviewedAt: new Date(), updatedAt: new Date(),
        metadata: { ...app.metadata, reviewReason },
      }).where(and(eq(admissionApplications.id, app.id), eq(admissionApplications.tenantId, session.tenantId), eq(admissionApplications.status, 'submitted'))).returning();
      if (!updated) throw new DomainValidationError('Application changed; refresh before review.', 'ADMISSION_REVIEW_CONFLICT', 409);
      await recordAuditEvent(db, { tenantId: session.tenantId, actorUserId: session.sub, actorRole: session.roleCode, action: 'admission.application.reviewed', entityType: 'admission_application', entityId: app.id, payload: { status, documentsVerified } });
      return apiSuccess(updated, 200, corrId);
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
    assertTenantAccess(session, app.tenantId);

    const result = await convertAdmissionToEnrollment(db, {
      admissionId: parsed.data.admissionId,
      cohortId: parsed.data.cohortId,
      discountAmount: parsed.data.discountAmount,
      actorUserId: session.sub,
      actorRole: session.roleCode,
    });

    return apiSuccess(result, 201, corrId);
    });
  } catch (err) {
    return apiError(err, corrId);
  }
}
