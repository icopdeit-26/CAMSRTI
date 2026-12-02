-- Minimal public verification projection. Existing private transcript RLS remains unchanged.
-- Require a separate governed backfill if any historic issued transcript exists.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.lms_transcripts WHERE issued_at IS NOT NULL) THEN
   RAISE EXCEPTION 'Existing issued transcripts require separately approved proof reconciliation';
 END IF;
END $$;
--> statement-breakpoint
CREATE TABLE public.lms_transcript_public_proofs (
 code_hash varchar(64) PRIMARY KEY CHECK (code_hash ~ '^[a-f0-9]{64}$'),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 valid boolean NOT NULL DEFAULT true
);
--> statement-breakpoint
ALTER TABLE public.lms_transcript_public_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lms_transcript_public_proofs FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_transcript_proof_tenant ON public.lms_transcript_public_proofs
 FOR ALL USING (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE POLICY cams_transcript_proof_exact_lookup ON public.lms_transcript_public_proofs
 FOR SELECT USING (code_hash = current_setting('app.transcript_proof_hash',true));
REVOKE ALL ON TABLE public.lms_transcript_public_proofs FROM PUBLIC;
--> statement-breakpoint
CREATE FUNCTION public.cams_sync_transcript_proof() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog,public AS $$
 DECLARE h text;
 BEGIN
   IF TG_OP='DELETE' THEN
     IF OLD.issued_at IS NOT NULL THEN RAISE EXCEPTION 'Issued transcript must be revoked, not deleted'; END IF;
     RETURN OLD;
   END IF;
   IF TG_OP='INSERT' THEN
     IF NEW.issued_at IS NOT NULL OR NEW.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'Transcript must start as draft'; END IF;
     RETURN NEW;
   END IF;
   IF OLD.issued_at IS NOT NULL THEN
     IF ROW(NEW.id,NEW.tenant_id,NEW.enrollment_id,NEW.student_id,NEW.cohort_id,NEW.snapshot,NEW.digest,NEW.verification_code,NEW.created_by,NEW.approved_by,NEW.issued_at,NEW.created_at)
        IS DISTINCT FROM ROW(OLD.id,OLD.tenant_id,OLD.enrollment_id,OLD.student_id,OLD.cohort_id,OLD.snapshot,OLD.digest,OLD.verification_code,OLD.created_by,OLD.approved_by,OLD.issued_at,OLD.created_at)
       THEN RAISE EXCEPTION 'Issued transcript evidence is immutable'; END IF;
     IF OLD.revoked_at IS NOT NULL AND ROW(NEW.revoked_at,NEW.revoked_by) IS DISTINCT FROM ROW(OLD.revoked_at,OLD.revoked_by)
       THEN RAISE EXCEPTION 'Transcript revocation is immutable'; END IF;
   END IF;
   IF (NEW.revoked_at IS NULL) <> (NEW.revoked_by IS NULL) OR (NEW.revoked_at IS NOT NULL AND NEW.issued_at IS NULL)
     THEN RAISE EXCEPTION 'Invalid transcript revocation'; END IF;
   IF OLD.issued_at IS NULL AND NEW.issued_at IS NOT NULL THEN
     IF NEW.verification_code !~ '^[a-f0-9]{64}$' OR NEW.digest !~ '^[a-f0-9]{64}$' OR NEW.approved_by IS NULL OR NEW.approved_by=NEW.created_by OR NEW.revoked_at IS NOT NULL
       THEN RAISE EXCEPTION 'Invalid transcript issuance'; END IF;
     h:=encode(sha256(convert_to(NEW.verification_code,'UTF8')),'hex');
     INSERT INTO public.lms_transcript_public_proofs(code_hash,tenant_id,valid) VALUES(h,NEW.tenant_id,true);
   ELSIF OLD.issued_at IS NOT NULL AND OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL THEN
     h:=encode(sha256(convert_to(OLD.verification_code,'UTF8')),'hex');
     UPDATE public.lms_transcript_public_proofs SET valid=false WHERE code_hash=h AND tenant_id=OLD.tenant_id AND valid;
     IF NOT FOUND THEN RAISE EXCEPTION 'Transcript proof missing or inconsistent'; END IF;
   END IF;
   RETURN NEW;
 END $$;
--> statement-breakpoint
CREATE TRIGGER cams_transcript_proof_sync AFTER INSERT OR UPDATE OR DELETE ON public.lms_transcripts
 FOR EACH ROW EXECUTE FUNCTION public.cams_sync_transcript_proof();
