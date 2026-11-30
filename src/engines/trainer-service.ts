import { withAtomicDatabaseMutation } from '@/db/atomic';
import { eq, and, lte, desc } from 'drizzle-orm';
import type { AppDatabase } from '@/db/client';
import {
  trainers,
  trainerCertifications,
  trainerAssignments,
  trainerRateCards,
  trainerTimesheets,
  trainerCreditLedger,
  trainerFeeCalculations,
  trainerPayments,
  cohorts,
  programs,
} from '@/db/schema';
import { D, roundMoney } from '@/lib/money';
import { DomainValidationError } from '@/lib/http/api';
import { assertNoSelfApproval } from '@/lib/security/rbac';
import { recordAuditEvent } from '@/lib/security/audit';
import {
  calculateTrainerMandays,
  calculateTrainerCredits,
  calculateTrainerFee,
  assertValidFeeTransition,
} from './trainer-engine';

/**
 * E07 — Trainer Resource Planning & Assignment Service
 * Enforces:
 * 1. Valid active trainer & non-expired certifications
 * 2. Program & competency level authorization
 * 3. Zero double-booking overlap detection across all cohorts/regions
 * 4. Maximum monthly workload threshold check
 * 5. Immutable Rate Card snapshot at assignment approval
 */
export async function assignTrainerToCohort(
  db: AppDatabase,
  params: {
    tenantId: string;
    cohortId: string;
    trainerId: string;
    role: string;
    startAt: Date;
    endAt: Date;
    plannedHours: number;
    hoursPerManday?: number;
    actorUserId: string;
    actorRole: string;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  if (!Number.isFinite(params.startAt.getTime()) || !Number.isFinite(params.endAt.getTime()) || params.endAt <= params.startAt) {
    throw new DomainValidationError('Assignment endAt must be after startAt.', 'INVALID_DATE_RANGE');
  }
  if (!Number.isFinite(params.plannedHours) || params.plannedHours <= 0 || params.plannedHours > (params.endAt.getTime() - params.startAt.getTime()) / 3600000) {
    throw new DomainValidationError('Planned hours must be greater than zero.', 'INVALID_PLANNED_HOURS');
  }

  const [trainer] = await db.select().from(trainers).where(eq(trainers.id, params.trainerId));
  if (!trainer || trainer.status !== 'active') {
    throw new DomainValidationError('Trainer not found or not active.', 'TRAINER_INACTIVE');
  }

  const [cohort] = await db.select().from(cohorts).where(eq(cohorts.id, params.cohortId));
  if (!cohort) {
    throw new DomainValidationError('Cohort not found.', 'COHORT_NOT_FOUND');
  }
  if (cohort.tenantId !== params.tenantId) throw new DomainValidationError('Cohort tenant mismatch.', 'TENANT_MISMATCH', 403);
  const [program] = await db.select().from(programs).where(eq(programs.id, cohort.programId));
  if (!program) {
    throw new DomainValidationError('Program not found.', 'PROGRAM_NOT_FOUND');
  }

  // Check trainer eligibility for program
  if (
    trainer.authorizedPrograms.length > 0 &&
    !trainer.authorizedPrograms.includes(program.code) &&
    !trainer.authorizedPrograms.includes('ALL')
  ) {
    throw new DomainValidationError(
      `Trainer ${trainer.trainerCode} is not authorized to teach ${program.code}.`,
      'TRAINER_NOT_ELIGIBLE'
    );
  }

  // Check valid non-expired certifications
  const certs = await db
    .select()
    .from(trainerCertifications)
    .where(eq(trainerCertifications.trainerId, trainer.id));
  const now = new Date();
  const hasValidCert = certs.some(
    (c) => c.verificationStatus === 'verified' && new Date(c.expiryDate) > now
  );
  if (certs.length > 0 && !hasValidCert) {
    throw new DomainValidationError(
      `Trainer ${trainer.trainerCode} has only expired/unverified certifications.`,
      'TRAINER_CERT_EXPIRED'
    );
  }

  // Double-booking conflict check across all active assignments for this trainer
  const existingAssignments = await db
    .select()
    .from(trainerAssignments)
    .where(eq(trainerAssignments.trainerId, trainer.id));

  for (const existing of existingAssignments) {
    if (['cancelled', 'substituted'].includes(existing.status)) continue;
    const exStart = new Date(existing.startAt);
    const exEnd = new Date(existing.endAt);
    if (params.startAt < exEnd && params.endAt > exStart) {
      throw new DomainValidationError(
        `Double booking detected: trainer ${trainer.trainerCode} already assigned (${existing.assignmentCode}) between ${exStart.toISOString()} and ${exEnd.toISOString()}.`,
        'TRAINER_DOUBLE_BOOKING',
        409
      );
    }
  }

  // Check monthly workload threshold
  const activeHours = existingAssignments
    .filter((a) => !['cancelled', 'substituted'].includes(a.status))
    .reduce((acc, a) => acc.plus(D(a.plannedHours)), D(0));
  if (activeHours.plus(D(params.plannedHours)).gt(D(trainer.maxMonthlyHours))) {
    throw new DomainValidationError(
      `Workload threshold exceeded for trainer ${trainer.trainerCode}: max ${trainer.maxMonthlyHours} hrs.`,
      'WORKLOAD_THRESHOLD_EXCEEDED'
    );
  }

  // Resolve matching approved rate card (effective date <= startAt)
  const candidateCards = await db
    .select()
    .from(trainerRateCards)
    .where(
      and(
        eq(trainerRateCards.trainerGrade, trainer.grade),
        eq(trainerRateCards.trainerRole, params.role),
        eq(trainerRateCards.status, 'approved'),
        lte(trainerRateCards.effectiveDate, params.startAt)
      )
    )
    .orderBy(desc(trainerRateCards.effectiveDate));

  const rateCard =
    candidateCards.find(
      (rc) => !rc.expiryDate || new Date(rc.expiryDate) >= params.startAt
    );

  if (!rateCard) {
    throw new DomainValidationError(
      `No approved rate card found for grade ${trainer.grade} and role ${params.role}.`,
      'RATE_CARD_NOT_FOUND'
    );
  }

  const hoursPerManday = params.hoursPerManday ?? 8;
  const mandaysCalc = calculateTrainerMandays({
    rawActualHours: params.plannedHours,
    eligibleHours: params.plannedHours,
    hoursPerManday,
    roundingRule: 'exact',
  });

  const quantityForFee =
    rateCard.feeUnit === 'manday'
      ? mandaysCalc.computedMandays
      : rateCard.feeUnit === 'hour'
        ? params.plannedHours
        : 1;

  const feePreview = calculateTrainerFee({
    approvedQuantity: quantityForFee,
    approvedRate: rateCard.baseRate,
    roleMultiplier: rateCard.roleMultiplier,
    regionalAdjustment: rateCard.regionalAdjustment,
    complexityAdjustment: rateCard.complexityAdjustment,
    withholdingTaxRate: trainer.taxWithholdingRate,
    isTaxable: rateCard.isTaxable,
  });

  const snapshot = {
    rateCardId: rateCard.id,
    rateCardCode: rateCard.rateCardCode,
    feeUnit: rateCard.feeUnit,
    baseRate: rateCard.baseRate,
    roleMultiplier: rateCard.roleMultiplier,
    regionalAdjustment: rateCard.regionalAdjustment,
    complexityAdjustment: rateCard.complexityAdjustment,
    isTaxable: rateCard.isTaxable,
    taxWithholdingRate: trainer.taxWithholdingRate,
    snapshotCapturedAt: new Date().toISOString(),
  };

  const assignmentCode = `TA-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;

  const [created] = await db
    .insert(trainerAssignments)
    .values({
      tenantId: params.tenantId,
      assignmentCode,
      cohortId: cohort.id,
      programId: program.id,
      curriculumVersion: cohort.curriculumVersion,
      trainerId: trainer.id,
      role: params.role,
      startAt: params.startAt,
      endAt: params.endAt,
      plannedHours: roundMoney(params.plannedHours),
      plannedMandays: mandaysCalc.computedMandays,
      hoursPerManday: roundMoney(hoursPerManday),
      rateCardId: rateCard.id,
      rateCardSnapshot: snapshot,
      plannedFee: feePreview.grossFee,
      status: 'approved',
      approvedBy: params.actorUserId,
    })
    .returning();

  await recordAuditEvent(db, {
    tenantId: params.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'trainer.assignment.created',
    entityType: 'trainer_assignment',
    entityId: created?.id,
    payload: {
      assignmentCode,
      trainerId: trainer.id,
      cohortId: cohort.id,
      rateCardSnapshot: snapshot,
    },
  });

  return created;
  });
}

/**
 * Submit & approve timesheet -> automatically posts idempotent Trainer Credits to immutable ledger
 */
export async function submitAndApproveTimesheet(
  db: AppDatabase,
  params: {
    timesheetId?: string;
    tenantId: string;
    assignmentId: string;
    activityType: string;
    workDate: Date;
    rawActualHours: number;
    eligibleHours: number;
    evidenceNotes?: string;
    approverUserId: string;
    approverRole: string;
    creditWeight?: number;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  const [assignment] = await db
    .select()
    .from(trainerAssignments)
    .where(eq(trainerAssignments.id, params.assignmentId));
  if (!assignment) {
    throw new DomainValidationError('Trainer assignment not found.', 'ASSIGNMENT_NOT_FOUND');
  }
  const [trainer] = await db
    .select()
    .from(trainers)
    .where(eq(trainers.id, assignment.trainerId));
  if (!trainer) {
    throw new DomainValidationError('Trainer not found.', 'TRAINER_NOT_FOUND');
  }

  if (assignment.tenantId !== params.tenantId) throw new DomainValidationError('Assignment tenant mismatch.', 'TENANT_MISMATCH',403);
  if (!Number.isFinite(params.workDate.getTime()) || params.eligibleHours > params.rawActualHours) throw new DomainValidationError('Invalid timesheet.', 'INVALID_TIMESHEET');
  const day = new Date(params.workDate); day.setUTCHours(0,0,0,0);
  const existing = await db.select().from(trainerTimesheets).where(and(eq(trainerTimesheets.assignmentId, assignment.id),eq(trainerTimesheets.activityType,params.activityType)));
  if (existing.some(t => t.id !== params.timesheetId && t.status !== 'rejected' && t.workDate.toISOString().slice(0,10) === day.toISOString().slice(0,10))) throw new DomainValidationError('Activity already recorded for this assignment and date.', 'DUPLICATE_TIMESHEET',409);
  assertNoSelfApproval(params.approverUserId, trainer.userId, 'timesheet');

  const mandays = calculateTrainerMandays({
    rawActualHours: params.rawActualHours,
    eligibleHours: params.eligibleHours,
    hoursPerManday: assignment.hoursPerManday,
    roundingRule: 'exact',
  });

  if (!params.timesheetId && process.env.NODE_ENV === 'production') throw new DomainValidationError('Persisted submission required.', 'TIMESHEET_SUBMISSION_REQUIRED',403);
  const submitted = params.timesheetId ? existing.find(t => t.id === params.timesheetId) : undefined;
  if (params.timesheetId && (!submitted || submitted.status !== 'submitted' || !submitted.submittedBy || submitted.tenantId !== params.tenantId || submitted.trainerId !== trainer.id)) {
    throw new DomainValidationError('Submitted timesheet not found or not reviewable.', 'TIMESHEET_NOT_REVIEWABLE',409);
  }
  if (submitted) assertNoSelfApproval(params.approverUserId,submitted.submittedBy,'submitted timesheet');
  if (submitted && (!D(submitted.rawActualHours).eq(D(params.rawActualHours)) || submitted.workDate.getTime() !== params.workDate.getTime() || D(params.eligibleHours).gt(D(submitted.rawActualHours)))) {
    throw new DomainValidationError('Persisted timesheet evidence does not match review.', 'TIMESHEET_EVIDENCE_MISMATCH',409);
  }
  const [timesheet] = submitted ? await db.update(trainerTimesheets).set({
    eligibleHours: mandays.eligibleHours, computedMandays: mandays.computedMandays,
    status:'approved', verifiedBy:params.approverUserId,verifiedAt:new Date(),
  }).where(and(eq(trainerTimesheets.id,submitted.id),eq(trainerTimesheets.status,'submitted'))).returning() : await db
    .insert(trainerTimesheets)
    .values({
      tenantId: params.tenantId,
      assignmentId: assignment.id,
      trainerId: trainer.id,
      activityType: params.activityType,
      workDate: params.workDate,
      rawActualHours: mandays.rawActualHours,
      eligibleHours: mandays.eligibleHours,
      computedMandays: mandays.computedMandays,
      roundingRule: 'exact',
      evidenceNotes: params.evidenceNotes ?? null,
      status: 'approved',
      verifiedBy: params.approverUserId,
      verifiedAt: new Date(),
    })
    .returning();

  if (!timesheet) {
    throw new Error('Failed to create timesheet record.');
  }

  // Post Trainer Credits to immutable ledger with idempotency key (prevents duplicate credits)
  const creditCalc = calculateTrainerCredits({
    activityQuantity: mandays.eligibleHours,
    creditWeight: params.creditWeight ?? 1.5,
    roleMultiplier: assignment.role === 'lead_trainer' ? 1.25 : 1.0,
  });

  const idempotencyKey = `TC-${timesheet.id}`;
  const existingLedger = await db
    .select()
    .from(trainerCreditLedger)
    .where(eq(trainerCreditLedger.idempotencyKey, idempotencyKey));

  let creditEntry = existingLedger[0];
  if (!creditEntry) {
    [creditEntry] = await db
      .insert(trainerCreditLedger)
      .values({
        tenantId: params.tenantId,
        trainerId: trainer.id,
        assignmentId: assignment.id,
        timesheetId: timesheet.id,
        idempotencyKey,
        entryType: 'credit',
        creditCategory: params.activityType,
        activityQuantity: creditCalc.activityQuantity,
        creditWeight: creditCalc.creditWeight,
        multiplier: creditCalc.combinedMultiplier,
        approvedCredits: creditCalc.approvedCredits,
        policyVersion: '1.0',
        approvedBy: params.approverUserId,
        reason: `Approved timesheet ${timesheet.id} (${params.activityType})`,
      })
      .returning();
  }

  await recordAuditEvent(db, {
    tenantId: params.tenantId,
    actorUserId: params.approverUserId,
    actorRole: params.approverRole,
    action: 'trainer.timesheet_and_credits.approved',
    entityType: 'trainer_timesheet',
    entityId: timesheet.id,
    payload: {
      computedMandays: mandays.computedMandays,
      approvedCredits: creditCalc.approvedCredits,
    },
  });

  return { timesheet, creditEntry };
  });
}

/**
 * Reverse an immutable Trainer Credit Ledger entry (never deletes or mutates original row)
 */
export async function reverseTrainerCreditEntry(
  db: AppDatabase,
  params: {
    originalEntryId: string;
    actorUserId: string;
    actorRole: string;
    reason: string;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  const [original] = await db
    .select()
    .from(trainerCreditLedger)
    .where(eq(trainerCreditLedger.id, params.originalEntryId));
  if (!original) {
    throw new DomainValidationError('Credit ledger entry not found.', 'CREDIT_ENTRY_NOT_FOUND');
  }
  if (original.entryType === 'reversal') {
    throw new DomainValidationError('Cannot reverse a reversal entry.', 'INVALID_REVERSAL');
  }

  const reversalIdempotency = `REV-${original.id}`;
  const existing = await db
    .select()
    .from(trainerCreditLedger)
    .where(eq(trainerCreditLedger.idempotencyKey, reversalIdempotency));
  if (existing[0]) {
    throw new DomainValidationError('Credit entry has already been reversed.', 'ALREADY_REVERSED', 409);
  }

  const negatedCredits = D(original.approvedCredits).negated().toFixed(4);

  const [reversal] = await db
    .insert(trainerCreditLedger)
    .values({
      tenantId: original.tenantId,
      trainerId: original.trainerId,
      assignmentId: original.assignmentId,
      timesheetId: original.timesheetId,
      idempotencyKey: reversalIdempotency,
      entryType: 'reversal',
      reversesEntryId: original.id,
      creditCategory: original.creditCategory,
      activityQuantity: original.activityQuantity,
      creditWeight: original.creditWeight,
      multiplier: original.multiplier,
      approvedCredits: negatedCredits,
      policyVersion: original.policyVersion,
      approvedBy: params.actorUserId,
      reason: params.reason,
    })
    .returning();

  await recordAuditEvent(db, {
    tenantId: original.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'trainer.credits.reversed',
    entityType: 'trainer_credit_ledger',
    entityId: reversal?.id,
    payload: { reversesEntryId: original.id, reversedCredits: negatedCredits, reason: params.reason },
  });

  return reversal;
  });
}

/**
 * Generate Trainer Fee Calculation from Assignment Snapshot + Approved Timesheets
 * Strictly enforces snapshot rate card (never overwritten by newer rate cards).
 */
export async function generateTrainerFeeFromAssignment(
  db: AppDatabase,
  params: {
    assignmentId: string;
    actorUserId: string;
    actorRole: string;
    allowanceAmount?: number;
    incentiveAmount?: number;
    reimbursementAmount?: number;
    adjustmentAmount?: number;
    checkBudget?: boolean;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  const [assignment] = await db
    .select()
    .from(trainerAssignments)
    .where(eq(trainerAssignments.id, params.assignmentId));
  if (!assignment) {
    throw new DomainValidationError('Trainer assignment not found.', 'ASSIGNMENT_NOT_FOUND');
  }

  const [cohort] = await db.select().from(cohorts).where(eq(cohorts.id, assignment.cohortId));
  const [trainer] = await db.select().from(trainers).where(eq(trainers.id, assignment.trainerId));
  if (!cohort || !trainer) {
    throw new DomainValidationError('Cohort or trainer missing.', 'RELATED_RECORD_MISSING');
  }

  const approvedTimesheets = await db
    .select()
    .from(trainerTimesheets)
    .where(
      and(
        eq(trainerTimesheets.assignmentId, assignment.id),
        eq(trainerTimesheets.status, 'approved')
      )
    );

  if (!approvedTimesheets.length) throw new DomainValidationError('Approved timesheet required before fee generation.', 'TIMESHEET_REQUIRED',409);
  const priorFees = await db.select().from(trainerFeeCalculations).where(eq(trainerFeeCalculations.assignmentId,assignment.id));
  if (priorFees.some(f => !['cancelled','rejected','reversed'].includes(f.status))) throw new DomainValidationError('Active fee already exists for this assignment.', 'DUPLICATE_FEE',409);
  const snapshot = assignment.rateCardSnapshot as {
    feeUnit: string;
    baseRate: string;
    roleMultiplier: string;
    regionalAdjustment: string;
    complexityAdjustment: string;
    isTaxable: boolean;
    taxWithholdingRate: string;
  };

  const totalEligibleHours = approvedTimesheets.reduce(
    (acc, ts) => acc.plus(D(ts.eligibleHours)),
    D(0)
  );
  const totalComputedMandays = approvedTimesheets.reduce(
    (acc, ts) => acc.plus(D(ts.computedMandays)),
    D(0)
  );

  const quantity =
    snapshot.feeUnit === 'manday'
      ? totalComputedMandays.gt(0)
        ? totalComputedMandays.toFixed(4)
        : assignment.plannedMandays
      : snapshot.feeUnit === 'hour'
        ? totalEligibleHours.gt(0)
          ? totalEligibleHours.toFixed(4)
          : assignment.plannedHours
        : '1.0000';

  const calc = calculateTrainerFee({
    approvedQuantity: quantity,
    approvedRate: snapshot.baseRate,
    roleMultiplier: snapshot.roleMultiplier,
    regionalAdjustment: snapshot.regionalAdjustment,
    complexityAdjustment: snapshot.complexityAdjustment,
    allowanceAmount: params.allowanceAmount ?? 0,
    incentiveAmount: params.incentiveAmount ?? 0,
    reimbursementAmount: params.reimbursementAmount ?? 0,
    adjustmentAmount: params.adjustmentAmount ?? 0,
    withholdingTaxRate: snapshot.taxWithholdingRate ?? trainer.taxWithholdingRate,
    isTaxable: snapshot.isTaxable ?? true,
  });

  if (params.checkBudget || process.env.NODE_ENV === 'production') {
    const committed = await db.select().from(trainerFeeCalculations).where(and(eq(trainerFeeCalculations.cohortId,cohort.id),eq(trainerFeeCalculations.tenantId,assignment.tenantId)));
    const committedAmount = committed.filter(f => !['cancelled','rejected','reversed'].includes(f.status)).reduce((sum,f)=>sum.plus(D(f.grossFee)),D(0));
    if (D(cohort.approvedBudgetAmount).lte(0) || committedAmount.plus(D(calc.grossFee)).gt(D(cohort.approvedBudgetAmount))) {
      throw new DomainValidationError(
        `Budget overrun blocked: trainer gross fee (${calc.grossFee}) exceeds cohort approved budget (${cohort.approvedBudgetAmount}).`,
        'BUDGET_OVERRUN',
        422
      );
    }
  }

  const calculationNumber = `TFC-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;

  const [created] = await db
    .insert(trainerFeeCalculations)
    .values({
      tenantId: assignment.tenantId,
      calculationNumber,
      assignmentId: assignment.id,
      trainerId: trainer.id,
      cohortId: cohort.id,
      compensationModel: snapshot.feeUnit,
      approvedQuantity: quantity,
      approvedRate: snapshot.baseRate,
      multiplier: calc.combinedMultiplier,
      baseFee: calc.baseFee,
      adjustedFee: calc.adjustedFee,
      allowanceAmount: roundMoney(params.allowanceAmount ?? 0),
      incentiveAmount: roundMoney(params.incentiveAmount ?? 0),
      reimbursementAmount: roundMoney(params.reimbursementAmount ?? 0),
      adjustmentAmount: roundMoney(params.adjustmentAmount ?? 0),
      grossFee: calc.grossFee,
      taxableAmount: calc.taxableAmount,
      withholdingTax: calc.withholdingTax,
      otherDeductions: '0.00',
      netPayable: calc.netPayable,
      status: 'submitted',
      submittedBy: params.actorUserId,
    })
    .returning();

  await recordAuditEvent(db, {
    tenantId: assignment.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'trainer.fee.calculated',
    entityType: 'trainer_fee_calculation',
    entityId: created?.id,
    payload: { calculationNumber, netPayable: calc.netPayable, grossFee: calc.grossFee },
  });

  return created;
  });
}

/**
 * Advance Trainer Fee Workflow & Enforce Self-Approval Prohibition
 */
export async function transitionTrainerFeeStatus(
  db: AppDatabase,
  params: {
    feeCalculationId: string;
    targetStatus: string;
    actorUserId: string;
    actorRole: string;
    disputeReason?: string;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  const [fee] = await db
    .select()
    .from(trainerFeeCalculations)
    .where(eq(trainerFeeCalculations.id, params.feeCalculationId));
  if (!fee) {
    throw new DomainValidationError('Trainer fee calculation not found.', 'FEE_NOT_FOUND');
  }

  const [trainer] = await db.select().from(trainers).where(eq(trainers.id, fee.trainerId));
  if (
    ['academic_verified', 'timesheet_verified', 'finance_verified', 'approved', 'payable_posted', 'paid'].includes(
      params.targetStatus
    )
  ) {
    assertNoSelfApproval(params.actorUserId, trainer?.userId, 'trainer fee');
    assertNoSelfApproval(params.actorUserId, fee.submittedBy, 'submitted trainer fee');
  }

  assertValidFeeTransition(fee.status, params.targetStatus);

  const patch: Record<string, unknown> = {
    status: params.targetStatus,
    updatedAt: new Date(),
  };
  if (params.targetStatus === 'academic_verified') patch.academicVerifiedBy = params.actorUserId;
  if (params.targetStatus === 'timesheet_verified') patch.timesheetVerifiedBy = params.actorUserId;
  if (params.targetStatus === 'finance_verified') patch.financeVerifiedBy = params.actorUserId;
  if (params.targetStatus === 'approved') patch.approvedBy = params.actorUserId;
  if (params.targetStatus === 'disputed' && params.disputeReason) {
    patch.disputeReason = params.disputeReason;
  }

  const [updated] = await db
    .update(trainerFeeCalculations)
    .set(patch)
    .where(eq(trainerFeeCalculations.id, fee.id))
    .returning();

  await recordAuditEvent(db, {
    tenantId: fee.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: `trainer.fee.${params.targetStatus}`,
    entityType: 'trainer_fee_calculation',
    entityId: fee.id,
    payload: { from: fee.status, to: params.targetStatus },
  });

  return updated;
  });
}

/**
 * Idempotent Trainer Payment Posting (prevents duplicate payment & overpayment)
 */
export async function recordTrainerPayment(
  db: AppDatabase,
  params: {
    feeCalculationId: string;
    idempotencyKey: string;
    amountPaid: number;
    paymentMethod?: string;
    actorUserId: string;
    actorRole: string;
  }
) {
  return withAtomicDatabaseMutation(db, async db => {
  const existing = await db
    .select()
    .from(trainerPayments)
    .where(eq(trainerPayments.idempotencyKey, params.idempotencyKey));
  if (existing[0]) {
    if (existing[0].feeCalculationId !== params.feeCalculationId || !D(existing[0].amountPaid).eq(D(roundMoney(params.amountPaid)))) throw new DomainValidationError('Idempotency key already used for a different payment.', 'IDEMPOTENCY_CONFLICT',409);
    return existing[0];
  }

  const [fee] = await db
    .select()
    .from(trainerFeeCalculations)
    .where(eq(trainerFeeCalculations.id, params.feeCalculationId));
  if (!fee) {
    throw new DomainValidationError('Fee calculation not found.', 'FEE_NOT_FOUND');
  }
  if (!['approved', 'payable_posted', 'payment_scheduled', 'paid'].includes(fee.status)) {
    throw new DomainValidationError(
      `Cannot pay trainer fee in status ${fee.status}.`,
      'FEE_NOT_APPROVED'
    );
  }

  if (!D(params.amountPaid).gt(0)) throw new DomainValidationError('Payment amount must be positive.', 'INVALID_PAYMENT_AMOUNT');
  const [payee] = await db.select().from(trainers).where(eq(trainers.id,fee.trainerId));
  assertNoSelfApproval(params.actorUserId,payee?.userId,'trainer payment');
  const priorPayments = await db
    .select()
    .from(trainerPayments)
    .where(eq(trainerPayments.feeCalculationId, fee.id));
  const alreadyPaid = priorPayments
    .filter((p) => p.status !== 'reversed')
    .reduce((acc, p) => acc.plus(D(p.amountPaid)), D(0));

  const newTotalPaid = alreadyPaid.plus(D(params.amountPaid));
  if (newTotalPaid.gt(D(fee.netPayable))) {
    throw new DomainValidationError(
      `Overpayment prevented: total paid (${newTotalPaid.toFixed(2)}) exceeds net payable (${fee.netPayable}).`,
      'TRAINER_OVERPAYMENT',
      409
    );
  }

  const paymentReference = `TPAY-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;

  const [payment] = await db
    .insert(trainerPayments)
    .values({
      tenantId: fee.tenantId,
      paymentReference,
      idempotencyKey: params.idempotencyKey,
      feeCalculationId: fee.id,
      trainerId: fee.trainerId,
      amountPaid: roundMoney(params.amountPaid),
      paymentMethod: params.paymentMethod ?? 'bank_transfer',
      status: 'paid',
      paidAt: new Date(),
      approvedBy: params.actorUserId,
    })
    .returning();

  if (newTotalPaid.eq(D(fee.netPayable)) && fee.status !== 'paid') {
    await db
      .update(trainerFeeCalculations)
      .set({ status: 'paid', updatedAt: new Date() })
      .where(eq(trainerFeeCalculations.id, fee.id));
  }

  await recordAuditEvent(db, {
    tenantId: fee.tenantId,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    action: 'trainer.payment.paid',
    entityType: 'trainer_payment',
    entityId: payment?.id,
    payload: {
      paymentReference,
      feeCalculationId: fee.id,
      amountPaid: roundMoney(params.amountPaid),
      partial: !newTotalPaid.eq(D(fee.netPayable)),
    },
  });

  return payment;
  });
}
