# V6.0 CA-04 — guarded synthetic staging master data

This operator-only path follows, not replaces, the authorized human administrator bootstrap. It is not a production seed or release gate approval. Do not populate the currently empty staging database before completing the human bootstrap and verifying the separate HTTPS staging target.

From the exact reviewed candidate checkout in a protected Node 22 terminal, use the staging configuration and operator credentials specified in HOSTINGER_DEPLOYMENT.md and PRODUCTION_BOOTSTRAP.md. Verify the direct staging host and database name independently in Neon, preserve a backup, and run the immutable manifest check.

```sh
npm run db:manifest:verify
CAMS_STAGING_FIXTURE_CONFIRM=SYNTHETIC_AFTER_BOOTSTRAP_V1 npx --no-install tsx src/db/staging-fixtures-cli.ts
```

Requires CAMS_DEPLOYMENT_STAGE=staging, CAMS_HOSTING_PROFILE=hostinger-business, NODE_ENV=production, explicit isolated HTTPS origin, runtime configuration, CAMS_MIGRATION_DATABASE_URL with direct cams_migrator identity and sslmode=verify-full, CAMS_BOOTSTRAP_EXPECTED_HOST and CAMS_BOOTSTRAP_EXPECTED_DATABASE=camsrti. Never provide credentials in the command or GitHub. Run from the protected operator environment, not CI or hPanel.

The transaction requires the untouched post-bootstrap catalog with one active MFA HQ super-admin and no finance approval authority. It creates only synthetic regional organizations, tenants, partners, a draft program/curriculum and proposed cohorts. It adds no accounts, credentials, payments, approvals or external activations. A repeat or conflicting business catalog fails closed; failure rolls back. Independent review, real TLS runtime/reader acceptance, separate staging deployment and authenticated tests are still mandatory. Draft and proposed records intentionally do not satisfy published-program readiness or business UAT. Publish and approve via the governed application workflows when those are certified.

No execution against primary staging is claimed by this code change. Existing human bootstrap must remain possible.
