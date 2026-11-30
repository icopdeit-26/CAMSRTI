-- CR-05 / RLS-REF-02 and RLS-REF-03: isolated acceptance candidate only.
-- Existing foreign keys retained; do not execute on staging/production.
-- A separate migration, data reconciliation and release approval are required.
-- psql -X -v ON_ERROR_STOP=1 -v activation=ISOLATED_ACCEPTANCE_REF_BATCH_01 -f ops/tenant-reference-integrity-batch-01.sql
BEGIN;
SELECT set_config('cams.reference_activation', :'activation', true);
DO $guard$
BEGIN
 IF current_setting('cams.reference_activation',true) IS DISTINCT FROM 'ISOLATED_ACCEPTANCE_REF_BATCH_01'
 OR current_database() <> 'camsrti' OR current_user <> 'cams_migrator'
 OR current_setting('server_version_num')::int < 160000 THEN
  RAISE EXCEPTION 'Isolated acceptance authorization and PostgreSQL 16 required';
 END IF;
 PERFORM set_config('row_security','off',true);
 IF (SELECT count(*) FROM public.users) <> 0
 OR (SELECT count(*) FROM public.tenants) <> 2
 OR (SELECT count(*) FROM public._rti_schema_migrations) <> 16
 OR (SELECT count(*) FROM public.cost_centers) <> 2
 OR (SELECT count(*) FROM public.regional_offices) <> 2
 OR (SELECT count(*) FROM public.partners) <> 2 THEN
  RAISE EXCEPTION 'Unexpected isolated fixture baseline';
 END IF;
 IF (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace
 AND relname IN ('cost_centers','regional_offices','partners')
 AND relrowsecurity AND relforcerowsecurity) <> 3 THEN
  RAISE EXCEPTION 'Required FORCE RLS missing';
 END IF;
 IF EXISTS (SELECT 1 FROM public.cost_centers c LEFT JOIN public.regional_offices o
 ON o.id=c.regional_office_id AND o.tenant_id=c.tenant_id
 WHERE c.regional_office_id IS NOT NULL AND o.id IS NULL)
 OR EXISTS (SELECT 1 FROM public.regional_offices o LEFT JOIN public.partners p
 ON p.id=o.partner_id AND p.tenant_id=o.tenant_id
 WHERE o.partner_id IS NOT NULL AND p.id IS NULL) THEN
  RAISE EXCEPTION 'Existing cross-tenant references require separate remediation';
 END IF;
 PERFORM set_config('row_security','on',true);
END $guard$;
ALTER TABLE public.partners ADD CONSTRAINT cams_partners_tenant_id_unique UNIQUE (tenant_id,id);
ALTER TABLE public.regional_offices ADD CONSTRAINT cams_regional_offices_tenant_id_unique UNIQUE (tenant_id,id);
ALTER TABLE public.regional_offices ADD CONSTRAINT cams_office_partner_tenant_fk
 FOREIGN KEY (tenant_id,partner_id) REFERENCES public.partners(tenant_id,id) ON DELETE SET NULL (partner_id);
ALTER TABLE public.cost_centers ADD CONSTRAINT cams_cost_center_office_tenant_fk
 FOREIGN KEY (tenant_id,regional_office_id) REFERENCES public.regional_offices(tenant_id,id);
COMMIT;
