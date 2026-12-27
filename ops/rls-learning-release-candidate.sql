-- Candidate only: cohort-linked release metadata must not be exposed to another tenant.
-- Requires the direct cohorts policy in the isolated acceptance database.
ALTER TABLE learning_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_releases FORCE ROW LEVEL SECURITY;
CREATE POLICY cams_release_cohort_scope ON learning_releases
 USING (EXISTS (SELECT 1 FROM cohorts c WHERE c.id=cohort_id AND c.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid))
 WITH CHECK (EXISTS (SELECT 1 FROM cohorts c WHERE c.id=cohort_id AND c.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid));
