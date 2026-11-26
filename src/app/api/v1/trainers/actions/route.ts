import { z } from 'zod';
import { getDb } from '@/db/client';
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
  assertFinanceApprovalAuthority,
} from '@/lib/security/rbac';
import {
  assignTrainerToCohort,
  submitAndApproveTimesheet,
  reverseTrainerCreditEntry,
  generateTrainerFeeFromAssignment,
  transitionTrainerFeeStatus,
  recordTrainerPayment,
} from '@/engines/trainer-service';
import { allocateTeamFeePool } from '@/engines/trainer-engine';
import { eq } from 'drizzle-orm';
import { trainerFeeCalculations } from '@/db/schema';

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('assign_trainer'),
    cohortId: z.string().uuid(),
    trainerId: z.string().uuid(),
    role: z.string().min(2),
    startAt: z.string(),
    endAt: z.string(),
    plannedHours: z.number().positive(),
    hoursPerManday: z.number().positive().optional(),
  }),
  z.object({
    action: z.literal('approve_timesheet'),
    assignmentId: z.string().uuid(),
    activityType: z.string().min(2),
    workDate: z.string(),
    rawActualHours: z.number().positive(),
    eligibleHours: z.number().positive(),
    evidenceNotes: z.string().optional(),
    creditWeight: z.number().positive().optional(),
  }),
  z.object({
    action: z.literal('reverse_credit'),
    originalEntryId: z.string().uuid(),
    reason: z.string().min(5),
  }),
  z.object({
    action: z.literal('generate_fee'),
    assignmentId: z.string().uuid(),
    allowanceAmount: z.number().min(0).optional(),
    incentiveAmount: z.number().min(0).optional(),
    reimbursementAmount: z.number().min(0).optional(),
    adjustmentAmount: z.number().min(0).optional(),
    checkBudget: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('transition_fee'),
    feeCalculationId: z.string().uuid(),
    targetStatus: z.string().min(2),
    disputeReason: z.string().optional(),
  }),
  z.object({
    action: z.literal('pay_fee'),
    feeCalculationId: z.string().uuid(),
    idempotencyKey: z.string().min(4),
    amountPaid: z.number().positive(),
    paymentMethod: z.string().optional(),
  }),
  z.object({
    action: z.literal('allocate_team_pool'),
    approvedTeamFeePool: z.number().positive(),
    members: z.array(
      z.object({
        trainerId: z.string().min(1),
        weight: z.number().positive(),
      })
    ),
  }),
]);

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);

    const body = await request.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid trainer action payload.', 'INVALID_TRAINER_ACTION');
    }

    const db = getDb();
    const data = parsed.data;

    switch (data.action) {
      case 'assign_trainer': {
        assertPermission(session, 'trainer:assign');
        const created = await assignTrainerToCohort(db, {
          tenantId: session.tenantId,
          cohortId: data.cohortId,
          trainerId: data.trainerId,
          role: data.role,
          startAt: new Date(data.startAt),
          endAt: new Date(data.endAt),
          plannedHours: data.plannedHours,
          hoursPerManday: data.hoursPerManday,
          actorUserId: session.sub,
          actorRole: session.roleCode,
        });
        return apiSuccess(created, 201, corrId);
      }

      case 'approve_timesheet': {
        assertPermission(session, 'trainer_timesheet:approve');
        const res = await submitAndApproveTimesheet(db, {
          tenantId: session.tenantId,
          assignmentId: data.assignmentId,
          activityType: data.activityType,
          workDate: new Date(data.workDate),
          rawActualHours: data.rawActualHours,
          eligibleHours: data.eligibleHours,
          evidenceNotes: data.evidenceNotes,
          approverUserId: session.sub,
          approverRole: session.roleCode,
          creditWeight: data.creditWeight,
        });
        return apiSuccess(res, 201, corrId);
      }

      case 'reverse_credit': {
        assertPermission(session, 'trainer_credits:reverse');
        const rev = await reverseTrainerCreditEntry(db, {
          originalEntryId: data.originalEntryId,
          actorUserId: session.sub,
          actorRole: session.roleCode,
          reason: data.reason,
        });
        return apiSuccess(rev, 201, corrId);
      }

      case 'generate_fee': {
        assertPermission(session, 'trainer_fee:submit');
        const fee = await generateTrainerFeeFromAssignment(db, {
          assignmentId: data.assignmentId,
          actorUserId: session.sub,
          actorRole: session.roleCode,
          allowanceAmount: data.allowanceAmount,
          incentiveAmount: data.incentiveAmount,
          reimbursementAmount: data.reimbursementAmount,
          adjustmentAmount: data.adjustmentAmount,
          checkBudget: data.checkBudget ?? true,
        });
        return apiSuccess(fee, 201, corrId);
      }

      case 'transition_fee': {
        if (['finance_verified', 'approved', 'payable_posted', 'paid'].includes(data.targetStatus)) {
          assertPermission(session, 'trainer_fee:approve');
          const [fee] = await db
            .select()
            .from(trainerFeeCalculations)
            .where(eq(trainerFeeCalculations.id, data.feeCalculationId));
          if (fee) {
            assertFinanceApprovalAuthority(session, fee.netPayable);
          }
        } else {
          assertPermission(session, 'trainer_fee:submit');
        }
        const updated = await transitionTrainerFeeStatus(db, {
          feeCalculationId: data.feeCalculationId,
          targetStatus: data.targetStatus,
          actorUserId: session.sub,
          actorRole: session.roleCode,
          disputeReason: data.disputeReason,
        });
        return apiSuccess(updated, 200, corrId);
      }

      case 'pay_fee': {
        assertPermission(session, 'trainer_fee:pay');
        assertFinanceApprovalAuthority(session, data.amountPaid);
        const payment = await recordTrainerPayment(db, {
          feeCalculationId: data.feeCalculationId,
          idempotencyKey: data.idempotencyKey,
          amountPaid: data.amountPaid,
          paymentMethod: data.paymentMethod,
          actorUserId: session.sub,
          actorRole: session.roleCode,
        });
        return apiSuccess(payment, 201, corrId);
      }

      case 'allocate_team_pool': {
        assertPermission(session, 'trainer_fee:view');
        const allocation = allocateTeamFeePool(data.approvedTeamFeePool, data.members);
        return apiSuccess({ approvedTeamFeePool: data.approvedTeamFeePool, allocation }, 200, corrId);
      }
    }
  } catch (err) {
    return apiError(err, corrId);
  }
}
