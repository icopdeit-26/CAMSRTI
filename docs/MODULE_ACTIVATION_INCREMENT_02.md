# Increment 02 — operational workflow and integration controls
- M08: submitted application, independent review, evidence validation, optimistic state check and real form actions. Existing approved records preserved; submitted records without maker metadata require manual remediation.
- M09: enrollment eligibility, tenant/program/cohort status and duplicate guard; no discount UI added. Database uniqueness/concurrency and transaction atomicity remain release blockers.
- M28: financial journal lines are restricted to visible journal headers.
- M20/M21/M25/M28/M35: integration configuration readiness endpoint, six adapters, both environment and database flags, HTTPS validation and no secret values or outbox payload returned. No network requests or external transactions are executed; provider contracts, credentials and integration tests remain necessary.
- Added admission review and enrollment eligibility policy functions, and integration readiness evaluator with parameterized tests.
- 525 baseline scenarios remain acceptance scope, not evidence of executed tests. Existing CI is red; do not merge before successful verification.
