CREATE TABLE lms_transcripts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),
 enrollment_id uuid NOT NULL UNIQUE REFERENCES enrollments(id),student_id uuid NOT NULL REFERENCES students(id),cohort_id uuid NOT NULL REFERENCES cohorts(id),
 snapshot jsonb NOT NULL,digest varchar(64) NOT NULL,verification_code varchar(64) NOT NULL UNIQUE,
 created_by uuid NOT NULL REFERENCES users(id),approved_by uuid REFERENCES users(id),issued_at timestamptz,revoked_at timestamptz,revoked_by uuid REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(),CHECK(approved_by IS NULL OR approved_by<>created_by),CHECK((approved_by IS NULL)=(issued_at IS NULL))
);
