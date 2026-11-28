CREATE TABLE lms_media (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),cohort_id uuid NOT NULL REFERENCES cohorts(id),
 title varchar(220) NOT NULL,filename varchar(160) NOT NULL,mime varchar(80) NOT NULL,bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 20971520),
 digest varchar(64) NOT NULL,storage_key varchar(80) NOT NULL UNIQUE,created_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now()
);
