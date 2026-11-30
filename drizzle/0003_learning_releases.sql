ALTER TABLE learning_content_drafts ADD COLUMN published_by uuid REFERENCES users(id);
--> statement-breakpoint
ALTER TABLE learning_content_drafts ADD COLUMN published_at timestamptz;
--> statement-breakpoint
CREATE TABLE learning_releases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 draft_id uuid NOT NULL UNIQUE REFERENCES learning_content_drafts(id),
 cohort_id uuid NOT NULL REFERENCES cohorts(id),
 module_id uuid NOT NULL UNIQUE REFERENCES learning_modules(id),
 published_by uuid NOT NULL REFERENCES users(id),
 published_at timestamptz NOT NULL DEFAULT now()
);
