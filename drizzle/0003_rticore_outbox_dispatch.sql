ALTER TABLE integration_outbox ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz, ADD COLUMN IF NOT EXISTS lease_token uuid, ADD COLUMN IF NOT EXISTS lease_expires_at timestamptz, ADD COLUMN IF NOT EXISTS payload_hash varchar(64), ADD COLUMN IF NOT EXISTS remote_journal_id varchar(120);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_outbox_retry ON integration_outbox(tenant_id,target_system,status,next_attempt_at);
