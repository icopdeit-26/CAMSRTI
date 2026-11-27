import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  numeric,
  integer,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { tenants, users } from './org-security';
import { programs, cohorts, students } from './academic';

export const learningModules = pgTable(
  'learning_modules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    programId: uuid('program_id')
      .notNull()
      .references(() => programs.id, { onDelete: 'cascade' }),
    moduleCode: varchar('module_code', { length: 50 }).notNull(),
    title: varchar('title', { length: 220 }).notNull(),
    sequenceOrder: integer('sequence_order').notNull(),
    prerequisiteModuleId: uuid('prerequisite_module_id'),
    contentType: varchar('content_type', { length: 32 }).notNull().default('lesson'), // lesson | video | reading | lab | quiz
    estimatedMinutes: integer('estimated_minutes').notNull().default(60),
    contentBody: text('content_body'),
    curriculumVersion: varchar('curriculum_version', { length: 32 }),
    publicationStatus: varchar('publication_status', { length: 24 }).notNull().default('published'),
    authoredBy: uuid('authored_by').references(() => users.id),
    publishedBy: uuid('published_by').references(() => users.id),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_learning_modules_program').on(t.programId)]
);

export const learningProgress = pgTable(
  'learning_progress',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    moduleId: uuid('module_id')
      .notNull()
      .references(() => learningModules.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 24 }).notNull().default('not_started'), // not_started | in_progress | completed
    progressPct: integer('progress_pct').notNull().default(0),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_learning_progress_student').on(t.studentId)]
);

export const assessments = pgTable(
  'assessments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    cohortId: uuid('cohort_id')
      .notNull()
      .references(() => cohorts.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 220 }).notNull(),
    assessmentType: varchar('assessment_type', { length: 32 }).notNull(),
    // placement | formative | summative | practical_exam | capstone
    maxScore: numeric('max_score', { precision: 6, scale: 2 }).notNull().default('100.00'),
    passingScore: numeric('passing_score', { precision: 6, scale: 2 }).notNull().default('75.00'),
    rubric: jsonb('rubric').$type<Record<string, unknown>>().notNull().default({}),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    closesAt: timestamp('closes_at', { withTimezone: true }),
    publicationStatus: varchar('publication_status', { length: 24 }).notNull().default('legacy'),
    authoredBy: uuid('authored_by').references(() => users.id),
    publishedBy: uuid('published_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_assessments_cohort').on(t.cohortId)]
);

export const assessmentResults = pgTable(
  'assessment_results',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    assessmentId: uuid('assessment_id')
      .notNull()
      .references(() => assessments.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    score: numeric('score', { precision: 6, scale: 2 }).notNull(),
    passed: boolean('passed').notNull(),
    evidenceUri: text('evidence_uri'),
    gradedBy: uuid('graded_by').references(() => users.id),
    gradedAt: timestamp('graded_at', { withTimezone: true }).defaultNow().notNull(),
    feedback: text('feedback'),
  },
  (t) => [index('idx_assessment_results_student').on(t.studentId)]
);

export const assessmentSubmissions = pgTable('assessment_submissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id),
  assessmentId: uuid('assessment_id').notNull().references(() => assessments.id),
  studentId: uuid('student_id').notNull().references(() => students.id),
  responseText: text('response_text').notNull(),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow().notNull(),
  status: varchar('status', { length: 24 }).notNull().default('submitted'),
}, t => [uniqueIndex('uq_assessment_submission_student').on(t.assessmentId,t.studentId)]);

export const competencyPassports = pgTable(
  'competency_passports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    competencyCode: varchar('competency_code', { length: 64 }).notNull(),
    competencyName: varchar('competency_name', { length: 200 }).notNull(),
    verifiedByAssessmentId: uuid('verified_by_assessment_id')
      .notNull()
      .references(() => assessments.id),
    evidenceSummary: text('evidence_summary').notNull(),
    verifiedBy: uuid('verified_by').notNull().references(() => users.id),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_passport_student').on(t.studentId)]
);

// Isolated Cyber Lab Control Plane (M21) — NEVER stores static/permanent lab credentials
export const labTemplates = pgTable('lab_templates', {
  id: uuid('id').defaultRandom().primaryKey(),
  templateCode: varchar('template_code', { length: 64 }).notNull().unique(),
  name: varchar('name', { length: 200 }).notNull(),
  domain: varchar('domain', { length: 48 }).notNull(),
  // networking | linux | windows | offensive_authorized | web_security | soc_siem | dfir | grc_enterprise
  isolationProfile: varchar('isolation_profile', { length: 64 }).notNull().default('vlan_isolated_no_egress'),
  maxCpuCores: integer('max_cpu_cores').notNull().default(2),
  maxMemoryMb: integer('max_memory_mb').notNull().default(4096),
  maxSessionMinutes: integer('max_session_minutes').notNull().default(180),
  hourlyCostAmount: numeric('hourly_cost_amount', { precision: 12, scale: 2 })
    .notNull()
    .default('25000.00'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const labSessions = pgTable(
  'lab_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => labTemplates.id),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id),
    cohortId: uuid('cohort_id').references(() => cohorts.id),
    sessionCode: varchar('session_code', { length: 64 }).notNull().unique(),
    networkSegment: varchar('network_segment', { length: 80 }).notNull(),
    egressPolicy: varchar('egress_policy', { length: 64 }).notNull().default('deny_all_prod'),
    ephemeralTokenHash: varchar('ephemeral_token_hash', { length: 128 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('provisioned'),
    // reserved | provisioned | active | expired | terminated | emergency_shutdown
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    terminatedAt: timestamp('terminated_at', { withTimezone: true }),
    terminationReason: text('termination_reason'),
    estimatedCost: numeric('estimated_cost', { precision: 18, scale: 2 }).notNull().default('0.00'),
  },
  (t) => [
    index('idx_lab_sessions_tenant').on(t.tenantId),
    index('idx_lab_sessions_student').on(t.studentId),
  ]
);
