-- REF-06E/08/09/10: isolated acceptance candidate only. Not a production migration.
-- Requires prior batches 01–04 and verified isolated branch identity.
-- Run via psql with -X -v ON_ERROR_STOP=1 -v activation=ISOLATED_ACCEPTANCE_REF_BATCH_05.
BEGIN;
SELECT set_config('cams.reference_activation', :'activation', true);
DO $guard$
BEGIN
 IF current_setting('cams.reference_activation',true) IS DISTINCT FROM 'ISOLATED_ACCEPTANCE_REF_BATCH_05'
 OR current_user <> 'cams_migrator' OR current_database() <> 'camsrti'
 OR current_setting('server_version_num')::int < 160000 THEN
  RAISE EXCEPTION 'Explicit isolated acceptance authorization required';
 END IF;
 PERFORM set_config('row_security','off',true);
 IF (SELECT count(*) FROM public.users)<>0 OR (SELECT count(*) FROM public.tenants)<>2
 OR (SELECT count(*) FROM public._rti_schema_migrations)<>16
 OR EXISTS(SELECT 1 FROM public.assessment_results)
 OR EXISTS(SELECT 1 FROM public.assessment_submissions)
 OR EXISTS(SELECT 1 FROM public.assessments)
 OR EXISTS(SELECT 1 FROM public.certificates)
 OR EXISTS(SELECT 1 FROM public.class_attendance)
 OR EXISTS(SELECT 1 FROM public.class_costs)
 OR EXISTS(SELECT 1 FROM public.class_sessions)
 OR EXISTS(SELECT 1 FROM public.competency_passports)
 OR EXISTS(SELECT 1 FROM public.graduation_records)
 OR EXISTS(SELECT 1 FROM public.lab_sessions)
 OR EXISTS(SELECT 1 FROM public.learning_progress)
 OR EXISTS(SELECT 1 FROM public.lms_activities)
 OR EXISTS(SELECT 1 FROM public.lms_discussion)
 OR EXISTS(SELECT 1 FROM public.lms_documents)
 OR EXISTS(SELECT 1 FROM public.lms_media)
 OR EXISTS(SELECT 1 FROM public.lms_question_bank)
 OR EXISTS(SELECT 1 FROM public.lms_submissions)
 OR EXISTS(SELECT 1 FROM public.lms_transcripts)
 OR EXISTS(SELECT 1 FROM public.partner_contracts)
 OR EXISTS(SELECT 1 FROM public.partner_settlements)
 OR EXISTS(SELECT 1 FROM public.refunds) THEN
  RAISE EXCEPTION 'Unexpected isolated fixture baseline';
 END IF;
 IF (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace
 AND relname IN ('assessment_results','assessment_submissions','assessments','certificates','class_attendance','class_costs','class_sessions','competency_passports','graduation_records','lab_sessions','learning_progress','lms_activities','lms_discussion','lms_documents','lms_media','lms_question_bank','lms_submissions','lms_transcripts','partner_contracts','partner_settlements','refunds','students','cohorts','cost_centers','enrollments','partners','invoices')
 AND relrowsecurity AND relforcerowsecurity)<>27 THEN
  RAISE EXCEPTION 'Required FORCE RLS missing';
 END IF;
 PERFORM set_config('row_security','on',true);
END $guard$;
ALTER TABLE public.assessments ADD CONSTRAINT cams_assessments_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.graduation_records ADD CONSTRAINT cams_graduation_records_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.class_sessions ADD CONSTRAINT cams_class_sessions_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.cost_centers ADD CONSTRAINT cams_cost_centers_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.lms_discussion ADD CONSTRAINT cams_lms_discussion_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.lms_media ADD CONSTRAINT cams_lms_media_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.lms_question_bank ADD CONSTRAINT cams_lms_question_bank_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.lms_activities ADD CONSTRAINT cams_lms_activities_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.assessment_results ADD CONSTRAINT cams_assessment_results_assessment_tenant_fk FOREIGN KEY (tenant_id,assessment_id) REFERENCES public.assessments(tenant_id,id) ON DELETE CASCADE;
ALTER TABLE public.assessment_results ADD CONSTRAINT cams_assessment_results_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE CASCADE;
ALTER TABLE public.assessment_submissions ADD CONSTRAINT cams_assessment_submissions_assessment_tenant_fk FOREIGN KEY (tenant_id,assessment_id) REFERENCES public.assessments(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.assessment_submissions ADD CONSTRAINT cams_assessment_submissions_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.assessments ADD CONSTRAINT cams_assessments_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE CASCADE;
ALTER TABLE public.certificates ADD CONSTRAINT cams_certificates_graduation_record_tenant_fk FOREIGN KEY (tenant_id,graduation_record_id) REFERENCES public.graduation_records(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.class_attendance ADD CONSTRAINT cams_class_attendance_session_tenant_fk FOREIGN KEY (tenant_id,session_id) REFERENCES public.class_sessions(tenant_id,id) ON DELETE CASCADE;
ALTER TABLE public.class_attendance ADD CONSTRAINT cams_class_attendance_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE CASCADE;
ALTER TABLE public.class_costs ADD CONSTRAINT cams_class_costs_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.class_costs ADD CONSTRAINT cams_class_costs_cost_center_tenant_fk FOREIGN KEY (tenant_id,cost_center_id) REFERENCES public.cost_centers(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.class_sessions ADD CONSTRAINT cams_class_sessions_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE CASCADE;
ALTER TABLE public.competency_passports ADD CONSTRAINT cams_competency_passports_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE CASCADE;
ALTER TABLE public.competency_passports ADD CONSTRAINT cams_competency_passports_verified_by_assessment_tenant_fk FOREIGN KEY (tenant_id,verified_by_assessment_id) REFERENCES public.assessments(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.graduation_records ADD CONSTRAINT cams_graduation_records_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.graduation_records ADD CONSTRAINT cams_graduation_records_enrollment_tenant_fk FOREIGN KEY (tenant_id,enrollment_id) REFERENCES public.enrollments(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.lab_sessions ADD CONSTRAINT cams_lab_sessions_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lab_sessions ADD CONSTRAINT cams_lab_sessions_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.learning_progress ADD CONSTRAINT cams_learning_progress_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE CASCADE;
ALTER TABLE public.lms_activities ADD CONSTRAINT cams_lms_activities_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_discussion ADD CONSTRAINT cams_lms_discussion_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_discussion ADD CONSTRAINT cams_lms_discussion_parent_tenant_fk FOREIGN KEY (tenant_id,parent_id) REFERENCES public.lms_discussion(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_documents ADD CONSTRAINT cams_lms_documents_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_media ADD CONSTRAINT cams_lms_media_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_media ADD CONSTRAINT cams_lms_media_previous_tenant_fk FOREIGN KEY (tenant_id,previous_id) REFERENCES public.lms_media(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_question_bank ADD CONSTRAINT cams_lms_question_bank_previous_tenant_fk FOREIGN KEY (tenant_id,previous_id) REFERENCES public.lms_question_bank(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_submissions ADD CONSTRAINT cams_lms_submissions_activity_tenant_fk FOREIGN KEY (tenant_id,activity_id) REFERENCES public.lms_activities(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_submissions ADD CONSTRAINT cams_lms_submissions_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_transcripts ADD CONSTRAINT cams_lms_transcripts_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_transcripts ADD CONSTRAINT cams_lms_transcripts_enrollment_tenant_fk FOREIGN KEY (tenant_id,enrollment_id) REFERENCES public.enrollments(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.lms_transcripts ADD CONSTRAINT cams_lms_transcripts_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.partner_contracts ADD CONSTRAINT cams_partner_contracts_partner_tenant_fk FOREIGN KEY (tenant_id,partner_id) REFERENCES public.partners(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.partner_settlements ADD CONSTRAINT cams_partner_settlements_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.partner_settlements ADD CONSTRAINT cams_partner_settlements_partner_tenant_fk FOREIGN KEY (tenant_id,partner_id) REFERENCES public.partners(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.refunds ADD CONSTRAINT cams_refunds_enrollment_tenant_fk FOREIGN KEY (tenant_id,enrollment_id) REFERENCES public.enrollments(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.refunds ADD CONSTRAINT cams_refunds_invoice_tenant_fk FOREIGN KEY (tenant_id,invoice_id) REFERENCES public.invoices(tenant_id,id) ON DELETE RESTRICT;
COMMIT;
