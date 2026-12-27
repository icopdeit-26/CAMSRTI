ALTER TABLE learning_modules ADD COLUMN IF NOT EXISTS curriculum_version varchar(32), ADD COLUMN IF NOT EXISTS publication_status varchar(24) NOT NULL DEFAULT 'published', ADD COLUMN IF NOT EXISTS authored_by uuid REFERENCES users(id), ADD COLUMN IF NOT EXISTS published_by uuid REFERENCES users(id), ADD COLUMN IF NOT EXISTS published_at timestamptz;
--> statement-breakpoint
ALTER TABLE assessments ADD COLUMN IF NOT EXISTS closes_at timestamptz, ADD COLUMN IF NOT EXISTS publication_status varchar(24) NOT NULL DEFAULT 'legacy', ADD COLUMN IF NOT EXISTS authored_by uuid REFERENCES users(id), ADD COLUMN IF NOT EXISTS published_by uuid REFERENCES users(id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS assessment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants(id), assessment_id uuid NOT NULL REFERENCES assessments(id), student_id uuid NOT NULL REFERENCES students(id), response_text text NOT NULL, submitted_at timestamptz NOT NULL DEFAULT now(), status varchar(24) NOT NULL DEFAULT 'submitted'
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_assessment_submission_student ON assessment_submissions(assessment_id,student_id);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_learning_module_version_code ON learning_modules(program_id,curriculum_version,module_code) WHERE curriculum_version IS NOT NULL;
