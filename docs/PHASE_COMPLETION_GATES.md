# P12 / P13 / P19 / P20 completion gates
This batch is partial, not production sign-off.
- P12: tenant- and student-scoped learning read API and workspace. Remaining: progress writes with concurrency protection, content versioning, assessments, E2E.
- P13: explicit student selection, tenant-scoped provisioning/shutdown, cohort enrollment validation. Remaining: update provisioning form, real isolated provisioner, expiry reconciliation, quota concurrency.
- P19: external adapters remain OFF. Require authenticated endpoints, delivery idempotency, retry/dead-letter handling and sandbox tests before activation.
- P20: mandatory compose credentials, fail-closed production signing secret, non-mutating readiness and generic HTTP 500. Remaining: migration job, backup/restore, load test, independent security review and Hostinger staging.
Do not merge or deploy until CI and security regression gates pass. Existing security findings remain open unless verified.
