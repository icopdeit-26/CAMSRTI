# Isolated active CAMSRTI simulation

This is a local, synthetic fixture environment only. It is not a production bootstrap, not a Hostinger deployment, and not a certified business UAT. Never point the command at Neon or any other external PostgreSQL URL. Do not reuse old demonstration credentials, or deploy a development simulation on a public interface.

## Start (after independent review and CI acceptance)

Use Node 22.12+ within major 22, a clean reviewed checkout and `npm ci`. On a private operator workstation, use a fresh absolute directory outside the checkout; the parent must already exist. Remove any external `DATABASE_URL`, production deployment stage or hosting profile from this shell. Example (adjust paths):

```sh
export CAMS_SIMULATION_CONFIRM=LOCAL_SYNTHETIC_ONLY
export CAMS_SIMULATION_DIRECTORY="$HOME/cams-simulation-v261"
npm run db:simulation:seed
export DATABASE_URL="pglite://$CAMS_SIMULATION_DIRECTORY/database"
npm run dev -- --hostname 127.0.0.1
```

Open http://127.0.0.1:3000/login only from the same workstation. Read `private-accounts.json` locally from the new directory (0600); each persona has an independent random password and TOTP enrollment URI. Do not send or upload this file, share OTP seeds, or store it in Git. The script refuses to overwrite an existing simulation. `summary.json` contains only counts. The seed does not start a server or enable external flags. Local PGlite is useful for active business simulation; native PostgreSQL RLS, live HTTPS, and Hostinger acceptance must be tested separately.

## Scope

All 31 catalog roles are represented, including a second regional partner administrator, 3 tenants, existing program tracks plus a curriculum for every program, an open cohort per program per tenant, all 13 integration flags off, current accounting periods for all tenants, 8 initial COA accounts and synthetic faculty/student/alumni profiles. Existing business fixtures are reused for CRM, admission, enrollment, trainer assignment/timesheet/credit/fee, lab template, assessment, invoice/payment and career/quality. The 14 supplemental role mappings are proposals for local simulation only, without new finance approval grants; review business entitlement and route-level behavior before any production mapping. Some roles still lack a complete domain-specific workflow or profile. No real bank details or contacts are used in the completed simulation. External delivery and real transactions must remain disabled.

## Suggested first simulations

1. Regional salesperson to admission and enrollment; compare regional tenant boundaries.
2. Academic manager to program/cohort and student learning.
3. Lead trainer to timesheet, credits, fee approval by distinct reviewer.
4. Finance maker/checker, invoice/payment reconciliation, period controls.
5. Student, lab instructor, assessor and graduation/verification (external lab/PDF disabled).
6. Governance/auditor, role scope, deny cases, MFA and logout.

Record actual results and gaps; do not count generated records as 525 formal UAT passes. Keep the simulation separate from production migration 0014/0015, Hostinger and actual master approvals.
