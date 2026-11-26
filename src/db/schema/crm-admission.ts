import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  numeric,
  integer,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';
import { tenants, users, partners } from './org-security';

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    code: varchar('code', { length: 64 }).notNull().unique(),
    name: varchar('name', { length: 200 }).notNull(),
    channel: varchar('channel', { length: 64 }).notNull(), // digital | campus_roadshow | corporate_event | referral | organic
    utmSource: varchar('utm_source', { length: 100 }),
    utmMedium: varchar('utm_medium', { length: 100 }),
    utmCampaign: varchar('utm_campaign', { length: 100 }),
    budgetAmount: numeric('budget_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    spentAmount: numeric('spent_amount', { precision: 18, scale: 2 }).notNull().default('0.00'),
    status: varchar('status', { length: 32 }).notNull().default('active'),
    startDate: timestamp('start_date', { withTimezone: true }),
    endDate: timestamp('end_date', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_campaigns_tenant').on(t.tenantId)]
);

export const leads = pgTable(
  'leads',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    leadCode: varchar('lead_code', { length: 50 }).notNull().unique(),
    fullName: varchar('full_name', { length: 200 }).notNull(),
    email: varchar('email', { length: 180 }).notNull(),
    phone: varchar('phone', { length: 50 }).notNull(),
    organizationName: varchar('organization_name', { length: 200 }),
    leadType: varchar('lead_type', { length: 32 }).notNull().default('individual'), // individual | corporate
    interestedProgramCode: varchar('interested_program_code', { length: 32 }),
    source: varchar('source', { length: 64 }).notNull().default('website'),
    campaignId: uuid('campaign_id').references(() => campaigns.id),
    referralPartnerId: uuid('referral_partner_id').references(() => partners.id),
    assignedSalesUserId: uuid('assigned_sales_user_id').references(() => users.id),
    score: integer('score').notNull().default(0),
    stage: varchar('stage', { length: 32 }).notNull().default('new'),
    // new | contacted | qualified | consultation | proposal | converted | lost
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_leads_tenant').on(t.tenantId),
    index('idx_leads_email').on(t.email),
  ]
);

export const commissionRules = pgTable(
  'commission_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    ruleCode: varchar('rule_code', { length: 50 }).notNull().unique(),
    name: varchar('name', { length: 180 }).notNull(),
    commissionType: varchar('commission_type', { length: 32 }).notNull(), // percentage | fixed_per_enrollment
    rate: numeric('rate', { precision: 10, scale: 4 }).notNull(),
    effectiveDate: timestamp('effective_date', { withTimezone: true }).notNull(),
    isActive: varchar('is_active', { length: 16 }).notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_commission_rules_tenant').on(t.tenantId)]
);

export const admissionApplications = pgTable(
  'admission_applications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    applicationNumber: varchar('application_number', { length: 50 }).notNull().unique(),
    leadId: uuid('lead_id').references(() => leads.id),
    applicantName: varchar('applicant_name', { length: 200 }).notNull(),
    applicantEmail: varchar('applicant_email', { length: 180 }).notNull(),
    applicantPhone: varchar('applicant_phone', { length: 50 }).notNull(),
    programCode: varchar('program_code', { length: 32 }).notNull(),
    educationBackground: varchar('education_background', { length: 150 }),
    priorExperienceYears: integer('prior_experience_years').notNull().default(0),
    placementTestScore: numeric('placement_test_score', { precision: 6, scale: 2 }),
    documentsVerified: varchar('documents_verified', { length: 24 }).notNull().default('pending'),
    status: varchar('status', { length: 32 }).notNull().default('submitted'),
    // submitted | screening | placement_test | approved | offered | waitlisted | rejected | enrolled
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_admissions_tenant').on(t.tenantId)]
);
