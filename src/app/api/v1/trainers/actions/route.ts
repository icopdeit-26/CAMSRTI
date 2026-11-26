import { recordAuditEvent } from '@/lib/security/audit';
import { z } from 'zod';
import { getDb, type AppDatabase } from '@/db/client';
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
import { allocateTeamFeePool, calculateTrainerMandays } from '@/engines/trainer-engine';
import { eq, and, sql } from 'drizzle-orm';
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
    action: z.literal('submit_timesheet'),
    assignmentId: z.string().uuid(),
    activityType: z.enum(['teaching_delivery','lab_supervision','mentoring','assessment','curriculum_dev','preparation','travel']),
    workDate: z.string().datetime({offset:true}),
    rawActualHours: z.number().positive().max(24),
    eligibleHours: z.number().positive().max(24),
    evidenceNotes: z.string().max(4000).optional(),
  }),
  z.object({action:z.literal('approve_timesheet'),timesheetId:z.string().uuid()}),
  z.object({action:z.literal('reject_timesheet'),timesheetId:z.string().uuid()}),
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
        const [trainer] = await db.select().from(trainers).where(and(eq(trainers.id, data.trainerId), eq(trainers.tenantId, session.tenantId)));
        if (!trainer) throw new DomainValidationError('Record not found in tenant.', 'OBJECT_NOT_FOUND', 404);
        const [cohort] = await db.select().from(cohorts).where(and(eq(cohorts.id, data.cohortId), eq(cohorts.tenantId, session.tenantId)));
        if (!cohort) throw new DomainValidationError('Record not found in tenant.', 'OBJECT_NOT_FOUND', 404);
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
        const result=await db.transaction(async transaction=>{
          await transaction.execute(sql`SELECT pg_advisory_xact_lock(79132603)`);
          const tx=transaction as unknown as AppDatabase;
          const [assignment]=await tx.select().from(trainerAssignments).where(and(eq(trainerAssignments.id,data.assignmentId),eq(trainerAssignments.tenantId,session.tenantId)));
          if(!assignment || !['approved','confirmed','in_progress','completed'].includes(assignment.status)) throw new DomainValidationError('Assignment unavailable.','INVALID_ASSIGNMENT',403);
          const [trainer]=await tx.select().from(trainers).where(and(eq(trainers.id,assignment.trainerId),eq(trainers.userId,session.sub)));
          if(!trainer)throw new DomainValidationError('Own assignment required.','TRAINER_SCOPE_DENIED',403);
          if(data.eligibleHours>data.rawActualHours)throw new DomainValidationError('Eligible hours exceed actual.','INVALID_HOURS');
          const day=new Date(data.workDate);
          const existing=await tx.select().from(trainerTimesheets).where(eq(trainerTimesheets.assignmentId,assignment.id));
          if(existing.some(t=>t.status!=='rejected' && t.activityType===data.activityType && t.workDate.toISOString().slice(0,10)===day.toISOString().slice(0,10)))throw new DomainValidationError('Timesheet already submitted for activity and day.','DUPLICATE_TIMESHEET',409);
          const m=calculateTrainerMandays({rawActualHours:data.rawActualHours,eligibleHours:data.eligibleHours,hoursPerManday:assignment.hoursPerManday,roundingRule:'exact'});
          const [row]=await tx.insert(trainerTimesheets).values({tenantId:session.tenantId,assignmentId:assignment.id,trainerId:trainer.id,activityType:data.activityType,workDate:day,rawActualHours:m.rawActualHours,eligibleHours:m.eligibleHours,computedMandays:m.computedMandays,evidenceNotes:data.evidenceNotes,status:'submitted',submittedBy:session.sub}).returning();
          if(!row)throw new Error('Timesheet insert failed');
          await recordAuditEvent(tx,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'trainer.timesheet.submitted',entityType:'trainer_timesheet',entityId:row.id,payload:{assignmentId:assignment.id}});
          return row;
        });
        return apiSuccess(result,201,corrId);
      }
      case 'approve_timesheet': {
        assertPermission(session,'trainer_timesheet:approve');
        const [row]=await db.select().from(trainerTimesheets).where(and(eq(trainerTimesheets.id,data.timesheetId),eq(trainerTimesheets.tenantId,session.tenantId)));
        if(!row || row.status!=='submitted' || !row.submittedBy || row.submittedBy===session.sub)throw new DomainValidationError('Independent submitted timesheet required.','INVALID_TIMESHEET_APPROVAL',403);
        const res=await submitAndApproveTimesheet(db,{timesheetId:row.id,tenantId:session.tenantId,assignmentId:row.assignmentId,activityType:row.activityType,workDate:row.workDate,rawActualHours:Number(row.rawActualHours),eligibleHours:Number(row.eligibleHours),approverUserId:session.sub,approverRole:session.roleCode});
        return apiSuccess(res,200,corrId);
      }
      case 'reject_timesheet': {
        assertPermission(session,'trainer_timesheet:approve');
        const result=await db.transaction(async transaction=>{
          await transaction.execute(sql`SELECT pg_advisory_xact_lock(79132603)`);
          const tx=transaction as unknown as AppDatabase;
          const [row]=await tx.select().from(trainerTimesheets).where(and(eq(trainerTimesheets.id,data.timesheetId),eq(trainerTimesheets.tenantId,session.tenantId)));
          if(!row || row.status!=='submitted' || !row.submittedBy || row.submittedBy===session.sub)throw new DomainValidationError('Independent submitted timesheet required.','INVALID_TIMESHEET_APPROVAL',403);
          const [updated]=await tx.update(trainerTimesheets).set({status:'rejected',verifiedBy:session.sub,verifiedAt:new Date()}).where(eq(trainerTimesheets.id,row.id)).returning();
          await recordAuditEvent(tx,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'trainer.timesheet.rejected',entityType:'trainer_timesheet',entityId:row.id,payload:{assignmentId:row.assignmentId}});
          return updated;
        });
        return apiSuccess(result,200,corrId);
      }

      case 'reverse_credit': {
        assertPermission(session, 'trainer_credits:reverse');
        const [target] = await db.select().from(trainerCreditLedger).where(and(eq(trainerCreditLedger.id, data.originalEntryId), eq(trainerCreditLedger.tenantId, session.tenantId)));
        if (!target) throw new DomainValidationError('Record not found in tenant.', 'OBJECT_NOT_FOUND', 404);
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
        const [target] = await db.select().from(trainerAssignments).where(and(eq(trainerAssignments.id, data.assignmentId), eq(trainerAssignments.tenantId, session.tenantId)));
        if (!target) throw new DomainValidationError('Record not found in tenant.', 'OBJECT_NOT_FOUND', 404);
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
        const [target] = await db.select().from(trainerFeeCalculations).where(and(eq(trainerFeeCalculations.id, data.feeCalculationId), eq(trainerFeeCalculations.tenantId, session.tenantId)));
        if (!target) throw new DomainValidationError('Record not found in tenant.', 'OBJECT_NOT_FOUND', 404);
        if (data.targetStatus === 'paid') throw new DomainValidationError('Use the payment workflow.', 'PAYMENT_REQUIRED', 409);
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
        const [target] = await db.select().from(trainerFeeCalculations).where(and(eq(trainerFeeCalculations.id, data.feeCalculationId), eq(trainerFeeCalculations.tenantId, session.tenantId)));
        if (!target) throw new DomainValidationError('Record not found in tenant.', 'OBJECT_NOT_FOUND', 404);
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
