CREATE TABLE learning_content_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 program_id uuid NOT NULL REFERENCES programs(id),
 title varchar(220) NOT NULL,
 content_type varchar(32) NOT NULL CHECK (content_type IN ('lesson','reading','video')),
 content_body text NOT NULL,
 created_by uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
