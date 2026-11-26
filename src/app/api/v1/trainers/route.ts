import { eq, desc } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {
  trainers,
  trainerCertifications,
  trainerRateCards,
  trainerAssignments,
  trainerTimesheets,
  trainerCreditLedger,
  trainerFeeCalculations,
  trainerPayments,
} from '@/db/schema';
import {
  apiError,
  apiSuccess,
  enforceRateLimit,
  getCorrelationId,
  getRequestSession,
} from '@/lib/http/api';
import {
  assertAuthenticated,
  assertMfaIfPrivileged,
  assertPermission,
  sanitizeTrainerForSession,
} from '@/lib/security/rbac';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'trainer:view');

    const db = getDb();
    const isPersonalTrainerRole = ['trainer', 'lead_trainer', 'lab_instructor', 'teaching_assistant', 'mentor', 'assessor', 'examination_proctor'].includes(
      session.roleCode
    );

    const rawTrainers = await db.select().from(trainers);
    const sanitizedTrainers = rawTrainers.map((t) => sanitizeTrainerForSession(session, t));

    const ownTrainer = rawTrainers.find((t) => t.userId === session.sub);

    const [certs, rateCards, assignments, timesheets, creditLedger, feeCalcs, paymentsList] =
      await Promise.all([
        db.select().from(trainerCertifications),
        db.select().from(trainerRateCards),
        session.isHeadquarters && !isPersonalTrainerRole
          ? db.select().from(trainerAssignments).orderBy(desc(trainerAssignments.createdAt))
          : isPersonalTrainerRole && ownTrainer
            ? db
                .select()
                .from(trainerAssignments)
                .where(eq(trainerAssignments.trainerId, ownTrainer.id))
            : db
                .select()
                .from(trainerAssignments)
                .where(eq(trainerAssignments.tenantId, session.tenantId)),
        isPersonalTrainerRole && ownTrainer
          ? db.select().from(trainerTimesheets).where(eq(trainerTimesheets.trainerId, ownTrainer.id))
          : session.isHeadquarters
            ? db.select().from(trainerTimesheets).orderBy(desc(trainerTimesheets.createdAt))
            : db.select().from(trainerTimesheets).where(eq(trainerTimesheets.tenantId, session.tenantId)),
        isPersonalTrainerRole && ownTrainer
          ? db
              .select()
              .from(trainerCreditLedger)
              .where(eq(trainerCreditLedger.trainerId, ownTrainer.id))
              .orderBy(desc(trainerCreditLedger.postedAt))
          : session.isHeadquarters
            ? db.select().from(trainerCreditLedger).orderBy(desc(trainerCreditLedger.postedAt))
            : db
                .select()
                .from(trainerCreditLedger)
                .where(eq(trainerCreditLedger.tenantId, session.tenantId)),
        isPersonalTrainerRole && ownTrainer
          ? db
              .select()
              .from(trainerFeeCalculations)
              .where(eq(trainerFeeCalculations.trainerId, ownTrainer.id))
              .orderBy(desc(trainerFeeCalculations.createdAt))
          : session.isHeadquarters
            ? db.select().from(trainerFeeCalculations).orderBy(desc(trainerFeeCalculations.createdAt))
            : db
                .select()
                .from(trainerFeeCalculations)
                .where(eq(trainerFeeCalculations.tenantId, session.tenantId)),
        isPersonalTrainerRole && ownTrainer
          ? db.select().from(trainerPayments).where(eq(trainerPayments.trainerId, ownTrainer.id))
          : session.isHeadquarters
            ? db.select().from(trainerPayments)
            : db.select().from(trainerPayments).where(eq(trainerPayments.tenantId, session.tenantId)),
      ]);

    return apiSuccess(
      {
        trainers: sanitizedTrainers,
        certifications: certs,
        rateCards,
        assignments,
        timesheets,
        creditLedger,
        feeCalculations: feeCalcs,
        payments: paymentsList,
      },
      200,
      corrId
    );
  } catch (err) {
    return apiError(err, corrId);
  }
}
