# Production activation: 0014 preflight and first administrator
Use the protected local operator checkout and approved exact release. The configured Hostinger runtime must use cams_runtime, not the historical staging role, because 0014 grants target cams_runtime. Never disclose connection strings, password or OTP. Confirm the actual Hostinger runtime connection, recovery checkpoint and change approval externally; the script does not certify backup recovery.
With the environment in PRODUCTION_BOOTSTRAP.md and explicit CAMS_UPGRADE_CONFIRM=TRANSCRIPT_PROOF_0014, CAMS_CHANGE_APPROVAL_REFERENCE and CAMS_RECOVERY_REFERENCE:
```sh
npm run db:production:upgrade-transcript -- --preflight-only
```
This verifies the exact 17 migration checksum baseline and absence of historical issued transcripts/proof objects, in a read-only transaction. No schema or data is changed. After independent approval, tested backup and paused traffic, run without the flag and confirm interactively. The script repeats baseline validation under lock before applying. Then deploy the approved release and verify HTTPS readiness and SHA before running production:preflight and production:activate. Do not send a temporary password before account creation; enrollment generates a new password locally and proves the owner controls the authenticator. Master data operators require their own approved identities and manifests.

## Exact release and operator inputs
Do not reuse an old release SHA from earlier instructions. Verify the approved protected-main commit and its post-merge CI immediately before the change. Use Node 22.12+ within major 22, npm ci, a clean checkout, and a trusted interactive terminal.
- NODE_ENV=production; CAMS_HOSTING_PROFILE=hostinger-business; CAMS_DEPLOYMENT_STAGE=production.
- APP_URL=https://cams.rtiinstitute.id; APP_DOMAIN=cams.rtiinstitute.id.
- CAMS_EXPECTED_RELEASE_SHA: full approved commit SHA, equal to the clean local checkout.
- DATABASE_URL: cams_runtime; CAMS_AUDIT_READER_DATABASE_URL: cams_audit_reader; same approved direct or pooled endpoint and port, database camsrti, sslmode=verify-full.
- CAMS_MIGRATION_DATABASE_URL: separate direct cams_migrator URL to the independently verified production branch, database camsrti, sslmode=verify-full. Never put this in hPanel.
- CAMS_BOOTSTRAP_EXPECTED_HOST: verified direct hostname without -pooler; CAMS_BOOTSTRAP_EXPECTED_DATABASE=camsrti.
- CAMS_UPGRADE_CONFIRM=TRANSCRIPT_PROOF_0014; CAMS_RECOVERY_REFERENCE and CAMS_CHANGE_APPROVAL_REFERENCE must refer to real approved evidence. Nonempty strings do not prove backup or approval.

The historical Neon branch name staging does not authorize use as a staging test database. Independently verify branch/endpoint identity in Neon and Hostinger. Keep recovery copies isolated from production traffic. Record pre-change ledger and recovery evidence; a clone alone does not establish tested restore or RPO/RTO. Stop on identity mismatch, unverified recovery, pending release checks or unexpected ledger. If upgrade commit outcome is uncertain, inspect the ledger and proof controls before any retry. Do not rerun a committed migration.

After the successful guarded upgrade, deploy exact approved main and check technical readiness. Run npm run production:preflight; for empty initial IAM only, set CAMS_BOOTSTRAP_CONFIRM=INITIAL_EMPTY_DATABASE and run npm run production:activate. Then run npm run production:admin-smoke as documented in PRODUCTION_ADMIN_SMOKE.md. Never send actual passwords or OTPs through chat or email. Master data and stakeholder UAT are separate acceptance gates.
