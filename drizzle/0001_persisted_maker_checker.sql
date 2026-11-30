ALTER TABLE trainer_timesheets ADD COLUMN IF NOT EXISTS submitted_by uuid REFERENCES users(id);
--> statement-breakpoint
ALTER TABLE refunds ADD COLUMN IF NOT EXISTS disbursement_reference varchar(120);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_refunds_disbursement_reference ON refunds(disbursement_reference);
