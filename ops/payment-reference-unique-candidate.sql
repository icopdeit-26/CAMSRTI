-- Candidate for disposable native CI only; NOT an approved production migration.
-- Caller must hold a transaction and roll it back. Refuse other DB identities.
DO $guard$
BEGIN
 IF current_database() <> 'cams_ci_test' OR current_user <> 'cams_ci'
 OR current_setting('server_version_num')::int < 160000
 OR current_setting('cams.payment_reference_rehearsal',true) IS DISTINCT FROM 'isolated-ci' THEN
   RAISE EXCEPTION 'Isolated payment reference rehearsal required';
 END IF;
END $guard$;
LOCK TABLE public.payments IN SHARE MODE;
-- Fail closed on legacy duplicates; do not delete, rewrite or merge receipts.
CREATE UNIQUE INDEX cams_payments_tenant_channel_reference_uq
 ON public.payments (tenant_id,payment_channel,btrim(external_reference))
 WHERE external_reference IS NOT NULL AND btrim(external_reference) <> '';
