-- Controlled EMPTY business-test staging baseline. Not full production RLS.
-- Run in ONE transaction as cams_migrator, only on the authorized Neon staging branch.
-- No demo accounts or business data are created. Do not use this on production.
SELECT pg_advisory_xact_lock(79132601);
DO $guard$
BEGIN
 IF current_setting('cams.staging_activation',true) IS DISTINCT FROM 'EMPTY_STAGING_CORE_RLS_V1'
 OR current_database()<>'camsrti' OR current_user<>'cams_migrator'
 OR (SELECT count(*) FROM public.users)<>0 OR (SELECT count(*) FROM public.tenants)<>0
 OR (SELECT count(*) FROM public._rti_schema_migrations)<>16
 OR EXISTS(SELECT 1 FROM public._rti_schema_migrations WHERE checksum IS NULL)
 OR EXISTS(SELECT 1 FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND relrowsecurity)
 THEN RAISE EXCEPTION 'Empty staging baseline mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('cams_staging_app','cams_audit_reader') AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
 OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('cams_staging_app','cams_audit_reader') AND rolcanlogin)<>2
 THEN RAISE EXCEPTION 'Separate runtime and reader identities required'; END IF;
END
$guard$;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_staging_core_scope ON public.students
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.graduation_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.graduation_records FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_staging_core_scope ON public.graduation_records
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_staging_core_scope ON public.certificates
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.alumni_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alumni_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_staging_core_scope ON public.alumni_profiles
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.competency_passports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competency_passports FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_staging_core_scope ON public.competency_passports
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_staging_core_scope ON public.enrollments
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_staging_core_scope ON public.tenant_memberships
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_staging_core_scope ON public.user_sessions
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_staging_core_scope ON public.audit_events
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE POLICY cams_verified_membership_discovery ON public.tenant_memberships
 FOR SELECT USING (
   NULLIF(current_setting('app.tenant_id',true),'') IS NULL
   AND user_id = NULLIF(current_setting('app.auth_user_id',true),'')::uuid
   AND is_active
 );
CREATE POLICY cams_public_certificate_lookup ON public.certificates
 FOR SELECT USING (
   NULLIF(current_setting('app.tenant_id',true),'') IS NULL
   AND verification_code = NULLIF(current_setting('app.certificate_code',true),'')
 );
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_journal_parent_scope ON journal_entries
 USING (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE journal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_journal_line_scope ON journal_lines
 USING (EXISTS (SELECT 1 FROM journal_entries j WHERE j.id=journal_entry_id AND j.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid))
 WITH CHECK (EXISTS (SELECT 1 FROM journal_entries j WHERE j.id=journal_entry_id AND j.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid));
SELECT set_config('cams.audit_runtime','cams_staging_app',true);
CREATE ROLE cams_audit_gateway NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION;
GRANT cams_audit_gateway TO CURRENT_USER WITH SET TRUE;
CREATE SCHEMA cams_audit_private AUTHORIZATION cams_audit_gateway;
REVOKE ALL ON SCHEMA cams_audit_private FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO cams_audit_gateway;
GRANT SELECT, INSERT ON public.audit_events TO cams_audit_gateway;
CREATE POLICY cams_audit_gateway_read ON public.audit_events FOR SELECT TO cams_audit_gateway USING (true);
CREATE POLICY cams_audit_gateway_append ON public.audit_events FOR INSERT TO cams_audit_gateway WITH CHECK (true);
SET LOCAL ROLE cams_audit_gateway;
CREATE FUNCTION cams_audit_private.chain_head()
RETURNS TABLE(sequence_number integer,event_hash varchar)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog
AS $body$
BEGIN
 IF NULLIF(current_setting('app.tenant_id',true),'') IS NULL THEN
  RAISE EXCEPTION 'Audit tenant context required' USING ERRCODE='42501';
 END IF;
 PERFORM pg_advisory_xact_lock(79132602);
 RETURN QUERY SELECT a.sequence_number,a.event_hash FROM public.audit_events a ORDER BY a.sequence_number DESC LIMIT 1;
END
$body$;
CREATE FUNCTION cams_audit_private.append_event(event jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog
AS $body$
DECLARE candidate public.audit_events%ROWTYPE; head_sequence integer; head_hash varchar; new_id uuid;
BEGIN
 candidate:=jsonb_populate_record(NULL::public.audit_events,event);
 IF candidate.tenant_id IS NULL OR candidate.tenant_id IS DISTINCT FROM NULLIF(current_setting('app.tenant_id',true),'')::uuid THEN
  RAISE EXCEPTION 'Audit tenant context mismatch' USING ERRCODE='42501';
 END IF;
 PERFORM pg_advisory_xact_lock(79132602);
 SELECT a.sequence_number,a.event_hash INTO head_sequence,head_hash FROM public.audit_events a ORDER BY a.sequence_number DESC LIMIT 1;
 IF candidate.sequence_number IS DISTINCT FROM COALESCE(head_sequence,0)+1 OR candidate.previous_hash IS DISTINCT FROM COALESCE(head_hash,repeat('0',64)) OR candidate.event_hash IS NULL OR candidate.event_hash !~ '^[0-9a-f]{64}$' THEN
  RAISE EXCEPTION 'Invalid audit chain successor' USING ERRCODE='23514';
 END IF;
 INSERT INTO public.audit_events(sequence_number,tenant_id,actor_user_id,actor_role,action,entity_type,entity_id,correlation_id,ip_address,payload,previous_hash,event_hash)
 VALUES(candidate.sequence_number,candidate.tenant_id,candidate.actor_user_id,candidate.actor_role,candidate.action,candidate.entity_type,candidate.entity_id,candidate.correlation_id,candidate.ip_address,candidate.payload,candidate.previous_hash,candidate.event_hash)
 RETURNING id INTO new_id;
 RETURN new_id;
END
$body$;
REVOKE ALL ON FUNCTION cams_audit_private.chain_head() FROM PUBLIC;
REVOKE ALL ON FUNCTION cams_audit_private.append_event(jsonb) FROM PUBLIC;
RESET ROLE;
DO $grant$
DECLARE runtime text:=current_setting('cams.audit_runtime');
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=runtime AND rolcanlogin AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)) OR pg_has_role(runtime,'cams_audit_gateway','MEMBER') THEN
  RAISE EXCEPTION 'Unprivileged independent runtime required';
 END IF;
 EXECUTE format('GRANT USAGE ON SCHEMA cams_audit_private TO %I',runtime);
 EXECUTE format('GRANT EXECUTE ON FUNCTION cams_audit_private.chain_head(), cams_audit_private.append_event(jsonb) TO %I',runtime);
 EXECUTE format('REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.audit_events FROM %I',runtime);
 IF has_table_privilege(runtime,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'Inherited audit write grants remain'; END IF;
END
$grant$;
CREATE POLICY cams_audit_reader_global ON public.audit_events FOR SELECT TO cams_audit_reader USING (true);
-- The unused legacy runtime has no password. Remove direct audit mutation access.
REVOKE INSERT,UPDATE,DELETE,TRUNCATE ON public.audit_events FROM cams_runtime;
DO $check$
BEGIN
 IF (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND relrowsecurity AND relforcerowsecurity)<>11
 OR has_table_privilege('cams_staging_app','public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE')
 OR has_table_privilege('cams_audit_reader','public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE')
 OR NOT has_table_privilege('cams_audit_reader','public.audit_events','SELECT')
 OR EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p') AND c.relname<>'audit_events' AND has_table_privilege('cams_audit_reader',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
 THEN RAISE EXCEPTION 'Core staging activation postcondition failed'; END IF;
END
$check$;
