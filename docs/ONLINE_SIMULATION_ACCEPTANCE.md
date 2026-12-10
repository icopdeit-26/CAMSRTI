# Online simulation staging — WP37–40, WP10–12

Status: provisioning HOLD; no live staging URL claimed. A new Neon branch request `camsrti-v263-online-simulation-20261210` returned HTTP 422 branches limit exceeded. Do not delete recovery branches, use the production-designated `staging` branch, or repurpose recovery rehearsals. Obtain separate staging database capacity or an approved separate Neon project. No changes to production DNS, hosting environment, database, flags or credentials.

## Proposed topology
- Dedicated Hostinger managed Next.js app on proposed hostname `cams-staging.rtiinstitute.id` (not yet registered or deployed), Node 22, separate protected environment and deployment lifecycle. Restrict access to named testers through an approved access gateway; require authentication and HTTPS. Do not use public demo credentials or publish a development server.
- Dedicated PostgreSQL 16 database/compute with separate runtime, migration and audit-reader credentials, verified TLS, distinct session secret, and explicit staging origin and database binding. Use approved release and exact checksum inventory. Never point staging at the production endpoint.
- Keep existing local synthetic PGlite seed restrictions. Do not bypass them or run demo seed on external PostgreSQL. For online staging, implement separately reviewed staging-only fixture provisioning with exact target identity, empty database, separate synthetic account enrollment, native RLS and grants, atomicity and evidence; require independent review before execution. No actual customer data.
- Existing feature flags remain disabled. External integrations require mock endpoints with test-only credentials and explicit isolation; never direct mock transactions to real RTICORE, TrainLive, payment or notification services.

## Acceptance gates
1. Dedicated staging database provisioned; validate separate endpoint and exact ledger, native RLS, COA runtime SELECT-only and independent audit gateway. Confirm actual production fingerprint unchanged.
2. Reviewed staging-only provisioning and synthetic account activation; test all 31 roles, deny cases, distinct MFA, tenant isolation and non-public access. No shared credentials in source or logs.
3. Deploy exact reviewed SHA to staging only, verify HTTPS certificate and exact readiness response, protected route, MFA/session/logout, no indexing and access restriction.
4. Run 15 workflows against actual staging application, including positive/negative cases, finance maker/checker, journal and settlement reconciliation, transcript draft/issue/revoke controls and mock integration. Keep real external dispatch disabled. Record evidence per WP.
5. Formal 525 UAT and business sign-off remain separate. Do not raise production readiness just because synthetic fixtures exist.

## Current limitations
Hostinger hPanel deployment controls and DNS access are not available via the current connection; no compatible Hostinger hosting management plugin was found. A connected Vercel account is an alternative only after architecture, protected access, separate database and account approval are confirmed; no provider switch is assumed. Capacity and environment approval are prerequisites. No production secret is needed in this register.