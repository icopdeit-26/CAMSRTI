-- REF-05 / REF-06: isolated acceptance candidate, not production migration.
-- Depends on batch 01 and batch 02; independently verify branch identity.
-- psql -X -v ON_ERROR_STOP=1 -v activation=ISOLATED_ACCEPTANCE_REF_BATCH_03 -f ops/tenant-reference-integrity-batch-03.sql
BEGIN;
SELECT set_config('cams.reference_activation', :'activation', true);
DO $guard$
BEGIN
 IF current_setting('cams.reference_activation',true) IS DISTINCT FROM 'ISOLATED_ACCEPTANCE_REF_BATCH_03'
 OR current_database() <> 'camsrti' OR current_user <> 'cams_migrator'
 OR current_setting('server_version_num')::int < 160000 THEN
  RAISE EXCEPTION 'Explicit isolated acceptance authorization required';
 END IF;
 PERFORM set_config('row_security','off',true);
 IF (SELECT count(*) FROM public.users) <> 0
 OR (SELECT count(*) FROM public.tenants) <> 2
 OR (SELECT count(*) FROM public._rti_schema_migrations) <> 16
 OR EXISTS(SELECT 1 FROM public.cohorts)
 OR EXISTS(SELECT 1 FROM public.enrollments)
 OR EXISTS(SELECT 1 FROM public.admission_applications)
 OR EXISTS(SELECT 1 FROM public.invoices)
 OR EXISTS(SELECT 1 FROM public.payments) THEN
  RAISE EXCEPTION 'Unexpected isolated fixture baseline';
 END IF;
 IF (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace
 AND relname IN ('cohorts','enrollments','admission_applications','invoices','payments','students','regional_offices')
 AND relrowsecurity AND relforcerowsecurity) <> 7 THEN
  RAISE EXCEPTION 'Required FORCE RLS missing';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.regional_offices'::regclass AND conname='cams_regional_offices_tenant_id_unique' AND contype='u' AND convalidated AND pg_get_constraintdef(oid)='UNIQUE (tenant_id, id)')
 OR NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.admission_applications'::regclass AND conname='cams_admission_lead_tenant_fk' AND contype='f' AND convalidated)
 OR NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.students'::regclass AND conname='cams_students_tenant_id_uq' AND contype='u' AND convalidated AND pg_get_constraintdef(oid)='UNIQUE (tenant_id, id)') THEN
  RAISE EXCEPTION 'Required validated prerequisite constraints missing';
 END IF;
 PERFORM set_config('row_security','on',true);
END $guard$;
ALTER TABLE public.cohorts ADD CONSTRAINT cams_cohorts_tenant_id_unique UNIQUE (tenant_id,id);
ALTER TABLE public.admission_applications ADD CONSTRAINT cams_admissions_tenant_id_unique UNIQUE (tenant_id,id);
ALTER TABLE public.enrollments ADD CONSTRAINT cams_enrollments_tenant_id_unique UNIQUE (tenant_id,id);
ALTER TABLE public.invoices ADD CONSTRAINT cams_invoices_tenant_id_unique UNIQUE (tenant_id,id);
ALTER TABLE public.cohorts ADD CONSTRAINT cams_cohort_office_tenant_fk FOREIGN KEY (tenant_id,regional_office_id) REFERENCES public.regional_offices(tenant_id,id);
ALTER TABLE public.enrollments ADD CONSTRAINT cams_enrollment_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.enrollments ADD CONSTRAINT cams_enrollment_admission_tenant_fk FOREIGN KEY (tenant_id,admission_application_id) REFERENCES public.admission_applications(tenant_id,id);
ALTER TABLE public.invoices ADD CONSTRAINT cams_invoice_enrollment_tenant_fk FOREIGN KEY (tenant_id,enrollment_id) REFERENCES public.enrollments(tenant_id,id);
ALTER TABLE public.invoices ADD CONSTRAINT cams_invoice_student_tenant_fk FOREIGN KEY (tenant_id,student_id) REFERENCES public.students(tenant_id,id);
ALTER TABLE public.invoices ADD CONSTRAINT cams_invoice_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id);
ALTER TABLE public.payments ADD CONSTRAINT cams_payment_invoice_tenant_fk FOREIGN KEY (tenant_id,invoice_id) REFERENCES public.invoices(tenant_id,id) ON DELETE RESTRICT;
COMMIT;
