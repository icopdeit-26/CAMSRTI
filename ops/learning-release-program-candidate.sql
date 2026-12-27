-- PC-02 isolated acceptance candidate; not a production migration.
-- Verify isolated branch identity independently.
BEGIN;
SELECT set_config('cams.reference_activation', :'activation', true);
DO $guard$
BEGIN
 IF current_setting('cams.reference_activation',true) IS DISTINCT FROM 'ISOLATED_ACCEPTANCE_PC02'
 OR current_user <> 'cams_migrator' OR current_database() <> 'camsrti' THEN
  RAISE EXCEPTION 'Explicit isolated acceptance authorization required';
 END IF;
 PERFORM set_config('row_security','off',true);
 IF (SELECT count(*) FROM public.users)<>0 OR (SELECT count(*) FROM public.tenants)<>2
 OR EXISTS(SELECT 1 FROM public.learning_releases) OR EXISTS(SELECT 1 FROM public.programs)
 OR (SELECT count(*) FROM public._rti_schema_migrations)<>16 THEN
  RAISE EXCEPTION 'Unexpected isolated fixture baseline';
 END IF;
 IF (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN ('learning_releases','cohorts') AND relrowsecurity AND relforcerowsecurity)<>2
 OR NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='learning_releases' AND policyname='cams_release_cohort_scope' AND permissive='PERMISSIVE') THEN
  RAISE EXCEPTION 'Existing cohort RLS required';
 END IF;
 PERFORM set_config('row_security','on',true);
END $guard$;
CREATE POLICY cams_release_program_scope ON public.learning_releases AS RESTRICTIVE FOR ALL TO PUBLIC
 USING (EXISTS (SELECT 1 FROM public.cohorts c JOIN public.learning_content_drafts d ON d.program_id=c.program_id JOIN public.learning_modules m ON m.program_id=c.program_id WHERE c.id=learning_releases.cohort_id AND d.id=learning_releases.draft_id AND m.id=learning_releases.module_id AND c.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid))
 WITH CHECK (EXISTS (SELECT 1 FROM public.cohorts c JOIN public.learning_content_drafts d ON d.program_id=c.program_id JOIN public.learning_modules m ON m.program_id=c.program_id WHERE c.id=learning_releases.cohort_id AND d.id=learning_releases.draft_id AND m.id=learning_releases.module_id AND c.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid));
COMMIT;
