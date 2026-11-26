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
} from 'drizzle-orm/pg-core';
import { tenants, users, regionalOffices } from './org-security';
import { admissionApplications } from './crm-admission';

export const specializations = pgTable('specializations', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code', { length: 32 }).notNull().unique(), // CF | OF | DF | GV
  name: varchar('name', { length: 150 }).notNull(),
  description: text('description').notNull(),
  displayOrder: integer('display_order').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const competencyLevels = pgTable('competency_levels', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code', { length: 32 }).notNull().unique(), // FOUNDATION | BASIC | INTERMEDIATE | ADVANCED
  name: varchar('name', { length: 100 }).notNull(),
  rankOrder: integer('rank_order').notNull(),
});

export const programs = pgTable('programs', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code', { length: 32 }).notNull().unique(), // CF-001, OF-B01, OF-I01, OF-A01, DF-B01, DF-I01, DF-A01, GV-B01, GV-I01, GV-A01
  name: varchar('name', { length: 220 }).notNull(),
  specializationId: uuid('specialization_id')
    .notNull()
    .references(() => specializations.id),
  competencyLevelId: uuid('competency_level_id')
    .notNull()
    .references(() => competencyLevels.id),
  currentVersion: varchar('current_version', { length: 32 }).notNull().default('1.0.0'),
  summary: text('summary').notNull(),
  prerequisites: jsonb('prerequisites').$type<string[]>().notNull().default([]),
  learningObjectives: jsonb('learning_objectives').$type<string[]>().notNull().default([]),
  requiredCompetencies: jsonb('required_competencies').$type<string[]>().notNull().default([]),
  durationWeeks: integer('duration_weeks').notNull(),
  academicCredits: numeric('academic_credits', { precision: 6, scale: 2 }).notNull(),
  theoryHours: integer('theory_hours').notNull(),
  practicalHours: integer('practical_hours').notNull(),
  assessmentHours: integer('assessment_hours').notNull(),
  minAttendancePct: numeric('min_attendance_pct', { precision: 5, scale: 2 })
    .notNull()
    .default('80.00'),
  minCompetencyScore: numeric('min_competency_score', { precision: 5, scale: 2 })
    .notNull()
    .default('75.00'),
  requiresCapstone: boolean('requires_capstone').notNull().default(true),
  deliveryMethods: jsonb('delivery_methods').$type<string[]>().notNull().default(['hybrid']),
  tuitionFee: numeric('tuition_fee', { precision: 18, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 8 }).notNull().default('IDR'),
  trainerRequirements: jsonb('trainer_requirements').$type<Record<string, unknown>>().notNull().default({}),
  labRequirements: jsonb('lab_requirements').$type<Record<string, unknown>>().notNull().default({}),
  status: varchar('status', { length: 32 }).notNull().default('published'), // draft | approved | published | archived
  approvedBy: uuid('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const curriculumVersions = pgTable('curriculum_versions', {
  id: uuid('id').defaultRandom().primaryKey(),
  programId: uuid('program_id')
    .notNull()
    .references(() => programs.id, { onDelete: 'cascade' }),
  version: varchar('version', { length: 32 }).notNull(),
  syllabusSummary: text('syllabus_summary').notNull(),
  modules: jsonb('modules')
    .$type<Array<{ code: string; title: string; theoryHours: number; practicalHours: number }>>()
    .notNull()
    .default([]),
  status: varchar('status', { length: 32 }).notNull().default('approved'), // draft | review | approved | superseded
  approvedBy: uuid('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const students = pgTable(
  'students',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    userId: uuid('user_id').references(() => users.id),
    studentNumber: varchar('student_number', { length: 50 }).notNull().unique(),
    fullName: varchar('full_name', { length: 200 }).notNull(),
    email: varchar('email', { length: 180 }).notNull(),
    phone: varchar('phone', { length: 50 }),
    academicStatus: varchar('academic_status', { length: 32 }).notNull().default('active'),
    // active | leave | graduated | alumni | suspended | withdrawn
    employerConsentGranted: boolean('employer_consent_granted').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_students_tenant').on(t.tenantId)]
);

export const cohorts = pgTable(
  'cohorts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    cohortCode: varchar('cohort_code', { length: 50 }).notNull().unique(),
    name: varchar('name', { length: 200 }).notNull(),
    programId: uuid('program_id')
      .notNull()
      .references(() => programs.id),
    curriculumVersion: varchar('curriculum_version', { length: 32 }).notNull(),
    regionalOfficeId: uuid('regional_office_id').references(() => regionalOffices.id),
    startDate: timestamp('start_date', { withTimezone: true }).notNull(),
    endDate: timestamp('end_date', { withTimezone: true }).notNull(),
    minEnrollment: integer('min_enrollment').notNull().default(10),
    maxCapacity: integer('max_capacity').notNull().default(25),
    deliveryMethod: varchar('delivery_method', { length: 32 }).notNull().default('hybrid'),
    approvedBudgetAmount: numeric('approved_budget_amount', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    status: varchar('status', { length: 32 }).notNull().default('proposed'),
    // proposed | budget_approved | open | in_progress | completed | closed | cancelled
    approvedBy: uuid('approved_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_cohorts_tenant').on(t.tenantId)]
);

export const enrollments = pgTable(
  'enrollments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    enrollmentCode: varchar('enrollment_code', { length: 50 }).notNull().unique(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'restrict' }),
    cohortId: uuid('cohort_id')
      .notNull()
      .references(() => cohorts.id, { onDelete: 'restrict' }),
    programId: uuid('program_id')
      .notNull()
      .references(() => programs.id),
    admissionApplicationId: uuid('admission_application_id').references(
      () => admissionApplications.id
    ),
    contractedTuition: numeric('contracted_tuition', { precision: 18, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 18, scale: 2 })
      .notNull()
      .default('0.00'),
    netTuition: numeric('net_tuition', { precision: 18, scale: 2 }).notNull(),
    paymentStatus: varchar('payment_status', { length: 32 }).notNull().default('unpaid'),
    // unpaid | partial | paid | refunded
    status: varchar('status', { length: 32 }).notNull().default('pending_payment'),
    // pending_payment | active | completed | transferred | cancelled | refunded
    attendancePct: numeric('attendance_pct', { precision: 5, scale: 2 }).notNull().default('0.00'),
    finalScore: numeric('final_score', { precision: 5, scale: 2 }),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('idx_enrollments_tenant').on(t.tenantId),
    index('idx_enrollments_cohort').on(t.cohortId),
  ]
);

export const classSessions = pgTable(
  'class_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    cohortId: uuid('cohort_id')
      .notNull()
      .references(() => cohorts.id, { onDelete: 'cascade' }),
    sessionNumber: integer('session_number').notNull(),
    title: varchar('title', { length: 220 }).notNull(),
    scheduledStart: timestamp('scheduled_start', { withTimezone: true }).notNull(),
    scheduledEnd: timestamp('scheduled_end', { withTimezone: true }).notNull(),
    deliveryMode: varchar('delivery_mode', { length: 32 }).notNull().default('hybrid'),
    status: varchar('status', { length: 32 }).notNull().default('scheduled'), // scheduled | live | completed | cancelled
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_sessions_cohort').on(t.cohortId)]
);

export const classAttendance = pgTable(
  'class_attendance',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => classSessions.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 24 }).notNull(), // present | late | excused | absent
    recordedBy: uuid('recorded_by').references(() => users.id),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('idx_attendance_session').on(t.sessionId)]
);
