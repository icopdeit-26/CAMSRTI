-- Apply only to an isolated, reviewed CAMS database as its schema/table owner.
-- Roles must already be created by the provider DBA; no passwords appear here.
-- psql -v ON_ERROR_STOP=1 -v runtime_role=cams_runtime -f ops/hostinger-runtime-grants.sql
BEGIN;
SELECT set_config('cams.runtime_role', :'runtime_role', true);
DO $grant$
DECLARE target text := current_setting('cams.runtime_role'); r record;
BEGIN
 IF target=current_user OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=target AND rolcanlogin AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)) THEN
   RAISE EXCEPTION 'Separate unprivileged login role required';
 END IF;
 IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','S') AND pg_has_role(target,c.relowner,'MEMBER')) THEN RAISE EXCEPTION 'Runtime role must not inherit ownership'; END IF;
 EXECUTE format('REVOKE CREATE ON SCHEMA public FROM %I',target);
 IF has_schema_privilege(target,'public','CREATE') THEN RAISE EXCEPTION 'Inherited schema CREATE; remove through authorized DBA'; END IF;
 EXECUTE format('GRANT USAGE ON SCHEMA public TO %I',target);
 FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public' LOOP
   EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I',r.tablename,target);
   IF r.tablename='_rti_schema_migrations' THEN EXECUTE format('GRANT SELECT ON TABLE public.%I TO %I',r.tablename,target);
   ELSIF r.tablename IN ('roles','permissions','role_permissions') THEN EXECUTE format('GRANT SELECT ON TABLE public.%I TO %I',r.tablename,target);
   ELSIF r.tablename='chart_of_accounts' THEN EXECUTE format('GRANT SELECT ON TABLE public.%I TO %I',r.tablename,target);
   ELSIF r.tablename='lms_transcript_public_proofs' THEN EXECUTE format('GRANT SELECT, INSERT, UPDATE ON TABLE public.%I TO %I',r.tablename,target);
   ELSIF r.tablename='feature_flags' THEN EXECUTE format('GRANT SELECT, UPDATE ON TABLE public.%I TO %I',r.tablename,target);
   ELSIF r.tablename='audit_events' THEN
     IF to_regprocedure('cams_audit_private.append_event(jsonb)') IS NOT NULL THEN
       EXECUTE format('GRANT SELECT ON TABLE public.%I TO %I',r.tablename,target);
     ELSE EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO %I',r.tablename,target);
     END IF;
   ELSE EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO %I',r.tablename,target);
   END IF;
 END LOOP;
 FOR r IN SELECT sequencename FROM pg_sequences WHERE schemaname='public' AND sequencename NOT LIKE '\_rti\_schema\_migrations%' ESCAPE '\' LOOP
   EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE public.%I TO %I',r.sequencename,target);
 END LOOP;
 IF has_table_privilege(target,'public._rti_schema_migrations','INSERT,UPDATE,DELETE,TRUNCATE') OR has_table_privilege(target,'public.audit_events','UPDATE,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Inherited protected table write privilege'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(ARRAY['roles','permissions','role_permissions']) AS catalog(name) WHERE has_table_privilege(target,'public.'||name,'INSERT,UPDATE,DELETE,TRUNCATE')) THEN RAISE EXCEPTION 'Inherited RBAC catalog write privilege'; END IF;
 IF has_table_privilege(target,'public.feature_flags','INSERT,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Inherited feature flag lifecycle privilege'; END IF;
 IF NOT has_table_privilege(target,'public.chart_of_accounts','SELECT') OR has_table_privilege(target,'public.chart_of_accounts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(target,'public.chart_of_accounts','INSERT,UPDATE,REFERENCES') THEN RAISE EXCEPTION 'COA runtime must remain read-only; reconcile inherited or column grants through authorized DBA'; END IF;
END
$grant$;
COMMIT;
