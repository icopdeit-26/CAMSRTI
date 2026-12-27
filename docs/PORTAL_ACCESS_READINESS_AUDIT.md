# CAMSRTI portal access readiness audit — 2026-12-26

Baseline: protected main `4bc6f3c2129377b233378901cf04dd341b510b67`. This is source and CI evidence, not a live user or database certification.

## Key findings and remediation

- 31 role definitions and 12 portal definitions exist; only 17 catalog roles have explicit grants. The 14 remaining roles must not be treated as active, usable personas until reviewed and provisioned.
- Roles with no explicit catalog grants: `national_sales_manager`, `partner_manager`, `regional_head`, `regional_finance_officer`, `academic_administrator`, `class_coordinator`, `lab_instructor`, `teaching_assistant`, `mentor`, `assessor`, `examination_proctor`, `alumni`, `compliance_officer`, `system_operator`.
- Portal navigation previously relied on role membership alone. The chooser, sidebar and direct route now also verify the live session's primary read entitlement and relevant verification/HQ scope. Missing entitlement results in a clear unavailable message; it does not create any new grants. API authorization continues to be authoritative.
- The technical administrator can still visit the expressly granted workspaces. The portal UI no longer treats implicit administrative permissions as operational workspace grants. Existing backend semantics remain unchanged and should undergo separate independent RBAC review.
- Previously unsuccessful dashboard reads could render empty values or misleading integrity status. The workspace now displays a retryable error state instead of operational data, and separates a successful operation from a failed refresh. CRM creation and HQ partner onboarding controls require explicit action permission. Student actions are limited to the student persona.
- CI verification must cover exact-head checks and the new access/read-result tests, without changing production data, external feature flags or account identities.

## Remaining release holds

- Verify live authorized user accounts, grants, tenant membership, role-specific MFA and all personas using approved operator access; use non-production fixtures first. The reference catalog is not evidence of current live grants.
- Obtain independent approval for the proposed entitlement matrix per role; do not bulk-grant permissions or modify production RBAC. Verify scope, SoD, backup, restore and targeted UAT before any approved database changes.
- Review outstanding PRs #119, #120, #122 and #125 independently against current main; prior green checks alone do not authorize merge.
- Historical recovery parity is not a fresh tested independent backup. Load testing, stakeholder UAT, public catalog activation, external integration activation and production go/no-go are separate gates.

No new grants, migrations, production mutations, credential access or external integrations in this change.
