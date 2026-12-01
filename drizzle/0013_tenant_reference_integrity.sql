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
