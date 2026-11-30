-- Candidate only. Provision credential via the provider's protected operator workflow.
-- No password is created or embedded here. Grant only SELECT on the audit ledger.
CREATE ROLE cams_audit_reader LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION;
GRANT cams_audit_reader TO CURRENT_USER WITH SET TRUE;
GRANT USAGE ON SCHEMA public TO cams_audit_reader;
GRANT SELECT ON public.audit_events TO cams_audit_reader;
CREATE POLICY cams_audit_reader_global ON public.audit_events FOR SELECT TO cams_audit_reader USING (true);
