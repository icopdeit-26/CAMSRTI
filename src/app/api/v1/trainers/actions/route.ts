import { withAtomicMutation } from '@/db/atomic';
import {setTenantContext} from '@/db/tenant-context';
import { z } from 'zod';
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
  assertTenantAccess,
} from '@/lib/security/rbac';
import {
  assignTrainerToCohort,
  submitAndApproveTimesheet,
  reverseTrainerCreditEntry,
  generateTrainerFeeFromAssignment,
  transitionTrainerFeeStatus,
} from '@/engines/trainer-service';
import { submitTrainerTimesheet, rejectTrainerTimesheet } from '@/engines/trainer-request-service';
import { postTrainerPayable, recordTrainerPaymentWithJournal } from '@/engines/trainer-accounting';
import { allocateTeamFeePool } from '@/engines/trainer-engine';
import { eq, and } from 'drizzle-orm';
import { trainerFeeCalculations, trainerAssignments, trainerCreditLedger, trainers, cohorts, trainerTimesheets } from '@/db/schema';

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
    action:z.literal('submit_timesheet'),assignmentId:z.string().uuid(),activityType:z.enum(['teaching_delivery','lab_supervision','mentoring','assessment','curriculum_dev','preparation','travel']),workDate:z.string(),rawActualHours:z.number().positive().max(24),evidenceNotes:z.string().trim().min(5).max(2000),
  }),
  z.object({action:z.literal('approve_timesheet'),timesheetId:z.string().uuid(),eligibleHours:z.number().positive().max(24)}),
  z.object({action:z.literal('reject_timesheet'),timesheetId:z.string().uuid()}),
  z.object({action:z.literal('post_payable'),feeCalculationId:z.string().uuid()}),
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
    idempotencyKey: z.string().trim().min(4).max(120),
    amountPaid: z.number().finite().positive(),
    paymentMethod: z.string().trim().min(1).max(40).optional(),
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

    return await withAtomicMutation(async db => {
    await setTenantContext(db,session.tenantId);
    const data = parsed.data;

    const ensure = (row: { tenantId: string } | undefined) => {
      if (!row) throw new DomainValidationError('Record not found.', 'RECORD_NOT_FOUND', 404);
      assertTenantAccess(session, row.tenantId);
    };
    if ('assignmentId' in data) ensure((await db.select({ tenantId: trainerAssignments.tenantId }).from(trainerAssignments).where(eq(trainerAssignments.id, data.assignmentId)))[0]);
    if ('originalEntryId' in data) ensure((await db.select({ tenantId: trainerCreditLedger.tenantId }).from(trainerCreditLedger).where(eq(trainerCreditLedger.id, data.originalEntryId)))[0]);
    if ('feeCalculationId' in data) ensure((await db.select({ tenantId: trainerFeeCalculations.tenantId }).from(trainerFeeCalculations).where(eq(trainerFeeCalculations.id, data.feeCalculationId)))[0]);
    if (data.action === 'assign_trainer') {
      ensure((await db.select({ tenantId: cohorts.tenantId }).from(cohorts).where(eq(cohorts.id,data.cohortId)))[0]);
      ensure((await db.select({ tenantId: trainers.tenantId }).from(trainers).where(eq(trainers.id,data.trainerId)))[0]);
    }
    switch (data.action) {
      case 'assign_trainer': {
        assertPermission(session, 'trainer:assign');
        if (!Number.isFinite(Date.parse(data.startAt)) || !Number.isFinite(Date.parse(data.endAt))) throw new DomainValidationError('Invalid assignment dates.', 'INVALID_DATE_RANGE');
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

      case 'submit_timesheet': {
        assertPermission(session,'trainer_timesheet:submit');
        const created=await submitTrainerTimesheet(db,{...data,tenantId:session.tenantId,userId:session.sub,role:session.roleCode,workDate:new Date(data.workDate)});
        return apiSuccess(created,201,corrId);
      }
      case 'approve_timesheet': {
        assertPermission(session,'trainer_timesheet:approve');
        const [sheet]=await db.select().from(trainerTimesheets).where(and(eq(trainerTimesheets.id,data.timesheetId),eq(trainerTimesheets.tenantId,session.tenantId)));
        if(!sheet || sheet.status!=='submitted' || !sheet.submittedBy)throw new DomainValidationError('Persisted submitted timesheet required.','TIMESHEET_NOT_REVIEWABLE',409);
        const res=await submitAndApproveTimesheet(db,{timesheetId:sheet.id,tenantId:session.tenantId,assignmentId:sheet.assignmentId,activityType:sheet.activityType,workDate:sheet.workDate,rawActualHours:Number(sheet.rawActualHours),eligibleHours:data.eligibleHours,evidenceNotes:sheet.evidenceNotes??undefined,approverUserId:session.sub,approverRole:session.roleCode});
        return apiSuccess(res,200,corrId);
      }
      case 'reject_timesheet': {
        assertPermission(session,'trainer_timesheet:approve');
        return apiSuccess(await rejectTrainerTimesheet(db,{tenantId:session.tenantId,timesheetId:data.timesheetId,userId:session.sub,role:session.roleCode}),200,corrId);
      }
      case 'post_payable': {
        assertPermission(session,'finance:post');
        const [fee]=await db.select().from(trainerFeeCalculations).where(eq(trainerFeeCalculations.id,data.feeCalculationId));
        if(!fee)throw new DomainValidationError('Fee not found.','FEE_NOT_FOUND',404);
        assertFinanceApprovalAuthority(session,fee.grossFee);
        const posted=await postTrainerPayable(db,{feeId:fee.id,tenantId:session.tenantId,actorId:session.sub,role:session.roleCode});
        return apiSuccess(posted,201,corrId);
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
          checkBudget: true,
        });
        return apiSuccess(fee, 201, corrId);
      }

      case 'transition_fee': {
        if (['paid','reconciled','closed','reversed','payable_posted','payment_scheduled'].includes(data.targetStatus)) {
          throw new DomainValidationError('Use the dedicated transaction or reconciliation workflow; status-only updates are prohibited.', 'DEDICATED_WORKFLOW_REQUIRED', 409);
        }
        if (['academic_verified','timesheet_verified'].includes(data.targetStatus)) {
          assertPermission(session, 'trainer_timesheet:approve');
        } else if (['finance_verified', 'approved'].includes(data.targetStatus)) {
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
        const payment = await recordTrainerPaymentWithJournal(db, {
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
    });
  } catch (err) {
    return apiError(err, corrId);
  }
}
