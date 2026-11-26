import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  numeric,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { tenants, users } from './org-security';
import { cohorts, programs } from './academic';

export const trainers = pgTable(
  'trainers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    userId: uuid('user_id').references(() => users.id),
    trainerCode: varchar('trainer_code', { length: 50 }).notNull().unique(),
    fullName: varchar('full_name', { length: 200 }).notNull(),
    email: varchar('email', { length: 180 }).notNull(),
    phone: varchar('phone', { length: 50 }),
    biography: text('biography'),
    engagementType: varchar('engagement_type', { length: 50 }).notNull(),
    // internal_trainer | associate_trainer | external_trainer | visiting_lecturer | sme | lead_trainer | co_trainer | lab_instructor | teaching_assistant | mentor | independent_assessor | examination_proctor | curriculum_developer | content_creator | guest_speaker
    grade: varchar('grade', { length: 16 }).notNull().default('T1'), // T1 | T2 | T3 | T4 | T5
    specializations: jsonb('specializations').$type<string[]>().notNull().default([]),
    authorizedPrograms: jsonb('authorized_programs').$type<string[]>().notNull().default([]),
    authorizedLevels: jsonb('authorized_levels').$type<string[]>().notNull().default([]),
    maxMonthlyHours: numeric('max_monthly_hours', { precision: 6, scale: 2 })
      .notNull()
      .default('120.00'),
    // Sensitive PII / Financial fields — strictly field-level access controlled
    bankName: varchar('bank_name', { length: 120 }),
    bankAccountNumber: varchar('bank_account_number', { length: 80 }),
    bankAccountHolder: varchar('bank_account_holder', { length: 180 }),
    taxIdNpwp: varchar('tax_id_npwp', { length: 64 }),
    taxWithholdingRate: numeric('tax_withholding_rate', { precision: 6, scale: 4 })
      .notNull()
      .default('0.0250'),
    status: varchar('status', { length: 32 }).notNull().default('active'),
    // registered | verifying | active | suspended | offboarded
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_trainers_tenant').on(t.tenantId)]
);

export const trainerCertifications = pgTable(
  'trainer_certifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    trainerId: uuid('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    certificationName: varchar('certification_name', { length: 200 }).notNull(),
    issuingBody: varchar('issuing_body', { length: 150 }).notNull(),
    credentialNumber: varchar('credential_number', { length: 100 }),
    issuedDate: timestamp('issued_date', { withTimezone: true }).notNull(),
    expiryDate: timestamp('expiry_date', { withTimezone: true }).notNull(),
    verificationStatus: varchar('verification_status', { length: 32 }).notNull().default('verified'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_trainer_certs_trainer').on(t.trainerId)]
);

export const trainerRateCards = pgTable(
  'trainer_rate_cards',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    rateCardCode: varchar('rate_card_code', { length: 64 }).notNull().unique(),
    trainerGrade: varchar('trainer_grade', { length: 16 }).notNull(), // T1..T5
    trainerRole: varchar('trainer_role', { length: 64 }).notNull(), // lead_trainer | co_trainer | lab_instructor | teaching_assistant | mentor | assessor
    specialization: varchar('specialization', { length: 32 }).notNull(), // CF | OF | DF | GV | ALL
    programLevel: varchar('program_level', { length: 32 }).notNull(), // FOUNDATION | BASIC | INTERMEDIATE | ADVANCED
    feeUnit: varchar('fee_unit', { length: 32 }).notNull(), // hour | session | manday | class | fixed_contract | student_assessed | deliverable | module | mentoring_hour
    baseRate: numeric('base_rate', { precision: 18, scale: 2 }).notNull(),
    roleMultiplier: numeric('role_multiplier', { precision: 8, scale: 4 }).notNull().default('1.0000'),
    regionalAdjustment: numeric('regional_adjustment', { precision: 8, scale: 4 })
      .notNull()
      .default('1.0000'),
    complexityAdjustment: numeric('complexity_adjustment', { precision: 8, scale: 4 })
      .notNull()
      .default('1.0000'),
    currency: varchar('currency', { length: 8 }).notNull().default('IDR'),
    isTaxable: boolean('is_taxable').notNull().default(true),
    effectiveDate: timestamp('effective_date', { withTimezone: true }).notNull(),
    expiryDate: timestamp('expiry_date', { withTimezone: true }),
    status: varchar('status', { length: 32 }).notNull().default('approved'), // draft | approved | superseded
    approvedBy: uuid('approved_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_rate_cards_tenant').on(t.tenantId)]
);

export const trainerAssignments = pgTable(
  'trainer_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    assignmentCode: varchar('assignment_code', { length: 64 }).notNull().unique(),
    cohortId: uuid('cohort_id')
      .notNull()
      .references(() => cohorts.id, { onDelete: 'restrict' }),
    programId: uuid('program_id')
      .notNull()
      .references(() => programs.id),
    curriculumVersion: varchar('curriculum_version', { length: 32 }).notNull(),
    trainerId: uuid('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'restrict' }),
    role: varchar('role', { length: 64 }).notNull(),
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }).notNull(),
    plannedHours: numeric('planned_hours', { precision: 8, scale: 2 }).notNull(),
    plannedMandays: numeric('planned_mandays', { precision: 8, scale: 4 }).notNull(),
    hoursPerManday: numeric('hours_per_manday', { precision: 5, scale: 2 })
      .notNull()
      .default('8.00'),
    // Immutable snapshot of the approved rate card at assignment approval time
    rateCardId: uuid('rate_card_id').references(() => trainerRateCards.id),
    rateCardSnapshot: jsonb('rate_card_snapshot').$type<Record<string, unknown>>().notNull(),
    plannedFee: numeric('planned_fee', { precision: 18, scale: 2 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('draft'),
    // draft | approved | confirmed | in_progress | completed | substituted | cancelled
    approvedBy: uuid('approved_by'),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_trainer_assignments_tenant').on(t.tenantId),
    index('idx_trainer_assignments_trainer').on(t.trainerId),
    index('idx_trainer_assignments_cohort').on(t.cohortId),
  ]
);

export const trainerTimesheets = pgTable(
  'trainer_timesheets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => trainerAssignments.id, { onDelete: 'restrict' }),
    trainerId: uuid('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'restrict' }),
    activityType: varchar('activity_type', { length: 50 }).notNull(),
    // teaching_delivery | lab_supervision | mentoring | assessment | curriculum_dev | preparation | travel
    workDate: timestamp('work_date', { withTimezone: true }).notNull(),
    rawActualHours: numeric('raw_actual_hours', { precision: 8, scale: 2 }).notNull(),
    eligibleHours: numeric('eligible_hours', { precision: 8, scale: 2 }).notNull(),
    computedMandays: numeric('computed_mandays', { precision: 8, scale: 4 }).notNull(),
    roundingRule: varchar('rounding_rule', { length: 32 }).notNull().default('exact'),
    evidenceNotes: text('evidence_notes'),
    status: varchar('status', { length: 32 }).notNull().default('submitted'),
    // draft | submitted | approved | rejected
    submittedBy: uuid('submitted_by').references(() => users.id),
    verifiedBy: uuid('verified_by').references(() => users.id),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_timesheets_assignment').on(t.assignmentId)]
);

// Immutable Trainer Credits Ledger (E08) — separate from Academic Credits, Mandays, and Trainer Fee
export const trainerCreditLedger = pgTable(
  'trainer_credit_ledger',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    trainerId: uuid('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'restrict' }),
    assignmentId: uuid('assignment_id').references(() => trainerAssignments.id),
    timesheetId: uuid('timesheet_id').references(() => trainerTimesheets.id),
    idempotencyKey: varchar('idempotency_key', { length: 120 }).notNull().unique(),
    entryType: varchar('entry_type', { length: 24 }).notNull(), // credit | reversal | adjustment
    reversesEntryId: uuid('reverses_entry_id'),
    creditCategory: varchar('credit_category', { length: 64 }).notNull(),
    // teaching | mentoring | lab_supervision | assessment | curriculum_dev | content_creation | qa_contribution
    activityQuantity: numeric('activity_quantity', { precision: 10, scale: 4 }).notNull(),
    creditWeight: numeric('credit_weight', { precision: 8, scale: 4 }).notNull(),
    multiplier: numeric('multiplier', { precision: 8, scale: 4 }).notNull().default('1.0000'),
    approvedCredits: numeric('approved_credits', { precision: 12, scale: 4 }).notNull(),
    policyVersion: varchar('policy_version', { length: 32 }).notNull().default('1.0'),
    approvedBy: uuid('approved_by').notNull(),
    reason: text('reason').notNull(),
    postedAt: timestamp('posted_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_credit_ledger_trainer').on(t.trainerId),
    index('idx_credit_ledger_tenant').on(t.tenantId),
  ]
);

// Trainer Compensation & Approval Workflow (E10)
export const trainerFeeCalculations = pgTable(
  'trainer_fee_calculations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    calculationNumber: varchar('calculation_number', { length: 64 }).notNull().unique(),
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => trainerAssignments.id, { onDelete: 'restrict' }),
    trainerId: uuid('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'restrict' }),
    cohortId: uuid('cohort_id')
      .notNull()
      .references(() => cohorts.id, { onDelete: 'restrict' }),
    compensationModel: varchar('compensation_model', { length: 40 }).notNull(),
    // hour | session | manday | class | fixed_contract | team_pool | hybrid
    approvedQuantity: numeric('approved_quantity', { precision: 10, scale: 4 }).notNull(),
    approvedRate: numeric('approved_rate', { precision: 18, scale: 2 }).notNull(),
    multiplier: numeric('multiplier', { precision: 8, scale: 4 }).notNull().default('1.0000'),
    baseFee: numeric('base_fee', { precision: 18, scale: 2 }).notNull(),
    adjustedFee: numeric('adjusted_fee', { precision: 18, scale: 2 }).notNull(),
    allowanceAmount: numeric('allowance_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    incentiveAmount: numeric('incentive_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    reimbursementAmount: numeric('reimbursement_amount', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'), // non-taxable component
    adjustmentAmount: numeric('adjustment_amount', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    grossFee: numeric('gross_fee', { precision: 18, scale: 2 }).notNull(),
    taxableAmount: numeric('taxable_amount', { precision: 18, scale: 2 }).notNull(),
    withholdingTax: numeric('withholding_tax', { precision: 18, scale: 2 }).notNull().default('0.00'),
    otherDeductions: numeric('other_deductions', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    netPayable: numeric('net_payable', { precision: 18, scale: 2 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('draft'),
    // draft | submitted | academic_verified | timesheet_verified | finance_verified | approved | payable_posted | payment_scheduled | paid | reconciled | closed | rejected | disputed | reversed | cancelled
    submittedBy: uuid('submitted_by'),
    academicVerifiedBy: uuid('academic_verified_by'),
    timesheetVerifiedBy: uuid('timesheet_verified_by'),
    financeVerifiedBy: uuid('finance_verified_by'),
    approvedBy: uuid('approved_by'),
    disputeReason: text('dispute_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_fee_calc_tenant').on(t.tenantId),
    index('idx_fee_calc_trainer').on(t.trainerId),
  ]
);

export const trainerPayments = pgTable(
  'trainer_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    paymentReference: varchar('payment_reference', { length: 80 }).notNull().unique(),
    idempotencyKey: varchar('idempotency_key', { length: 120 }).notNull().unique(),
    feeCalculationId: uuid('fee_calculation_id')
      .notNull()
      .references(() => trainerFeeCalculations.id, { onDelete: 'restrict' }),
    trainerId: uuid('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'restrict' }),
    amountPaid: numeric('amount_paid', { precision: 18, scale: 2 }).notNull(),
    paymentMethod: varchar('payment_method', { length: 40 }).notNull().default('bank_transfer'),
    status: varchar('status', { length: 32 }).notNull().default('scheduled'),
    // scheduled | paid | reconciled | reversed
    paidAt: timestamp('paid_at', { withTimezone: true }),
    approvedBy: uuid('approved_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_trainer_payments_tenant').on(t.tenantId),
    uniqueIndex('uq_trainer_payment_ref').on(t.paymentReference),
  ]
);

export const trainerEvaluations = pgTable(
  'trainer_evaluations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    trainerId: uuid('trainer_id')
      .notNull()
      .references(() => trainers.id, { onDelete: 'cascade' }),
    cohortId: uuid('cohort_id').references(() => cohorts.id),
    evaluatorType: varchar('evaluator_type', { length: 32 }).notNull(), // student | academic | peer
    overallScore: numeric('overall_score', { precision: 4, scale: 2 }).notNull(),
    deliveryQuality: numeric('delivery_quality', { precision: 4, scale: 2 }).notNull(),
    technicalDepth: numeric('technical_depth', { precision: 4, scale: 2 }).notNull(),
    comments: text('comments'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_trainer_evals_trainer').on(t.trainerId)]
);
