# PR #1 branch reconciliation — 2026-12-27

## Scope and decision

Reconcile the stale `feature/p12-p13-p19-p20-completion` branch with `main` without rolling back the current application, security, migration, CI, or deployment configuration. This is a Git reconciliation only, not a new implementation or production acceptance.

- Original PR head: `9ffd7b87a511d7a9ea9ef4fb90a076e9b1ec9d28` (45 commits ahead of the original common ancestor).
- Reconciliation baseline: `5855c88d864a60de969dbfd9e2ffcc50b0663e65` (537 commits beyond the original common ancestor).
- Original common ancestor: `347c6c1c6eb40bab512f967577da5495efefe816`.
- The existing [Wave 01–02 reconciliation register](../../evidence/wave01-02-reconciliation.json) identifies the exact original source commit and all 116 source paths. All 116 recorded source blob identities were matched against the original head.
- Current-tree comparison: 33 original source paths have identical blobs at the same path; 57 have evolved in the target; 26 source paths are absent from the original location. Of those 26, 25 have byte-identical historical archives in the target. The remaining legacy `src/components/ApprovalWorkspace.tsx` is documented in the register as superseded by `TrainerTransactions` and `RefundOperations`, with browser UAT pending. Its original blob and full commit history remain accessible through the original PR head.
- The register records 60 byte-parity, 12 semantic-port/supersession pending independent review, 18 technical-review complete/independent pending, and 26 historical-source preserved/review-required dispositions at its recorded review baseline. Those are historical review classifications, not a new review of all evolved code.

## Resolution

Use the current main tree for application files, dependencies, build/deployment configuration, workflows, database migrations, and existing evidence. Retain the original PR head and current main as ordered merge parents; do not rewrite the original branch history or restore legacy components to the runtime. The only intended change relative to the reconciliation baseline is this note.

## Remaining release gates

The existing reconciliation register's release status is HOLD. Independent review, historical-source review, required CI checks, applicable business/browser UAT, and production acceptance remain required. This note does not assert that the outstanding semantic checks passed, authorize a production migration or enable a privileged account. Do not treat conflict resolution as approval to deploy. Preserve the existing branch protection and release governance.

