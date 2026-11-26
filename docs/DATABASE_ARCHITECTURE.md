# Database Architecture & ERD Reference

- **Engine:** PostgreSQL (SQL migration in `drizzle/0000_initial_enterprise_schema.sql`)
- **Total Tables Implemented:** 61 tables across 7 logical domains (`src/db/schema/*.ts`)

## Logical Domains

1. **Organization & Security (`org-security.ts`):** `organizations`, `tenants`, `partners`, `partner_contracts`, `regional_offices`, `cost_centers`, `users`, `roles`, `permissions`, `role_permissions`, `tenant_memberships`, `user_sessions`, `approval_workflows`, `feature_flags`, `audit_events`.
2. **CRM & Admission (`crm-admission.ts`):** `campaigns`, `leads`, `commission_rules`, `admission_applications`.
3. **Academic (`academic.ts`):** `specializations`, `competency_levels`, `programs`, `curriculum_versions`, `students`, `cohorts`, `enrollments`, `class_sessions`, `class_attendance`.
4. **Trainer & Faculty (`trainer.ts`):** `trainers`, `trainer_certifications`, `trainer_rate_cards`, `trainer_assignments`, `trainer_timesheets`, `trainer_credit_ledger`, `trainer_fee_calculations`, `trainer_payments`, `trainer_evaluations`.
5. **Learning & Cyber Lab (`learning-lab.ts`):** `learning_modules`, `learning_progress`, `assessments`, `assessment_results`, `competency_passports`, `lab_templates`, `lab_sessions`.
6. **Finance & Outbox (`finance.ts`):** `invoices`, `payments`, `refunds`, `class_costs`, `partner_settlements`, `chart_of_accounts`, `accounting_periods`, `journal_entries`, `journal_lines`, `integration_outbox`.
7. **Graduation, Career & Governance (`graduation-governance.ts`):** `graduation_records`, `certificates`, `employers`, `job_vacancies`, `alumni_profiles`, `notifications`, `quality_findings`.

## Key Integrity Invariants

- **Immutable Ledgers:** `trainer_credit_ledger` and `journal_entries` are append-only; corrections are recorded via `reversal` entries referencing `reverses_entry_id` / `reverses_journal_id`.
- **Rate Card Snapshots:** `trainer_assignments.rate_card_snapshot` preserves the approved rate card at assignment time so future rate card revisions never alter historical fees.
- **Tenant Context:** All tenant-owned tables store `tenant_id` referencing `tenants.id` (`ON DELETE RESTRICT`) with indexes on `tenant_id`.
- **Ephemeral Lab Security:** `lab_sessions` stores `ephemeral_token_hash` (SHA-256), never plaintext credentials.

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ TENANTS : provisions
  TENANTS ||--o{ PARTNERS : scopes
  PARTNERS ||--o{ PARTNER_CONTRACTS : governs
  TENANTS ||--o{ COHORTS : owns
  PROGRAMS ||--o{ COHORTS : instantiates
  COHORTS ||--o{ ENROLLMENTS : accepts
  STUDENTS ||--o{ ENROLLMENTS : holds
  ENROLLMENTS ||--o{ INVOICES : bills
  INVOICES ||--o{ PAYMENTS : settles
  COHORTS ||--o{ TRAINER_ASSIGNMENTS : staffs
  TRAINERS ||--o{ TRAINER_ASSIGNMENTS : fulfills
  TRAINER_ASSIGNMENTS ||--o{ TRAINER_TIMESHEETS : records
  TRAINER_TIMESHEETS ||--o{ TRAINER_CREDIT_LEDGER : posts
  TRAINER_ASSIGNMENTS ||--o{ TRAINER_FEE_CALCULATIONS : computes
  TRAINER_FEE_CALCULATIONS ||--o{ TRAINER_PAYMENTS : disburses
```
