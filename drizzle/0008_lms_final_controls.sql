ALTER TABLE lms_media ADD COLUMN previous_id uuid UNIQUE REFERENCES lms_media(id);
--> statement-breakpoint
ALTER TABLE lms_media ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version>0);
--> statement-breakpoint
CREATE TABLE lms_media_quota (
 tenant_id uuid PRIMARY KEY REFERENCES tenants(id), used_bytes bigint NOT NULL CHECK(used_bytes>=0 AND used_bytes<=1073741824)
);
--> statement-breakpoint
INSERT INTO lms_media_quota(tenant_id,used_bytes) SELECT tenant_id,sum(bytes) FROM lms_media GROUP BY tenant_id;
--> statement-breakpoint
CREATE FUNCTION lms_media_reserve_quota() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO lms_media_quota(tenant_id,used_bytes) VALUES(NEW.tenant_id,NEW.bytes)
 ON CONFLICT(tenant_id) DO UPDATE SET used_bytes=lms_media_quota.used_bytes+EXCLUDED.used_bytes;
 RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER lms_media_quota_insert BEFORE INSERT ON lms_media FOR EACH ROW EXECUTE FUNCTION lms_media_reserve_quota();
--> statement-breakpoint
CREATE TABLE lms_security_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),
 actor_id uuid NOT NULL REFERENCES users(id),entity_id uuid NOT NULL,event_type text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE FUNCTION lms_audit_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='lms_media' THEN
 INSERT INTO lms_security_events(tenant_id,actor_id,entity_id,event_type) VALUES(NEW.tenant_id,NEW.created_by,NEW.id,'media.upload');
 ELSIF TG_OP='INSERT' THEN
 INSERT INTO lms_security_events(tenant_id,actor_id,entity_id,event_type) VALUES(NEW.tenant_id,NEW.created_by,NEW.id,'transcript.draft');
 ELSIF NEW.revoked_at IS NOT NULL AND OLD.revoked_at IS NULL THEN
 INSERT INTO lms_security_events(tenant_id,actor_id,entity_id,event_type) VALUES(NEW.tenant_id,NEW.revoked_by,NEW.id,'transcript.revoke');
 ELSIF NEW.issued_at IS NOT NULL AND OLD.issued_at IS NULL THEN
 INSERT INTO lms_security_events(tenant_id,actor_id,entity_id,event_type) VALUES(NEW.tenant_id,NEW.approved_by,NEW.id,'transcript.issue');
 END IF;
 RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER lms_media_audit AFTER INSERT ON lms_media FOR EACH ROW EXECUTE FUNCTION lms_audit_changes();
--> statement-breakpoint
CREATE TRIGGER lms_transcript_audit AFTER INSERT OR UPDATE ON lms_transcripts FOR EACH ROW EXECUTE FUNCTION lms_audit_changes();
