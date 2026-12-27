-- Candidate only: execute on a dedicated isolated PostgreSQL branch after direct audit tenant RLS.
-- Requires a DBA/migration identity, never the application runtime.
-- Set cams.audit_runtime to the actual unprivileged LOGIN role within the same transaction.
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
