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
} from 'drizzle-orm/pg-core';
import { tenants, users } from './org-security';
import { students, cohorts, programs, enrollments } from './academic';

export const graduationRecords = pgTable(
  'graduation_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    enrollmentId: uuid('enrollment_id')
      .notNull()
      .references(() => enrollments.id, { onDelete: 'restrict' }),
    cohortId: uuid('cohort_id')
      .notNull()
      .references(() => cohorts.id),
    programId: uuid('program_id')
      .notNull()
      .references(() => programs.id),
    attendancePct: numeric('attendance_pct', { precision: 5, scale: 2 }).notNull(),
    finalScore: numeric('final_score', { precision: 5, scale: 2 }).notNull(),
    capstonePassed: boolean('capstone_passed').notNull().default(false),
    tuitionCleared: boolean('tuition_cleared').notNull().default(false),
    eligibilityStatus: varchar('eligibility_status', { length: 32 }).notNull().default('eligible'),
    // ineligible | eligible | academic_reviewed | approved | graduated
    approvedBy: uuid('approved_by').references(() => users.id),
    graduatedAt: timestamp('graduated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_graduation_student').on(t.studentId)]
);

export const certificates = pgTable(
  'certificates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    certificateNumber: varchar('certificate_number', { length: 80 }).notNull().unique(),
    verificationCode: varchar('verification_code', { length: 64 }).notNull().unique(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    graduationRecordId: uuid('graduation_record_id').references(() => graduationRecords.id),
    programId: uuid('program_id')
      .notNull()
      .references(() => programs.id),
    // Explicitly distinguishes internal RTI certificates from external third-party certifications
    issuerType: varchar('issuer_type', { length: 32 }).notNull().default('rti_internal'),
    // rti_internal | external_third_party
    issuerName: varchar('issuer_name', { length: 180 }).notNull().default('RTI Institute'),
    recipientName: varchar('recipient_name', { length: 200 }).notNull(),
    programTitle: varchar('program_title', { length: 220 }).notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).defaultNow().notNull(),
    issuedBy: uuid('issued_by').notNull().references(() => users.id),
    status: varchar('status', { length: 24 }).notNull().default('valid'), // valid | revoked | superseded
    revocationReason: text('revocation_reason'),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    index('idx_certs_verification').on(t.verificationCode),
    index('idx_certs_student').on(t.studentId),
  ]
);

export const employers = pgTable('employers', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyName: varchar('company_name', { length: 200 }).notNull(),
  industry: varchar('industry', { length: 120 }).notNull(),
  contactEmail: varchar('contact_email', { length: 180 }).notNull(),
  verified: boolean('verified').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const jobVacancies = pgTable('job_vacancies', {
  id: uuid('id').defaultRandom().primaryKey(),
  employerId: uuid('employer_id')
    .notNull()
    .references(() => employers.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 200 }).notNull(),
  specializationTrack: varchar('specialization_track', { length: 32 }).notNull(), // OF | DF | GV
  location: varchar('location', { length: 120 }).notNull(),
  employmentType: varchar('employment_type', { length: 40 }).notNull().default('full_time'),
  status: varchar('status', { length: 24 }).notNull().default('open'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const alumniProfiles = pgTable(
  'alumni_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' })
      .unique(),
    graduationYear: varchar('graduation_year', { length: 8 }).notNull(),
    currentEmployer: varchar('current_employer', { length: 200 }),
    currentRole: varchar('current_role', { length: 180 }),
    employmentStatus: varchar('employment_status', { length: 40 }).notNull().default('seeking'),
    // employed_cybersecurity | employed_other | seeking | continuing_education | entrepreneur
    openToMentoring: boolean('open_to_mentoring').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_alumni_tenant').on(t.tenantId)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channel: varchar('channel', { length: 32 }).notNull().default('in_app'), // in_app | email | whatsapp
    eventType: varchar('event_type', { length: 64 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    body: text('body').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_notifications_user').on(t.recipientUserId)]
);

export const qualityFindings = pgTable(
  'quality_findings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    findingCode: varchar('finding_code', { length: 64 }).notNull().unique(),
    category: varchar('category', { length: 48 }).notNull(), // academic_quality | trainer_quality | partner_audit | complaint | risk | compliance
    severity: varchar('severity', { length: 24 }).notNull().default('medium'), // low | medium | high | critical
    summary: text('summary').notNull(),
    rootCause: text('root_cause'),
    correctiveAction: text('corrective_action'),
    status: varchar('status', { length: 32 }).notNull().default('open'), // open | investigating | action_planned | verified | closed
    reportedBy: uuid('reported_by').notNull().references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_qa_findings_tenant').on(t.tenantId)]
);
