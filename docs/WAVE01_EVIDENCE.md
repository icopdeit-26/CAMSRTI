# Wave 01 evidence
Baseline 0075dcca2690ceb9f906bb84282c4621b8fd2b85: CI runs 45856753911 and 45856741308 success.
SEC01: login demo UI removed, production seed guard; live account inventory and bundle scan pending.
SEC05: mandatory cohort in provisioning API and UI; entitlement regression pending.
SEC07: current user, membership, tenant and role grants validated on session use; regression pending.
SEC08: HQ MFA and existing governance permission required for AI; dedicated AI permission pending.
SEC09: transactional audit lock and sequence validation; concurrent test added, PostgreSQL validation pending.
WP04: 525 reserved UAT IDs; scenario definitions and evidence mapping incomplete, all NOT RUN.
SEC02/03/04/06/10/11/12/13/14/15 remain open. RLS rollout requires transaction-bound tenant context across all routes; do not enable incomplete policies blindly. No release approval. External integrations remain OFF.
