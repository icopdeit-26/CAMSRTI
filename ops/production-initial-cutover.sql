-- DP-03/04: INITIAL EMPTY production cutover candidate.
-- REVIEW AND PROTECTED MERGE REQUIRED before production use.
-- Operator must independently verify the direct endpoint ep-shiny-star-bi436oxo,
-- recovery checkpoint, maintenance window, approved application SHA and paused traffic.
-- Execute ALL statements in one transaction (psql -X -v ON_ERROR_STOP=1 -1).
-- In that SAME transaction set cams.production_cutover=CAMS_INITIAL_PRODUCTION_CUTOVER_V1
-- from the protected operator session. Do not execute on a populated database.
-- No COMMIT or BEGIN inside this file: the caller owns the atomic transaction.
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
SET LOCAL row_security=off;
SELECT pg_advisory_xact_lock(79132601);
DO $preflight$
DECLARE t record; n bigint; tables int:=0;
BEGIN
 IF current_setting('cams.production_cutover',true) IS DISTINCT FROM 'CAMS_INITIAL_PRODUCTION_CUTOVER_V1'
 OR current_database()<>'camsrti' OR current_user<>'cams_migrator'
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolbypassrls AND NOT rolsuper)
 THEN RAISE EXCEPTION 'Initial production cutover identity/authorization failed'; END IF;
 -- Lock all expected tables in deterministic order; any competing transaction causes rollback.
 FOR t IN SELECT relname FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' ORDER BY relname LOOP
  EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE NOWAIT',t.relname);
  tables:=tables+1;
 END LOOP;
 IF tables<>75 THEN RAISE EXCEPTION 'Unexpected initial production schema inventory'; END IF;
 FOR t IN SELECT relname FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND relname<>'_rti_schema_migrations' ORDER BY relname LOOP
  EXECUTE format('SELECT count(*) FROM public.%I',t.relname) INTO n;
  IF n<>0 THEN RAISE EXCEPTION 'Nonempty production table: %',t.relname; END IF;
 END LOOP;
 IF (SELECT count(*) FROM public._rti_schema_migrations)<>16 OR EXISTS(
   SELECT 1 FROM (VALUES
      ('0000_initial_enterprise_schema.sql','83e66585c4f7b94d87f3bd90f3435d0d6c17b2beb9856511c835c676b1d684e7'),
      ('0001_learning_progress_scope.sql','a641e788b605e026542ec158664d9250311e11241ff0df4c53df5cbc72b710e1'),
      ('0001_persisted_maker_checker.sql','8e0dbd82abb38c4558196b7d3535abc656f419554412fac01795a13118648f2e'),
      ('0002_learning_content_drafts.sql','613ddefe13a50e23ceeb5e77cdea537149fba014df33e8548ac23f197e0d7a53'),
      ('0002_lms_publication_assessment.sql','88ddd71099a3720c51d5cfa748cede725b217a94e66f9222f4125e4b234d8c22'),
      ('0003_learning_releases.sql','1c59633d63a029a5ae80f9ab6c1d0b9d6800e3677304bdda27b23a848dfe4be5'),
      ('0003_rticore_outbox_dispatch.sql','c42c347254fd69e114f1d8619649d0f3336b62edab6bc82ac44476d163108a13'),
      ('0004_lms_activities.sql','34446887a0b893b970a866043abe83a7910b5b45b5bfed63432b4a2461e709e7'),
      ('0005_lms_resources.sql','c9dfa1d5e4e3f2925e233f4277d2e340a3e84627ca84f22d9986f4b3e37a60fa'),
      ('0006_lms_transcripts.sql','cfe47ec45db2fc8076e9a948019fc46445554582b66ebd4a9fdcf106287af8cc'),
      ('0007_lms_media.sql','db9c005c689f878f68bed3d5aa16a585451d4a2766b5178e9e2d5444ecea4778'),
      ('0008_lms_final_controls.sql','601d7319ed2db0d0514968ac7b26a28ad036d81d672dedcd3908eb6bc3e0c409'),
      ('0009_api_rate_limit.sql','a6a892dc97461c0d865d270b96eee737356a7d412232826d5b6e189100a570d8'),
      ('0010_timesheet_maker.sql','d5684e63d7f4ef2a198158bb9c2f6ef593df6ffc574cc4767f99358bd030e8cf'),
      ('0011_ai_advisory_permission.sql','8ae4218bd58231fbfdf2f98b3bd8e9d311fc4eb7db6ba2cdac3ceaaddd33feee'),
      ('0012_tenant_student_composite_fk.sql','06ecf20865337ea716924ee4261d3f98adfc1abdf440d73d6be8a39250e0b61f')
   ) expected(filename,checksum)
   LEFT JOIN public._rti_schema_migrations actual USING(filename)
   WHERE actual.checksum IS DISTINCT FROM expected.checksum
 ) THEN RAISE EXCEPTION 'Historical migration mismatch'; END IF;
 IF (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND relrowsecurity AND relforcerowsecurity)<>11
 OR EXISTS(SELECT 1 FROM pg_constraint WHERE conname IN ('cams_partners_tenant_id_unique','cams_regional_offices_tenant_id_unique','cams_office_partner_tenant_fk','cams_cost_center_office_tenant_fk','cams_campaigns_tenant_id_unique','cams_leads_tenant_id_unique','cams_lead_campaign_tenant_fk','cams_lead_partner_tenant_fk','cams_admission_lead_tenant_fk','cams_cohorts_tenant_id_unique','cams_admissions_tenant_id_unique','cams_enrollments_tenant_id_unique','cams_invoices_tenant_id_unique','cams_cohort_office_tenant_fk','cams_enrollment_cohort_tenant_fk','cams_enrollment_admission_tenant_fk','cams_invoice_enrollment_tenant_fk','cams_invoice_student_tenant_fk','cams_invoice_cohort_tenant_fk','cams_payment_invoice_tenant_fk','cams_trainers_tenant_uq','cams_trainer_rate_cards_tenant_uq','cams_trainer_assignments_tenant_uq','cams_trainer_timesheets_tenant_uq','cams_trainer_fee_calculations_tenant_uq','cams_trainer_assignments_cohort_tenant_fk','cams_trainer_assignments_trainer_tenant_fk','cams_trainer_assignments_rate_card_tenant_fk','cams_trainer_certifications_trainer_tenant_fk','cams_trainer_credit_ledger_trainer_tenant_fk','cams_trainer_credit_ledger_assignment_tenant_fk','cams_trainer_credit_ledger_timesheet_tenant_fk','cams_trainer_evaluations_trainer_tenant_fk','cams_trainer_evaluations_cohort_tenant_fk','cams_trainer_fee_calculations_assignment_tenant_fk','cams_trainer_fee_calculations_trainer_tenant_fk','cams_trainer_fee_calculations_cohort_tenant_fk','cams_trainer_payments_fee_calculation_tenant_fk','cams_trainer_payments_trainer_tenant_fk','cams_trainer_timesheets_assignment_tenant_fk','cams_trainer_timesheets_trainer_tenant_fk','cams_assessments_tenant_uq','cams_graduation_records_tenant_uq','cams_class_sessions_tenant_uq','cams_cost_centers_tenant_uq','cams_lms_discussion_tenant_uq','cams_lms_media_tenant_uq','cams_lms_question_bank_tenant_uq','cams_lms_activities_tenant_uq','cams_assessment_results_assessment_tenant_fk','cams_assessment_results_student_tenant_fk','cams_assessment_submissions_assessment_tenant_fk','cams_assessment_submissions_student_tenant_fk','cams_assessments_cohort_tenant_fk','cams_certificates_graduation_record_tenant_fk','cams_class_attendance_session_tenant_fk','cams_class_attendance_student_tenant_fk','cams_class_costs_cohort_tenant_fk','cams_class_costs_cost_center_tenant_fk','cams_class_sessions_cohort_tenant_fk','cams_competency_passports_student_tenant_fk','cams_competency_passports_verified_by_assessment_tenant_fk','cams_graduation_records_cohort_tenant_fk','cams_graduation_records_enrollment_tenant_fk','cams_lab_sessions_cohort_tenant_fk','cams_lab_sessions_student_tenant_fk','cams_learning_progress_student_tenant_fk','cams_lms_activities_cohort_tenant_fk','cams_lms_discussion_cohort_tenant_fk','cams_lms_discussion_parent_tenant_fk','cams_lms_documents_cohort_tenant_fk','cams_lms_media_cohort_tenant_fk','cams_lms_media_previous_tenant_fk','cams_lms_question_bank_previous_tenant_fk','cams_lms_submissions_activity_tenant_fk','cams_lms_submissions_student_tenant_fk','cams_lms_transcripts_cohort_tenant_fk','cams_lms_transcripts_enrollment_tenant_fk','cams_lms_transcripts_student_tenant_fk','cams_partner_contracts_partner_tenant_fk','cams_partner_settlements_cohort_tenant_fk','cams_partner_settlements_partner_tenant_fk','cams_refunds_enrollment_tenant_fk','cams_refunds_invoice_tenant_fk'))
 THEN RAISE EXCEPTION 'Unexpected initial RLS/FK baseline'; END IF;
END $preflight$;
-- Exact reviewed migration 0013, Git blob e550498c8cd2f58c561599ce5086d65790c1fd0e.
-- PC-03: native tenant reference integrity. Existing original foreign keys retained.
-- Executed atomically by the native SQL runner; validates existing rows, no destructive data repair.
-- Separate governed RLS/privilege activation is required; do not confuse with release approval.
-- Source candidate PR #15 at 921ee3319e0099a6d558527ea5da8fe77576ed4f
ALTER TABLE public.partners ADD CONSTRAINT cams_partners_tenant_id_unique UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.regional_offices ADD CONSTRAINT cams_regional_offices_tenant_id_unique UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.regional_offices ADD CONSTRAINT cams_office_partner_tenant_fk
 FOREIGN KEY (tenant_id,partner_id) REFERENCES public.partners(tenant_id,id) ON DELETE SET NULL (partner_id);
--> statement-breakpoint
ALTER TABLE public.cost_centers ADD CONSTRAINT cams_cost_center_office_tenant_fk
 FOREIGN KEY (tenant_id,regional_office_id) REFERENCES public.regional_offices(tenant_id,id);
--> statement-breakpoint
-- Source candidate PR #17 at ddaa040cde87523ab3c344dd3e8403efe00ef4ce
ALTER TABLE public.campaigns ADD CONSTRAINT cams_campaigns_tenant_id_unique UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.leads ADD CONSTRAINT cams_leads_tenant_id_unique UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.leads ADD CONSTRAINT cams_lead_campaign_tenant_fk
 FOREIGN KEY (tenant_id,campaign_id) REFERENCES public.campaigns(tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.leads ADD CONSTRAINT cams_lead_partner_tenant_fk
 FOREIGN KEY (tenant_id,referral_partner_id) REFERENCES public.partners(tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.admission_applications ADD CONSTRAINT cams_admission_lead_tenant_fk
 FOREIGN KEY (tenant_id,lead_id) REFERENCES public.leads(tenant_id,id);
--> statement-breakpoint
-- Source candidate PR #19 at e616bea120f9f6c67928035073474e32fa0ee6c0
ALTER TABLE public.cohorts ADD CONSTRAINT cams_cohorts_tenant_id_unique UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.admission_applications ADD CONSTRAINT cams_admissions_tenant_id_unique UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.enrollments ADD CONSTRAINT cams_enrollments_tenant_id_unique UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.invoices ADD CONSTRAINT cams_invoices_tenant_id_unique UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.cohorts ADD CONSTRAINT cams_cohort_office_tenant_fk FOREIGN KEY (tenant_id,regional_office_id) REFERENCES public.regional_offices(tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.enrollments ADD CONSTRAINT cams_enrollment_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.enrollments ADD CONSTRAINT cams_enrollment_admission_tenant_fk FOREIGN KEY (tenant_id,admission_application_id) REFERENCES public.admission_applications(tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.invoices ADD CONSTRAINT cams_invoice_enrollment_tenant_fk FOREIGN KEY (tenant_id,enrollment_id) REFERENCES public.enrollments(tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.invoices ADD CONSTRAINT cams_invoice_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.invoices ADD CONSTRAINT cams_invoice_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.payments ADD CONSTRAINT cams_payment_invoice_tenant_fk FOREIGN KEY (tenant_id,invoice_id) REFERENCES public.invoices(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
-- Source candidate PR #21 at 8e5ed2c35947e389e7ea75c147b5bfe666fa8843
ALTER TABLE public.trainers ADD CONSTRAINT cams_trainers_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.trainer_rate_cards ADD CONSTRAINT cams_trainer_rate_cards_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.trainer_assignments ADD CONSTRAINT cams_trainer_assignments_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.trainer_timesheets ADD CONSTRAINT cams_trainer_timesheets_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.trainer_fee_calculations ADD CONSTRAINT cams_trainer_fee_calculations_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.trainer_assignments ADD CONSTRAINT cams_trainer_assignments_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.trainer_assignments ADD CONSTRAINT cams_trainer_assignments_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.trainer_assignments ADD CONSTRAINT cams_trainer_assignments_rate_card_tenant_fk FOREIGN KEY (tenant_id,rate_card_id) REFERENCES public.trainer_rate_cards(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.trainer_certifications ADD CONSTRAINT cams_trainer_certifications_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.trainer_credit_ledger ADD CONSTRAINT cams_trainer_credit_ledger_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.trainer_credit_ledger ADD CONSTRAINT cams_trainer_credit_ledger_assignment_tenant_fk FOREIGN KEY (tenant_id,assignment_id) REFERENCES public.trainer_assignments(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.trainer_credit_ledger ADD CONSTRAINT cams_trainer_credit_ledger_timesheet_tenant_fk FOREIGN KEY (tenant_id,timesheet_id) REFERENCES public.trainer_timesheets(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.trainer_evaluations ADD CONSTRAINT cams_trainer_evaluations_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.trainer_evaluations ADD CONSTRAINT cams_trainer_evaluations_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.trainer_fee_calculations ADD CONSTRAINT cams_trainer_fee_calculations_assignment_tenant_fk FOREIGN KEY (tenant_id,assignment_id) REFERENCES public.trainer_assignments(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.trainer_fee_calculations ADD CONSTRAINT cams_trainer_fee_calculations_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.trainer_fee_calculations ADD CONSTRAINT cams_trainer_fee_calculations_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.trainer_payments ADD CONSTRAINT cams_trainer_payments_fee_calculation_tenant_fk FOREIGN KEY (tenant_id,fee_calculation_id) REFERENCES public.trainer_fee_calculations(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.trainer_payments ADD CONSTRAINT cams_trainer_payments_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.trainer_timesheets ADD CONSTRAINT cams_trainer_timesheets_assignment_tenant_fk FOREIGN KEY (tenant_id,assignment_id) REFERENCES public.trainer_assignments(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.trainer_timesheets ADD CONSTRAINT cams_trainer_timesheets_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
-- Source candidate PR #23 at 2d23f22d1610890960af6cad0f6604ac15432b59
ALTER TABLE public.assessments ADD CONSTRAINT cams_assessments_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.graduation_records ADD CONSTRAINT cams_graduation_records_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.class_sessions ADD CONSTRAINT cams_class_sessions_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.cost_centers ADD CONSTRAINT cams_cost_centers_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.lms_discussion ADD CONSTRAINT cams_lms_discussion_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.lms_media ADD CONSTRAINT cams_lms_media_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.lms_question_bank ADD CONSTRAINT cams_lms_question_bank_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.lms_activities ADD CONSTRAINT cams_lms_activities_tenant_uq UNIQUE (tenant_id,id);
--> statement-breakpoint
ALTER TABLE public.assessment_results ADD CONSTRAINT cams_assessment_results_assessment_tenant_fk FOREIGN KEY (tenant_id,assessment_id) REFERENCES public.assessments(tenant_id,id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.assessment_results ADD CONSTRAINT cams_assessment_results_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.assessment_submissions ADD CONSTRAINT cams_assessment_submissions_assessment_tenant_fk FOREIGN KEY (tenant_id,assessment_id) REFERENCES public.assessments(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.assessment_submissions ADD CONSTRAINT cams_assessment_submissions_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.assessments ADD CONSTRAINT cams_assessments_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.certificates ADD CONSTRAINT cams_certificates_graduation_record_tenant_fk FOREIGN KEY (tenant_id,graduation_record_id) REFERENCES public.graduation_records(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.class_attendance ADD CONSTRAINT cams_class_attendance_session_tenant_fk FOREIGN KEY (tenant_id,session_id) REFERENCES public.class_sessions(tenant_id,id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.class_attendance ADD CONSTRAINT cams_class_attendance_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.class_costs ADD CONSTRAINT cams_class_costs_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.class_costs ADD CONSTRAINT cams_class_costs_cost_center_tenant_fk FOREIGN KEY (tenant_id,cost_center_id) REFERENCES public.cost_centers(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.class_sessions ADD CONSTRAINT cams_class_sessions_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.competency_passports ADD CONSTRAINT cams_competency_passports_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.competency_passports ADD CONSTRAINT cams_competency_passports_verified_by_assessment_tenant_fk FOREIGN KEY (tenant_id,verified_by_assessment_id) REFERENCES public.assessments(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.graduation_records ADD CONSTRAINT cams_graduation_records_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.graduation_records ADD CONSTRAINT cams_graduation_records_enrollment_tenant_fk FOREIGN KEY (tenant_id,enrollment_id) REFERENCES public.enrollments(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.lab_sessions ADD CONSTRAINT cams_lab_sessions_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lab_sessions ADD CONSTRAINT cams_lab_sessions_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.learning_progress ADD CONSTRAINT cams_learning_progress_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE public.lms_activities ADD CONSTRAINT cams_lms_activities_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_discussion ADD CONSTRAINT cams_lms_discussion_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_discussion ADD CONSTRAINT cams_lms_discussion_parent_tenant_fk FOREIGN KEY (tenant_id,parent_id) REFERENCES public.lms_discussion(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_documents ADD CONSTRAINT cams_lms_documents_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_media ADD CONSTRAINT cams_lms_media_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_media ADD CONSTRAINT cams_lms_media_previous_tenant_fk FOREIGN KEY (tenant_id,previous_id) REFERENCES public.lms_media(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_question_bank ADD CONSTRAINT cams_lms_question_bank_previous_tenant_fk FOREIGN KEY (tenant_id,previous_id) REFERENCES public.lms_question_bank(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_submissions ADD CONSTRAINT cams_lms_submissions_activity_tenant_fk FOREIGN KEY (tenant_id,activity_id) REFERENCES public.lms_activities(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_submissions ADD CONSTRAINT cams_lms_submissions_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_transcripts ADD CONSTRAINT cams_lms_transcripts_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_transcripts ADD CONSTRAINT cams_lms_transcripts_enrollment_tenant_fk FOREIGN KEY (tenant_id,enrollment_id) REFERENCES public.enrollments(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.lms_transcripts ADD CONSTRAINT cams_lms_transcripts_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.partner_contracts ADD CONSTRAINT cams_partner_contracts_partner_tenant_fk FOREIGN KEY (tenant_id,partner_id) REFERENCES public.partners(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.partner_settlements ADD CONSTRAINT cams_partner_settlements_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.partner_settlements ADD CONSTRAINT cams_partner_settlements_partner_tenant_fk FOREIGN KEY (tenant_id,partner_id) REFERENCES public.partners(tenant_id,id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE public.refunds ADD CONSTRAINT cams_refunds_enrollment_tenant_fk FOREIGN KEY (tenant_id,enrollment_id) REFERENCES public.enrollments(tenant_id,id) ON DELETE NO ACTION;
--> statement-breakpoint
ALTER TABLE public.refunds ADD CONSTRAINT cams_refunds_invoice_tenant_fk FOREIGN KEY (tenant_id,invoice_id) REFERENCES public.invoices(tenant_id,id) ON DELETE RESTRICT;

INSERT INTO public._rti_schema_migrations(filename,checksum)
VALUES('0013_tenant_reference_integrity.sql','390b778514c2d606796e263d699cb582c2ce5068e27412fa242de9fbeb1cb06e');
-- Production-specific activation gate; RLS DDL identical to rehearsal source df4a844dbd3c085913449535ae20ece5e4416590.
DO $guard$
BEGIN
 IF current_setting('cams.production_cutover',true) IS DISTINCT FROM 'CAMS_INITIAL_PRODUCTION_CUTOVER_V1' OR current_database()<>'camsrti' OR current_user<>'cams_migrator' THEN RAISE EXCEPTION 'Explicit initial production cutover only'; END IF;
 IF (SELECT count(*) FROM public.users)<>0 OR (SELECT count(*) FROM public.tenants)<>0 OR (SELECT count(*) FROM public._rti_schema_migrations)<>17 OR NOT EXISTS(SELECT 1 FROM public._rti_schema_migrations WHERE filename='0013_tenant_reference_integrity.sql' AND checksum='390b778514c2d606796e263d699cb582c2ce5068e27412fa242de9fbeb1cb06e') THEN RAISE EXCEPTION 'Expected empty 17-migration production database'; END IF;
 IF (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p') AND relrowsecurity AND relforcerowsecurity)<>11 OR (SELECT count(*) FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relname IN ('accounting_periods','admission_applications','approval_workflows','assessment_results','assessment_submissions','assessments','campaigns','class_attendance','class_costs','class_sessions','cohorts','commission_rules','cost_centers','integration_outbox','invoices','lab_sessions','leads','learning_progress','lms_activities','lms_discussion','lms_documents','lms_media','lms_media_quota','lms_question_bank','lms_security_events','lms_submissions','lms_transcripts','notifications','partner_contracts','partner_settlements','partners','payments','quality_findings','refunds','regional_offices','trainer_assignments','trainer_certifications','trainer_credit_ledger','trainer_evaluations','trainer_fee_calculations','trainer_payments','trainer_rate_cards','trainer_timesheets','trainers','learning_releases') AND NOT c.relrowsecurity AND NOT c.relforcerowsecurity AND NOT EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid))<>45 THEN RAISE EXCEPTION 'Expected 11-table core RLS baseline'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='journal_lines' AND policyname='cams_journal_line_scope') OR NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='tenant_memberships' AND policyname='cams_verified_membership_discovery') OR NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='certificates' AND policyname='cams_public_certificate_lookup') OR to_regprocedure('cams_audit_private.append_event(jsonb)') IS NULL THEN RAISE EXCEPTION 'Core policy/gateway prerequisite missing'; END IF;
END $guard$;
ALTER TABLE public.accounting_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_periods FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.accounting_periods USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.admission_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admission_applications FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.admission_applications USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.approval_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_workflows FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.approval_workflows USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.assessment_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_results FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.assessment_results USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.assessment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_submissions FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.assessment_submissions USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.assessments USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.campaigns USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.class_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_attendance FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.class_attendance USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.class_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_costs FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.class_costs USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.class_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.class_sessions USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohorts FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.cohorts USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_rules FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.commission_rules USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.cost_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_centers FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.cost_centers USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.integration_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.integration_outbox USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.invoices USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.lab_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.lab_sessions USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.leads USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.learning_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_progress FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.learning_progress USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.lms_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_activities FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.lms_activities USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.lms_discussion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_discussion FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.lms_discussion USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.lms_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.lms_documents USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.lms_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_media FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.lms_media USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.lms_media_quota ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_media_quota FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.lms_media_quota USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.lms_question_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_question_bank FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.lms_question_bank USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.lms_security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_security_events FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.lms_security_events USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.lms_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_submissions FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.lms_submissions USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.lms_transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_transcripts FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.lms_transcripts USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.notifications USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.partner_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_contracts FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.partner_contracts USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.partner_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_settlements FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.partner_settlements USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partners FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.partners USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.payments USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.quality_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quality_findings FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.quality_findings USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.refunds USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.regional_offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regional_offices FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.regional_offices USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.trainer_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_assignments FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.trainer_assignments USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.trainer_certifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_certifications FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.trainer_certifications USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.trainer_credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_credit_ledger FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.trainer_credit_ledger USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.trainer_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_evaluations FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.trainer_evaluations USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.trainer_fee_calculations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_fee_calculations FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.trainer_fee_calculations USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.trainer_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_payments FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.trainer_payments USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.trainer_rate_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_rate_cards FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.trainer_rate_cards USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.trainer_timesheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_timesheets FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.trainer_timesheets USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.trainers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainers FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_pc03_tenant_scope ON public.trainers USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.learning_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_releases FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_release_cohort_scope ON public.learning_releases USING (EXISTS (SELECT 1 FROM public.cohorts c WHERE c.id=learning_releases.cohort_id AND c.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)) WITH CHECK (EXISTS (SELECT 1 FROM public.cohorts c WHERE c.id=learning_releases.cohort_id AND c.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid));
CREATE POLICY cams_release_program_scope ON public.learning_releases AS RESTRICTIVE FOR ALL TO PUBLIC USING (EXISTS (SELECT 1 FROM public.cohorts c JOIN public.learning_content_drafts d ON d.program_id=c.program_id JOIN public.learning_modules m ON m.program_id=c.program_id WHERE c.id=learning_releases.cohort_id AND d.id=learning_releases.draft_id AND m.id=learning_releases.module_id AND c.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)) WITH CHECK (EXISTS (SELECT 1 FROM public.cohorts c JOIN public.learning_content_drafts d ON d.program_id=c.program_id JOIN public.learning_modules m ON m.program_id=c.program_id WHERE c.id=learning_releases.cohort_id AND d.id=learning_releases.draft_id AND m.id=learning_releases.module_id AND c.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid));
CREATE POLICY cams_journal_line_cost_center_scope ON public.journal_lines AS RESTRICTIVE FOR ALL TO PUBLIC USING (cost_center_id IS NULL OR EXISTS (SELECT 1 FROM public.cost_centers cc WHERE cc.id=journal_lines.cost_center_id AND cc.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)) WITH CHECK (cost_center_id IS NULL OR EXISTS (SELECT 1 FROM public.cost_centers cc WHERE cc.id=journal_lines.cost_center_id AND cc.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid));
DO $post$
BEGIN
 IF (SELECT count(*) FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p') AND c.relrowsecurity AND c.relforcerowsecurity AND EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid))<>56 THEN RAISE EXCEPTION 'RLS coverage mismatch'; END IF;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND (tablename,policyname,permissive) IN (('journal_lines','cams_journal_line_cost_center_scope','RESTRICTIVE'),('learning_releases','cams_release_program_scope','RESTRICTIVE')))<>2 THEN RAISE EXCEPTION 'Child restriction missing'; END IF;
 IF has_table_privilege('cams_staging_app','public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') OR has_table_privilege('cams_audit_reader','public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') OR NOT has_function_privilege('cams_staging_app','cams_audit_private.append_event(jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Audit privilege regression'; END IF;
END $post$;
DO $final$
BEGIN
 IF (SELECT count(*) FROM pg_constraint WHERE convalidated AND conname IN ('cams_partners_tenant_id_unique','cams_regional_offices_tenant_id_unique','cams_office_partner_tenant_fk','cams_cost_center_office_tenant_fk','cams_campaigns_tenant_id_unique','cams_leads_tenant_id_unique','cams_lead_campaign_tenant_fk','cams_lead_partner_tenant_fk','cams_admission_lead_tenant_fk','cams_cohorts_tenant_id_unique','cams_admissions_tenant_id_unique','cams_enrollments_tenant_id_unique','cams_invoices_tenant_id_unique','cams_cohort_office_tenant_fk','cams_enrollment_cohort_tenant_fk','cams_enrollment_admission_tenant_fk','cams_invoice_enrollment_tenant_fk','cams_invoice_student_tenant_fk','cams_invoice_cohort_tenant_fk','cams_payment_invoice_tenant_fk','cams_trainers_tenant_uq','cams_trainer_rate_cards_tenant_uq','cams_trainer_assignments_tenant_uq','cams_trainer_timesheets_tenant_uq','cams_trainer_fee_calculations_tenant_uq','cams_trainer_assignments_cohort_tenant_fk','cams_trainer_assignments_trainer_tenant_fk','cams_trainer_assignments_rate_card_tenant_fk','cams_trainer_certifications_trainer_tenant_fk','cams_trainer_credit_ledger_trainer_tenant_fk','cams_trainer_credit_ledger_assignment_tenant_fk','cams_trainer_credit_ledger_timesheet_tenant_fk','cams_trainer_evaluations_trainer_tenant_fk','cams_trainer_evaluations_cohort_tenant_fk','cams_trainer_fee_calculations_assignment_tenant_fk','cams_trainer_fee_calculations_trainer_tenant_fk','cams_trainer_fee_calculations_cohort_tenant_fk','cams_trainer_payments_fee_calculation_tenant_fk','cams_trainer_payments_trainer_tenant_fk','cams_trainer_timesheets_assignment_tenant_fk','cams_trainer_timesheets_trainer_tenant_fk','cams_assessments_tenant_uq','cams_graduation_records_tenant_uq','cams_class_sessions_tenant_uq','cams_cost_centers_tenant_uq','cams_lms_discussion_tenant_uq','cams_lms_media_tenant_uq','cams_lms_question_bank_tenant_uq','cams_lms_activities_tenant_uq','cams_assessment_results_assessment_tenant_fk','cams_assessment_results_student_tenant_fk','cams_assessment_submissions_assessment_tenant_fk','cams_assessment_submissions_student_tenant_fk','cams_assessments_cohort_tenant_fk','cams_certificates_graduation_record_tenant_fk','cams_class_attendance_session_tenant_fk','cams_class_attendance_student_tenant_fk','cams_class_costs_cohort_tenant_fk','cams_class_costs_cost_center_tenant_fk','cams_class_sessions_cohort_tenant_fk','cams_competency_passports_student_tenant_fk','cams_competency_passports_verified_by_assessment_tenant_fk','cams_graduation_records_cohort_tenant_fk','cams_graduation_records_enrollment_tenant_fk','cams_lab_sessions_cohort_tenant_fk','cams_lab_sessions_student_tenant_fk','cams_learning_progress_student_tenant_fk','cams_lms_activities_cohort_tenant_fk','cams_lms_discussion_cohort_tenant_fk','cams_lms_discussion_parent_tenant_fk','cams_lms_documents_cohort_tenant_fk','cams_lms_media_cohort_tenant_fk','cams_lms_media_previous_tenant_fk','cams_lms_question_bank_previous_tenant_fk','cams_lms_submissions_activity_tenant_fk','cams_lms_submissions_student_tenant_fk','cams_lms_transcripts_cohort_tenant_fk','cams_lms_transcripts_enrollment_tenant_fk','cams_lms_transcripts_student_tenant_fk','cams_partner_contracts_partner_tenant_fk','cams_partner_settlements_cohort_tenant_fk','cams_partner_settlements_partner_tenant_fk','cams_refunds_enrollment_tenant_fk','cams_refunds_invoice_tenant_fk'))<>84
 OR (SELECT count(*) FROM public._rti_schema_migrations)<>17
 THEN RAISE EXCEPTION 'Production cutover postcondition failed'; END IF;
END $final$;
