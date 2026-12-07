-- Disposable native CI candidate only; not a production migration.
-- Caller must use a transaction and roll back all DDL and fixture changes.
DO $guard$
BEGIN
 IF current_database() <> 'cams_ci_test' OR current_user <> 'cams_ci'
 OR current_setting('server_version_num')::int < 160000
 OR current_setting('cams.accounting_period_rehearsal',true) IS DISTINCT FROM 'isolated-ci' THEN
   RAISE EXCEPTION 'Isolated accounting period rehearsal required';
 END IF;
END $guard$;
LOCK TABLE public.accounting_periods IN SHARE MODE;
-- Fail closed on existing duplicates; never delete or rewrite financial records.
CREATE UNIQUE INDEX cams_accounting_period_tenant_code_uq
 ON public.accounting_periods (tenant_id, period_code);
