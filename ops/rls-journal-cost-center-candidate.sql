-- RLS-FIN-01: acceptance-only candidate; not a historical migration.
-- Requires independently reviewed parent-scope policy and complete cost center
-- tenant RLS. Do not run against staging or production without a separate
-- deployment plan, global reference-integrity validation, and approval.
-- Run in an isolated acceptance database via psql:
-- psql -X -v ON_ERROR_STOP=1 -v activation=ISOLATED_ACCEPTANCE_RLS_FIN_01 -f ops/rls-journal-cost-center-candidate.sql
BEGIN;
SELECT set_config('cams.rls_fin_activation', :'activation', true);
DO $guard$
BEGIN
  IF current_setting('cams.rls_fin_activation',true) IS DISTINCT FROM 'ISOLATED_ACCEPTANCE_RLS_FIN_01' THEN
    RAISE EXCEPTION 'Explicit isolated acceptance authorization required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public'
    AND tablename='journal_lines' AND policyname='cams_journal_line_scope'
    AND permissive='PERMISSIVE'
  ) THEN RAISE EXCEPTION 'Parent journal RLS policy required'; END IF;
  IF (SELECT count(*) FROM pg_class c WHERE c.relnamespace='public'::regnamespace
      AND c.relname IN ('journal_entries','journal_lines','cost_centers')
      AND c.relrowsecurity AND c.relforcerowsecurity) <> 3 THEN
    RAISE EXCEPTION 'All three tables require FORCE RLS';
  END IF;
  -- Fail closed on populated candidate databases, including any rows hidden
  -- by RLS: row_security=off raises if a query would be filtered.
  PERFORM set_config('row_security','off',true);
  IF EXISTS (SELECT 1 FROM public.journal_entries) OR EXISTS (SELECT 1 FROM public.journal_lines) THEN
    RAISE EXCEPTION 'Candidate requires empty journal tables; reconcile existing data separately';
  END IF;
  PERFORM set_config('row_security','on',true);
END $guard$;
CREATE POLICY cams_journal_line_cost_center_scope ON public.journal_lines
  AS RESTRICTIVE FOR ALL TO PUBLIC
  USING (
    cost_center_id IS NULL OR EXISTS (
      SELECT 1 FROM public.cost_centers cc
      WHERE cc.id=journal_lines.cost_center_id
        AND cc.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid
    )
  )
  WITH CHECK (
    cost_center_id IS NULL OR EXISTS (
      SELECT 1 FROM public.cost_centers cc
      WHERE cc.id=journal_lines.cost_center_id
        AND cc.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid
    )
  );
COMMIT;
