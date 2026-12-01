-- REF-04A/B/C: isolated acceptance candidate, not production migration.
-- Requires batch 01 partner composite unique key, explicit operator approval,
-- and independently verified isolated branch identity. Never run on live.
-- psql -X -v ON_ERROR_STOP=1 -v activation=ISOLATED_ACCEPTANCE_REF_BATCH_02 -f ops/tenant-reference-integrity-batch-02.sql
BEGIN;
SELECT set_config('cams.reference_activation', :'activation', true);
DO $guard$
BEGIN
 IF current_setting('cams.reference_activation',true) IS DISTINCT FROM 'ISOLATED_ACCEPTANCE_REF_BATCH_02'
 OR current_database() <> 'camsrti' OR current_user <> 'cams_migrator'
 OR current_setting('server_version_num')::int < 160000 THEN
  RAISE EXCEPTION 'Explicit isolated acceptance authorization required';
 END IF;
 PERFORM set_config('row_security','off',true);
 IF (SELECT count(*) FROM public.users) <> 0
 OR (SELECT count(*) FROM public.tenants) <> 2
 OR (SELECT count(*) FROM public._rti_schema_migrations) <> 16
 OR (SELECT count(*) FROM public.campaigns) <> 2
 OR (SELECT count(*) FROM public.partners) <> 2
 OR (SELECT count(*) FROM public.leads) <> 0
 OR (SELECT count(*) FROM public.admission_applications) <> 0 THEN
  RAISE EXCEPTION 'Unexpected isolated fixture baseline';
 END IF;
 IF (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace
 AND relname IN ('campaigns','partners','leads','admission_applications')
 AND relrowsecurity AND relforcerowsecurity) <> 4 THEN
  RAISE EXCEPTION 'Required FORCE RLS missing';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint
 WHERE conrelid='public.partners'::regclass AND conname='cams_partners_tenant_id_unique'
 AND contype='u' AND convalidated AND pg_get_constraintdef(oid)='UNIQUE (tenant_id, id)') THEN
  RAISE EXCEPTION 'Batch 01 validated partner composite key required';
 END IF;
 PERFORM set_config('row_security','on',true);
END $guard$;
ALTER TABLE public.campaigns ADD CONSTRAINT cams_campaigns_tenant_id_unique UNIQUE (tenant_id,id);
ALTER TABLE public.leads ADD CONSTRAINT cams_leads_tenant_id_unique UNIQUE (tenant_id,id);
ALTER TABLE public.leads ADD CONSTRAINT cams_lead_campaign_tenant_fk
 FOREIGN KEY (tenant_id,campaign_id) REFERENCES public.campaigns(tenant_id,id);
ALTER TABLE public.leads ADD CONSTRAINT cams_lead_partner_tenant_fk
 FOREIGN KEY (tenant_id,referral_partner_id) REFERENCES public.partners(tenant_id,id);
ALTER TABLE public.admission_applications ADD CONSTRAINT cams_admission_lead_tenant_fk
 FOREIGN KEY (tenant_id,lead_id) REFERENCES public.leads(tenant_id,id);
COMMIT;
