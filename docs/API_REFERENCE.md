# API Reference (REST v1)

All authenticated endpoints enforce rate limiting, correlation IDs (`x-correlation-id`), Zod input validation, RBAC permission checks, MFA verification for privileged roles, and multi-tenant isolation.

| Method | Path | Auth / Scope | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public probe | Database connectivity & health check |
| `GET` | `/api/ready` | Public probe | Migration & readiness probe |
| `POST` | `/api/v1/auth/login` | Public | Email/password + optional TOTP MFA login; issues HttpOnly JWT cookie |
| `POST` | `/api/v1/auth/logout` | Authenticated | Revokes session in `user_sessions` and clears cookie |
| `GET` | `/api/v1/auth/session` | Authenticated | Returns current verified session context |
| `GET` | `/api/v1/executive/kpis` | `executive:view` | National HQ consolidation or tenant-scoped KPIs |
| `GET/POST` | `/api/v1/partners` | `partner:view` / `partner:create` | List regional partners or onboard new partner + tenant (HQ only) |
| `GET/POST` | `/api/v1/leads` | `crm:view` / Public inquiry | List CRM pipeline or register lead with duplicate detection & scoring |
| `GET/POST` | `/api/v1/admissions` | `admission:view` / `enrollment:create` | Create admission application or convert to enrollment + tuition invoice |
| `GET/POST` | `/api/v1/programs` | Public GET / `cohort:create` POST | List 10 programs & cohorts or open new budgeted cohort |
| `GET` | `/api/v1/trainers` | `trainer:view` | Directory (with field-level bank/NPWP redaction), credits ledger & fees |
| `POST` | `/api/v1/trainers/actions` | Role-gated | `assign_trainer`, `approve_timesheet`, `reverse_credit`, `generate_fee`, `transition_fee`, `pay_fee`, `allocate_team_pool` |
| `GET/POST` | `/api/v1/cyberlab/sessions` | `cyberlab:*` | Provision isolated lab session (ephemeral token) or emergency shutdown |
| `GET/POST` | `/api/v1/finance` | `finance:*` / `refund:approve` / `settlement:approve` | Pricing sim, P&L sim, idempotent tuition payments, maker-checker refunds, partner settlements |
| `GET/POST` | `/api/v1/graduation` | Public `?verify=` / `graduation:approve` | Public QR certificate verification & graduation certificate issuance |
| `GET/POST` | `/api/v1/governance` | `governance:audit` / `system:configure` | Audit hash-chain verification, feature flag toggle, Human-in-the-Loop AI advisory |
