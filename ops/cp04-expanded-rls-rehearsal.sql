-- CP-04F: versioned REHEARSAL ONLY, based on 45 missing policies observed on 2026-11-30.
-- Outside drizzle/ intentionally. Never use as an automatic production migration.
-- Run only in a disposable clone with a migration owner and explicit review.
-- This file ALWAYS rolls back. It does not authorize a production migration.
-- Before converting to a durable migration: certify authenticated routes, HQ,
-- pre-auth paths, nullable global data, child relations, all write cases,
-- backup/restore, runtime role and public catalog behavior.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.accounting_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_periods FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.accounting_periods
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.admission_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admission_applications FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.admission_applications
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.approval_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_workflows FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.approval_workflows
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.assessment_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_results FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.assessment_results
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.assessment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_submissions FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.assessment_submissions
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.assessments
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.campaigns
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.class_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_attendance FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.class_attendance
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.class_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_costs FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.class_costs
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.class_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.class_sessions
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohorts FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.cohorts
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_rules FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.commission_rules
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.cost_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_centers FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.cost_centers
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.integration_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.integration_outbox
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.invoices
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.lab_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.lab_sessions
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.leads
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.learning_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_progress FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.learning_progress
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.learning_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_releases FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_release_cohort_scope ON public.learning_releases
  FOR ALL USING (EXISTS (SELECT 1 FROM public.cohorts c WHERE c.id = learning_releases.cohort_id AND c.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid))
  WITH CHECK (EXISTS (SELECT 1 FROM public.cohorts c WHERE c.id = learning_releases.cohort_id AND c.tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid));

ALTER TABLE public.lms_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_activities FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.lms_activities
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.lms_discussion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_discussion FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.lms_discussion
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.lms_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.lms_documents
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.lms_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_media FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.lms_media
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.lms_media_quota ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_media_quota FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.lms_media_quota
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.lms_question_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_question_bank FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.lms_question_bank
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.lms_security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_security_events FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.lms_security_events
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.lms_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_submissions FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.lms_submissions
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.lms_transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_transcripts FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.lms_transcripts
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.notifications
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.partner_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_contracts FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.partner_contracts
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.partner_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_settlements FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.partner_settlements
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partners FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.partners
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.payments
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.quality_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quality_findings FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.quality_findings
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.refunds
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.regional_offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regional_offices FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.regional_offices
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.trainer_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_assignments FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.trainer_assignments
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.trainer_certifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_certifications FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.trainer_certifications
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.trainer_credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_credit_ledger FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.trainer_credit_ledger
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.trainer_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_evaluations FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.trainer_evaluations
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.trainer_fee_calculations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_fee_calculations FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.trainer_fee_calculations
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.trainer_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_payments FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.trainer_payments
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.trainer_rate_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_rate_cards FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.trainer_rate_cards
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.trainer_timesheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_timesheets FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.trainer_timesheets
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE public.trainers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainers FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_v9_candidate ON public.trainers
  FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

-- Inspect the candidate inventory before unconditional rollback.
SELECT count(*) AS force_rls_tables FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relforcerowsecurity;
SELECT count(*) AS policies FROM pg_policies WHERE schemaname='public';
ROLLBACK;
