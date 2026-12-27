# CP-04G — Production database activation (operator hold point)

The production Hostinger database endpoint is the Neon branch historically named staging. Do not use staging activation scripts against it. Deployment target: cams.rtiinstitute.id; Node 22; managed production profile.

## Read-only preflight
On a protected operator workstation, use an independently approved exact Git checkout, npm ci, and obtain separate direct migration, runtime, and audit-reader credentials from the provider's secure interface. Do not put migration credentials in Hostinger, GitHub, screenshots, command arguments, or chat. Use a trusted environment outside the repository. Rotate any exposed credentials before continuing.

Set NODE_ENV=production, CAMS_HOSTING_PROFILE=hostinger-business, CAMS_DEPLOYMENT_STAGE=production, APP_URL=https://cams.rtiinstitute.id, APP_DOMAIN=cams.rtiinstitute.id and CAMS_EXPECTED_RELEASE_SHA to the approved full checkout SHA. Set CAMS_MIGRATION_DATABASE_URL, DATABASE_URL and CAMS_AUDIT_READER_DATABASE_URL using protected local environment injection. Require sslmode=verify-full. Run:

```sh
node scripts/production-db-preflight.mjs
```

The preflight is read-only, requires verified TLS sockets for each identity, verifies the native 17-file immutable manifest, checksum parity, 84 constraint inventory, the expected 11/16 or 56/63 RLS baseline, and empty business tables. It does not verify every policy expression or prove restoration. A PASS is not a release authorization.

## Stop/go criteria
- Independently confirm actual Hostinger runtime endpoint and credentials, exact deployed SHA, maintenance window and no concurrent application mutations.
- Keep independent encrypted backup and perform isolated restore verification. A recovery branch is useful but not an independent off-provider backup; do not discard the older snapshot to free quota without approval.
- Require exact release CI, independent approval and approved production-specific RLS rollout. Do not reuse the isolation-only PC-03 SQL guard as a production approval.
- From the protected operator environment, after authorization run the existing native `npm run db:migrate` command for 0013. Recheck the read-only preflight, expecting 17 checksummed ledger entries and 84 validated additional constraints.
- Apply only a separately reviewed production-specific RLS rollout, in one guarded transaction. Recheck 56 enforced tables, 63 exact policies, child restrictions and privilege separation. Do not claim readiness based on counts alone.
- Deploy the exact approved release and verify HTTPS health and readiness. Use the protected human bootstrap procedure for administrator MFA; never seed demo users in production.
- Keep external integrations disabled until actual authenticated UAT and approved provider configuration. No 100% production certification until the remaining release gates pass.

The production activation command is deliberately not automated by this read-only preflight. A failed preflight does not alter the database. Do not print environment variables or exception payloads when troubleshooting.
