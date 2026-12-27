import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  numeric,
  jsonb,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { tenants, partners, users, costCenters } from './org-security';
import { students, cohorts, enrollments } from './academic';

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    invoiceNumber: varchar('invoice_number', { length: 64 }).notNull().unique(),
    enrollmentId: uuid('enrollment_id').references(() => enrollments.id),
    studentId: uuid('student_id').references(() => students.id),
    cohortId: uuid('cohort_id').references(() => cohorts.id),
    billToName: varchar('bill_to_name', { length: 200 }).notNull(),
    invoiceType: varchar('invoice_type', { length: 32 }).notNull().default('student_tuition'),
    // student_tuition | corporate_tuition | certification_fee
    subtotalAmount: numeric('subtotal_amount', { precision: 18, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    taxAmount: numeric('tax_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    totalAmount: numeric('total_amount', { precision: 18, scale: 2 }).notNull(),
    paidAmount: numeric('paid_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    currency: varchar('currency', { length: 8 }).notNull().default('IDR'),
    // Separate statuses for invoice vs payment vs revenue recognition
    invoiceStatus: varchar('invoice_status', { length: 32 }).notNull().default('issued'),
    // draft | issued | partially_paid | paid | void | refunded
    revenueRecognitionStatus: varchar('revenue_recognition_status', { length: 32 })
      .notNull()
      .default('deferred'),
    // deferred | partially_recognized | recognized | reversed
    dueDate: timestamp('due_date', { withTimezone: true }).notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_invoices_tenant').on(t.tenantId),
    index('idx_invoices_enrollment').on(t.enrollmentId),
  ]
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    paymentNumber: varchar('payment_number', { length: 64 }).notNull().unique(),
    idempotencyKey: varchar('idempotency_key', { length: 120 }).notNull().unique(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'restrict' }),
    amount: numeric('amount', { precision: 18, scale: 2 }).notNull(),
    paymentChannel: varchar('payment_channel', { length: 50 }).notNull().default('bank_transfer'),
    // bank_transfer | virtual_account | hosted_gateway | partner_collection
    externalReference: varchar('external_reference', { length: 120 }),
    status: varchar('status', { length: 32 }).notNull().default('verified'), // pending | verified | reconciled | reversed
    verifiedBy: uuid('verified_by').references(() => users.id),
    paidAt: timestamp('paid_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_payments_invoice').on(t.invoiceId)]
);

export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    refundNumber: varchar('refund_number', { length: 64 }).notNull().unique(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'restrict' }),
    enrollmentId: uuid('enrollment_id').references(() => enrollments.id),
    refundAmount: numeric('refund_amount', { precision: 18, scale: 2 }).notNull(),
    reason: text('reason').notNull(),
    status: varchar('status', { length: 32 }).notNull().default('requested'),
    // requested | approved | processed | rejected
    disbursementReference: varchar('disbursement_reference', { length: 120 }).unique(),
    requestedBy: uuid('requested_by').notNull().references(() => users.id),
    approvedBy: uuid('approved_by').references(() => users.id),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_refunds_tenant').on(t.tenantId)]
);

export const classCosts = pgTable(
  'class_costs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    cohortId: uuid('cohort_id')
      .notNull()
      .references(() => cohorts.id, { onDelete: 'restrict' }),
    costCenterId: uuid('cost_center_id').references(() => costCenters.id),
    costCategory: varchar('cost_category', { length: 48 }).notNull(),
    // trainer_cost | lab_cost | facility_cost | learning_material | certification_cost | marketing_cost | sales_commission | partner_share | admin_other
    description: varchar('description', { length: 240 }).notNull(),
    plannedAmount: numeric('planned_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    actualAmount: numeric('actual_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    sourceReference: varchar('source_reference', { length: 120 }),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_class_costs_cohort').on(t.cohortId)]
);

export const partnerSettlements = pgTable(
  'partner_settlements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    settlementNumber: varchar('settlement_number', { length: 64 }).notNull().unique(),
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'restrict' }),
    cohortId: uuid('cohort_id').references(() => cohorts.id),
    periodCode: varchar('period_code', { length: 16 }).notNull(), // YYYY-MM
    eligibleCollectionAmount: numeric('eligible_collection_amount', {
      precision: 18,
      scale: 2,
    }).notNull(),
    schemeApplied: varchar('scheme_applied', { length: 50 }).notNull(),
    rateApplied: numeric('rate_applied', { precision: 8, scale: 4 }).notNull(),
    grossShareAmount: numeric('gross_share_amount', { precision: 18, scale: 2 }).notNull(),
    adjustmentAmount: numeric('adjustment_amount', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    netPayableAmount: numeric('net_payable_amount', { precision: 18, scale: 2 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('calculated'),
    // calculated | approved | payable_posted | paid | reconciled | disputed | reversed
    approvedBy: uuid('approved_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_settlements_partner').on(t.partnerId)]
);

export const chartOfAccounts = pgTable('chart_of_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  accountCode: varchar('account_code', { length: 32 }).notNull().unique(),
  accountName: varchar('account_name', { length: 180 }).notNull(),
  accountType: varchar('account_type', { length: 32 }).notNull(), // asset | liability | equity | revenue | expense
  normalBalance: varchar('normal_balance', { length: 16 }).notNull(), // debit | credit
  isActive: boolean('is_active').notNull().default(true),
});

export const accountingPeriods = pgTable(
  'accounting_periods',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    periodCode: varchar('period_code', { length: 16 }).notNull(), // e.g. 2026-11
    startDate: timestamp('start_date', { withTimezone: true }).notNull(),
    endDate: timestamp('end_date', { withTimezone: true }).notNull(),
    isLocked: boolean('is_locked').notNull().default(false),
    closedBy: uuid('closed_by'),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [
    index('idx_periods_tenant').on(t.tenantId, t.periodCode),
    uniqueIndex('cams_accounting_period_tenant_code_uq').on(t.tenantId, t.periodCode),
  ]
);

// Immutable Balanced Subledger Journal Entries (E15)
export const journalEntries = pgTable(
  'journal_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    journalNumber: varchar('journal_number', { length: 64 }).notNull().unique(),
    periodCode: varchar('period_code', { length: 16 }).notNull(),
    entryDate: timestamp('entry_date', { withTimezone: true }).defaultNow().notNull(),
    sourceType: varchar('source_type', { length: 64 }).notNull(),
    // tuition_invoice | tuition_payment | revenue_recognition | trainer_payable | trainer_payment | partner_settlement | refund | reversal
    sourceId: uuid('source_id'),
    reversesJournalId: uuid('reverses_journal_id'),
    description: text('description').notNull(),
    totalDebit: numeric('total_debit', { precision: 18, scale: 2 }).notNull(),
    totalCredit: numeric('total_credit', { precision: 18, scale: 2 }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('posted'), // posted | reversed
    createdBy: uuid('created_by').notNull(),
    approvedBy: uuid('approved_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_journals_tenant').on(t.tenantId)]
);

export const journalLines = pgTable(
  'journal_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    journalEntryId: uuid('journal_entry_id')
      .notNull()
      .references(() => journalEntries.id, { onDelete: 'restrict' }),
    accountCode: varchar('account_code', { length: 32 }).notNull(),
    costCenterId: uuid('cost_center_id').references(() => costCenters.id),
    debitAmount: numeric('debit_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    creditAmount: numeric('credit_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    memo: varchar('memo', { length: 250 }),
  },
  (t) => [index('idx_journal_lines_entry').on(t.journalEntryId)]
);

// Outbox pattern for RTICore Finance & External Ecosystem Integration
export const integrationOutbox = pgTable(
  'integration_outbox',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    targetSystem: varchar('target_system', { length: 64 }).notNull(), // rticore_finance | trainlive | payment_gateway | whatsapp | email
    eventType: varchar('event_type', { length: 80 }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 120 }).notNull().unique(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    status: varchar('status', { length: 32 }).notNull().default('pending'), // pending | dispatched | acknowledged | failed | disabled_by_flag
    externalReference: varchar('external_reference', { length: 120 }),
    reconciliationStatus: varchar('reconciliation_status', { length: 32 }).notNull().default('unreconciled'),
    lastError: text('last_error'),
    attemptCount: integer('attempt_count').notNull().default(0),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
    leaseToken: uuid('lease_token'),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
    payloadHash: varchar('payload_hash', { length: 64 }),
    remoteJournalId: varchar('remote_journal_id', { length: 120 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (t) => [index('idx_outbox_status').on(t.targetSystem, t.status)]
);
