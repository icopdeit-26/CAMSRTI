CREATE TABLE lms_question_bank (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),
 category varchar(100) NOT NULL,difficulty varchar(20) NOT NULL CHECK(difficulty IN ('basic','intermediate','advanced')),
 question jsonb NOT NULL,previous_id uuid UNIQUE REFERENCES lms_question_bank(id),version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE lms_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),cohort_id uuid NOT NULL REFERENCES cohorts(id),
 title varchar(220) NOT NULL,filename varchar(160) NOT NULL,body text NOT NULL CHECK(octet_length(body)<=262144),
 created_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE lms_discussion (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),cohort_id uuid NOT NULL REFERENCES cohorts(id),
 parent_id uuid REFERENCES lms_discussion(id),body text NOT NULL,author_id uuid NOT NULL REFERENCES users(id),
 hidden boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX idx_lms_discussion_scope ON lms_discussion(tenant_id,cohort_id,created_at);
