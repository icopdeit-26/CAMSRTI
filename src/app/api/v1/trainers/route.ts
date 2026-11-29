import { eq, desc, and } from 'drizzle-orm';
import { getDb, type AppDatabase } from '@/db/client';
import {withTenantTransaction} from '@/db/tenant-context';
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
  DomainValidationError,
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
  trainerReadScope,
} from '@/lib/security/rbac';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'trainer:view');

    const scope=trainerReadScope(session);
    const readTrainers=async (db:AppDatabase)=>{
    const personal=scope==='personal';
    const national=scope==='national';
    const rawTrainers=personal
      ? await db.select().from(trainers).where(and(eq(trainers.tenantId,session.tenantId),eq(trainers.userId,session.sub)))
      : national ? await db.select().from(trainers) : await db.select().from(trainers).where(eq(trainers.tenantId,session.tenantId));
    const ownTrainer=personal?rawTrainers[0]:undefined;
    if(personal&&rawTrainers.length!==1)throw new DomainValidationError('Unique trainer profile required.','TRAINER_SCOPE_DENIED',403);
    const sanitizedTrainers=rawTrainers.map(t=>sanitizeTrainerForSession(session,t));
    const canCredits=personal||session.permissions.includes('trainer_credits:view');
    const canFees=personal||session.permissions.includes('trainer_fee:view');
    const [certs,rateCards,assignments,timesheets,creditLedger,feeCalcs,paymentsList]=await Promise.all([
      personal&&ownTrainer?db.select().from(trainerCertifications).where(and(eq(trainerCertifications.tenantId,session.tenantId),eq(trainerCertifications.trainerId,ownTrainer.id))):national?db.select().from(trainerCertifications):db.select().from(trainerCertifications).where(eq(trainerCertifications.tenantId,session.tenantId)),
      canFees&&!personal?(national?db.select().from(trainerRateCards):db.select().from(trainerRateCards).where(eq(trainerRateCards.tenantId,session.tenantId))):Promise.resolve([]),
      personal&&ownTrainer?db.select().from(trainerAssignments).where(and(eq(trainerAssignments.tenantId,session.tenantId),eq(trainerAssignments.trainerId,ownTrainer.id))):national?db.select().from(trainerAssignments).orderBy(desc(trainerAssignments.createdAt)):db.select().from(trainerAssignments).where(eq(trainerAssignments.tenantId,session.tenantId)),
      personal&&ownTrainer?db.select().from(trainerTimesheets).where(and(eq(trainerTimesheets.tenantId,session.tenantId),eq(trainerTimesheets.trainerId,ownTrainer.id))):national?db.select().from(trainerTimesheets):db.select().from(trainerTimesheets).where(eq(trainerTimesheets.tenantId,session.tenantId)),
      !canCredits?Promise.resolve([]):personal&&ownTrainer?db.select().from(trainerCreditLedger).where(and(eq(trainerCreditLedger.tenantId,session.tenantId),eq(trainerCreditLedger.trainerId,ownTrainer.id))):national?db.select().from(trainerCreditLedger):db.select().from(trainerCreditLedger).where(eq(trainerCreditLedger.tenantId,session.tenantId)),
      !canFees?Promise.resolve([]):personal&&ownTrainer?db.select().from(trainerFeeCalculations).where(and(eq(trainerFeeCalculations.tenantId,session.tenantId),eq(trainerFeeCalculations.trainerId,ownTrainer.id))):national?db.select().from(trainerFeeCalculations):db.select().from(trainerFeeCalculations).where(eq(trainerFeeCalculations.tenantId,session.tenantId)),
      !canFees?Promise.resolve([]):personal&&ownTrainer?db.select().from(trainerPayments).where(and(eq(trainerPayments.tenantId,session.tenantId),eq(trainerPayments.trainerId,ownTrainer.id))):national?db.select().from(trainerPayments):db.select().from(trainerPayments).where(eq(trainerPayments.tenantId,session.tenantId)),
    ]);
    const safeAssignments=canFees?assignments:assignments.map(a=>({...a,rateCardSnapshot:null,plannedFee:null,rateCardId:null}));

    return apiSuccess(
      {
        trainers: sanitizedTrainers,
        certifications: certs,
        rateCards,
        assignments: safeAssignments,
        timesheets,
        creditLedger,
        feeCalculations: feeCalcs,
        payments: paymentsList,
      },
      200,
      corrId
    );
    };
    return scope==='national' ? await readTrainers(getDb()) : await withTenantTransaction(getDb(),session.tenantId,readTrainers);
  } catch (err) {
    return apiError(err, corrId);
  }
}
