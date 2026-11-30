CREATE TABLE lms_activities (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants(id), cohort_id uuid NOT NULL REFERENCES cohorts(id),
 title varchar(220) NOT NULL, kind varchar(24) NOT NULL CHECK(kind IN ('exam','assignment')), questions jsonb NOT NULL DEFAULT '[]', instructions text NOT NULL,
 opens_at timestamptz NOT NULL, closes_at timestamptz NOT NULL CHECK(closes_at>opens_at), created_by uuid NOT NULL REFERENCES users(id),
 published_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(), CHECK(published_by IS NULL OR published_by<>created_by)
);
--> statement-breakpoint
CREATE TABLE lms_submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES tenants(id), activity_id uuid NOT NULL REFERENCES lms_activities(id),
 student_id uuid NOT NULL REFERENCES students(id), answers jsonb NOT NULL DEFAULT '{}', response text NOT NULL DEFAULT '',
 score integer CHECK(score BETWEEN 0 AND 100), feedback text, graded_by uuid REFERENCES users(id), submitted_at timestamptz NOT NULL DEFAULT now(), graded_at timestamptz,
 CONSTRAINT uq_lms_submission UNIQUE(activity_id,student_id)
);
