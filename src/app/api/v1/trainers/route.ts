import { eq, and } from 'drizzle-orm';
import { getDb, type AppDatabase } from '@/db/client';
import {readAuthorizedTenantScopes} from '@/db/tenant-context';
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
    const readTrainers=async (db:AppDatabase,tenantId:string)=>{
    const personal=scope==='personal';
    const rawTrainers=personal
      ? await db.select().from(trainers).where(and(eq(trainers.tenantId,tenantId),eq(trainers.userId,session.sub)))
      : await db.select().from(trainers).where(eq(trainers.tenantId,tenantId));
    const ownTrainer=personal?rawTrainers[0]:undefined;
    if(personal&&rawTrainers.length!==1)throw new DomainValidationError('Unique trainer profile required.','TRAINER_SCOPE_DENIED',403);
    const sanitizedTrainers=rawTrainers.map(t=>sanitizeTrainerForSession(session,t));
    const canCredits=personal||session.permissions.includes('trainer_credits:view');
    const canFees=personal||session.permissions.includes('trainer_fee:view');
    const [certs,rateCards,assignments,timesheets,creditLedger,feeCalcs,paymentsList]=await Promise.all([
      personal&&ownTrainer?db.select().from(trainerCertifications).where(and(eq(trainerCertifications.tenantId,tenantId),eq(trainerCertifications.trainerId,ownTrainer.id))):db.select().from(trainerCertifications).where(eq(trainerCertifications.tenantId,tenantId)),
      canFees&&!personal?(db.select().from(trainerRateCards).where(eq(trainerRateCards.tenantId,tenantId))):Promise.resolve([]),
      personal&&ownTrainer?db.select().from(trainerAssignments).where(and(eq(trainerAssignments.tenantId,tenantId),eq(trainerAssignments.trainerId,ownTrainer.id))):db.select().from(trainerAssignments).where(eq(trainerAssignments.tenantId,tenantId)),
      personal&&ownTrainer?db.select().from(trainerTimesheets).where(and(eq(trainerTimesheets.tenantId,tenantId),eq(trainerTimesheets.trainerId,ownTrainer.id))):db.select().from(trainerTimesheets).where(eq(trainerTimesheets.tenantId,tenantId)),
      !canCredits?Promise.resolve([]):personal&&ownTrainer?db.select().from(trainerCreditLedger).where(and(eq(trainerCreditLedger.tenantId,tenantId),eq(trainerCreditLedger.trainerId,ownTrainer.id))):db.select().from(trainerCreditLedger).where(eq(trainerCreditLedger.tenantId,tenantId)),
      !canFees?Promise.resolve([]):personal&&ownTrainer?db.select().from(trainerFeeCalculations).where(and(eq(trainerFeeCalculations.tenantId,tenantId),eq(trainerFeeCalculations.trainerId,ownTrainer.id))):db.select().from(trainerFeeCalculations).where(eq(trainerFeeCalculations.tenantId,tenantId)),
      !canFees?Promise.resolve([]):personal&&ownTrainer?db.select().from(trainerPayments).where(and(eq(trainerPayments.tenantId,tenantId),eq(trainerPayments.trainerId,ownTrainer.id))):db.select().from(trainerPayments).where(eq(trainerPayments.tenantId,tenantId)),
    ]);
    const safeAssignments=assignments.map(a=>({...a,rateCardSnapshot:canFees?a.rateCardSnapshot:null,plannedFee:canFees?a.plannedFee:null,rateCardId:canFees?a.rateCardId:null}));

    return {trainers:sanitizedTrainers,certifications:certs,rateCards,assignments:safeAssignments,timesheets,creditLedger,feeCalculations:feeCalcs,payments:paymentsList};
    };
    const batches=await readAuthorizedTenantScopes(getDb(),session,'trainer',readTrainers);
    return apiSuccess({
      trainers:batches.flatMap(b=>b.trainers),certifications:batches.flatMap(b=>b.certifications),
      rateCards:batches.flatMap(b=>b.rateCards),assignments:batches.flatMap(b=>b.assignments).sort((a,b)=>b.createdAt.getTime()-a.createdAt.getTime()),
      timesheets:batches.flatMap(b=>b.timesheets),creditLedger:batches.flatMap(b=>b.creditLedger),
      feeCalculations:batches.flatMap(b=>b.feeCalculations),payments:batches.flatMap(b=>b.payments),
    },200,corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}
