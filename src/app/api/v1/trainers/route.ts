import { eq, desc, and, inArray } from 'drizzle-orm';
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

    const rawTrainers = session.isHeadquarters && !isPersonalTrainerRole ? await db.select().from(trainers) : await db.select().from(trainers).where(eq(trainers.tenantId,session.tenantId));
    const sanitizedTrainers = rawTrainers.filter(t=>!isPersonalTrainerRole || t.userId===session.sub).map((t) => sanitizeTrainerForSession(session, t));

    const ownTrainer = rawTrainers.find((t) => t.userId === session.sub);

    if (isPersonalTrainerRole && !ownTrainer) return apiSuccess({trainers:[],certifications:[],rateCards:[],assignments:[],timesheets:[],creditLedger:[],feeCalculations:[],payments:[]},200,corrId);
    const visibleIds = sanitizedTrainers.map(t=>t.id);
    const [certs, rateCards, assignments, timesheets, creditLedger, feeCalcs, paymentsList] =
      await Promise.all([
        visibleIds.length ? db.select().from(trainerCertifications).where(inArray(trainerCertifications.trainerId,visibleIds)) : Promise.resolve([]),
        isPersonalTrainerRole ? Promise.resolve([]) : db.select().from(trainerRateCards).where(eq(trainerRateCards.tenantId,session.tenantId)),
        session.isHeadquarters && !isPersonalTrainerRole
          ? db.select().from(trainerAssignments).orderBy(desc(trainerAssignments.createdAt))
          : isPersonalTrainerRole && ownTrainer
            ? db
                .select()
                .from(trainerAssignments)
                .where(and(eq(trainerAssignments.trainerId, ownTrainer.id),eq(trainerAssignments.tenantId,session.tenantId)))
            : db
                .select()
                .from(trainerAssignments)
                .where(eq(trainerAssignments.tenantId, session.tenantId)),
        isPersonalTrainerRole && ownTrainer
          ? db.select().from(trainerTimesheets).where(and(eq(trainerTimesheets.trainerId, ownTrainer.id),eq(trainerTimesheets.tenantId,session.tenantId)))
          : session.isHeadquarters
            ? db.select().from(trainerTimesheets).orderBy(desc(trainerTimesheets.createdAt))
            : db.select().from(trainerTimesheets).where(eq(trainerTimesheets.tenantId, session.tenantId)),
        isPersonalTrainerRole && ownTrainer
          ? db
              .select()
              .from(trainerCreditLedger)
              .where(and(eq(trainerCreditLedger.trainerId, ownTrainer.id),eq(trainerCreditLedger.tenantId,session.tenantId)))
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
              .where(and(eq(trainerFeeCalculations.trainerId, ownTrainer.id),eq(trainerFeeCalculations.tenantId,session.tenantId)))
              .orderBy(desc(trainerFeeCalculations.createdAt))
          : session.isHeadquarters
            ? db.select().from(trainerFeeCalculations).orderBy(desc(trainerFeeCalculations.createdAt))
            : db
                .select()
                .from(trainerFeeCalculations)
                .where(eq(trainerFeeCalculations.tenantId, session.tenantId)),
        isPersonalTrainerRole && ownTrainer
          ? db.select().from(trainerPayments).where(and(eq(trainerPayments.trainerId, ownTrainer.id),eq(trainerPayments.tenantId,session.tenantId)))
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
