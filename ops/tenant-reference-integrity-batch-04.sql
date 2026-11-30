-- REF-07: isolated acceptance candidate, not production migration.
-- Depends on batch 03 validated cohort composite key. Independently verify
-- isolated Neon branch identity before running. Never execute on live.
-- psql -X -v ON_ERROR_STOP=1 -v activation=ISOLATED_ACCEPTANCE_REF_BATCH_04 -f ops/tenant-reference-integrity-batch-04.sql
BEGIN;
SELECT set_config('cams.reference_activation', :'activation', true);
DO $guard$
BEGIN
 IF current_setting('cams.reference_activation',true) IS DISTINCT FROM 'ISOLATED_ACCEPTANCE_REF_BATCH_04'
 OR current_database() <> 'camsrti' OR current_user <> 'cams_migrator'
 OR current_setting('server_version_num')::int < 160000 THEN
  RAISE EXCEPTION 'Explicit isolated acceptance authorization required';
 END IF;
 PERFORM set_config('row_security','off',true);
 IF (SELECT count(*) FROM public.users) <> 0
 OR (SELECT count(*) FROM public.tenants) <> 2
 OR (SELECT count(*) FROM public._rti_schema_migrations) <> 16
 OR EXISTS(SELECT 1 FROM public.trainer_assignments)
 OR EXISTS(SELECT 1 FROM public.trainer_certifications)
 OR EXISTS(SELECT 1 FROM public.trainer_credit_ledger)
 OR EXISTS(SELECT 1 FROM public.trainer_evaluations)
 OR EXISTS(SELECT 1 FROM public.trainer_fee_calculations)
 OR EXISTS(SELECT 1 FROM public.trainer_payments)
 OR EXISTS(SELECT 1 FROM public.trainer_timesheets)
 OR EXISTS(SELECT 1 FROM public.trainers)
 OR EXISTS(SELECT 1 FROM public.trainer_rate_cards)
 OR EXISTS(SELECT 1 FROM public.cohorts) THEN
  RAISE EXCEPTION 'Unexpected isolated fixture baseline';
 END IF;
 IF (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace
 AND relname IN ('trainer_assignments','trainer_certifications','trainer_credit_ledger','trainer_evaluations','trainer_fee_calculations','trainer_payments','trainer_timesheets','trainers','trainer_rate_cards','cohorts')
 AND relrowsecurity AND relforcerowsecurity) <> 10 THEN
  RAISE EXCEPTION 'Required FORCE RLS missing';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.cohorts'::regclass
 AND conname='cams_cohorts_tenant_id_unique' AND contype='u' AND convalidated
 AND pg_get_constraintdef(oid)='UNIQUE (tenant_id, id)') THEN
  RAISE EXCEPTION 'Batch 03 cohort prerequisite missing';
 END IF;
 PERFORM set_config('row_security','on',true);
END $guard$;
ALTER TABLE public.trainers ADD CONSTRAINT cams_trainers_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.trainer_rate_cards ADD CONSTRAINT cams_trainer_rate_cards_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.trainer_assignments ADD CONSTRAINT cams_trainer_assignments_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.trainer_timesheets ADD CONSTRAINT cams_trainer_timesheets_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.trainer_fee_calculations ADD CONSTRAINT cams_trainer_fee_calculations_tenant_uq UNIQUE (tenant_id,id);
ALTER TABLE public.trainer_assignments ADD CONSTRAINT cams_trainer_assignments_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.trainer_assignments ADD CONSTRAINT cams_trainer_assignments_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.trainer_assignments ADD CONSTRAINT cams_trainer_assignments_rate_card_tenant_fk FOREIGN KEY (tenant_id,rate_card_id) REFERENCES public.trainer_rate_cards(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.trainer_certifications ADD CONSTRAINT cams_trainer_certifications_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE CASCADE;
ALTER TABLE public.trainer_credit_ledger ADD CONSTRAINT cams_trainer_credit_ledger_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.trainer_credit_ledger ADD CONSTRAINT cams_trainer_credit_ledger_assignment_tenant_fk FOREIGN KEY (tenant_id,assignment_id) REFERENCES public.trainer_assignments(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.trainer_credit_ledger ADD CONSTRAINT cams_trainer_credit_ledger_timesheet_tenant_fk FOREIGN KEY (tenant_id,timesheet_id) REFERENCES public.trainer_timesheets(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.trainer_evaluations ADD CONSTRAINT cams_trainer_evaluations_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE CASCADE;
ALTER TABLE public.trainer_evaluations ADD CONSTRAINT cams_trainer_evaluations_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE NO ACTION;
ALTER TABLE public.trainer_fee_calculations ADD CONSTRAINT cams_trainer_fee_calculations_assignment_tenant_fk FOREIGN KEY (tenant_id,assignment_id) REFERENCES public.trainer_assignments(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.trainer_fee_calculations ADD CONSTRAINT cams_trainer_fee_calculations_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.trainer_fee_calculations ADD CONSTRAINT cams_trainer_fee_calculations_cohort_tenant_fk FOREIGN KEY (tenant_id,cohort_id) REFERENCES public.cohorts(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.trainer_payments ADD CONSTRAINT cams_trainer_payments_fee_calculation_tenant_fk FOREIGN KEY (tenant_id,fee_calculation_id) REFERENCES public.trainer_fee_calculations(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.trainer_payments ADD CONSTRAINT cams_trainer_payments_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.trainer_timesheets ADD CONSTRAINT cams_trainer_timesheets_assignment_tenant_fk FOREIGN KEY (tenant_id,assignment_id) REFERENCES public.trainer_assignments(tenant_id,id) ON DELETE RESTRICT;
ALTER TABLE public.trainer_timesheets ADD CONSTRAINT cams_trainer_timesheets_trainer_tenant_fk FOREIGN KEY (tenant_id,trainer_id) REFERENCES public.trainers(tenant_id,id) ON DELETE RESTRICT;
COMMIT;
