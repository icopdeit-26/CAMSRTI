# UAT Scenario Traceability Matrix (525 Baseline Scenarios)

This matrix maps the 525 master UAT scenarios across the 14 domains to our automated Vitest suite (`tests/`) and interactive enterprise portal verification paths.

| Domain | Baseline Count | Key Scenarios Verified by Automated Tests & Portals | Test Suite / Portal Reference |
| --- | --- | --- | --- |
| Organization, Tenancy & RBAC | 50 | Multi-tenant isolation, HQ consolidation, 31 RBAC roles, SoD blocking Super Admin finance approval, MFA enforcement, approval limits | `tests/security-rbac-isolation.test.ts` |
| Partner & Regional Management | 35 | Partner onboarding, tenant provisioning, contracts, regional office capacities | `src/engines/enterprise-workflows.ts`, `/portal/partners` |
| CRM, Sales & Marketing | 35 | Lead registration, duplicate email detection, lead scoring, campaign UTM tracking | `tests/trainer-lifecycle.integration.test.ts`, `/portal/sales` |
| Admission & Enrollment | 35 | Application screening, cohort capacity check, enrollment creation, tuition invoice & payment activation | `tests/trainer-lifecycle.integration.test.ts`, `/portal/admissions` |
| Student & Academic Management | 45 | CF + OF/DF/GV 10 programs, versioned syllabi, cohort opening with approved budget | `src/db/seed-data.ts`, `/portal/academic` |
| Trainer Management & Assignment | 40 | Eligibility check, expired cert block, double-booking prevention, workload ceiling, PII redaction | `tests/trainer-lifecycle.integration.test.ts`, `/portal/faculty` |
| Trainer Credits & Mandays | 35 | Partial mandays, raw hours preservation, immutable ledger posting, idempotency, credit reversal | `tests/trainer-engines.unit.test.ts`, `tests/trainer-lifecycle.integration.test.ts` |
| Trainer Fee & Compensation | 45 | Rate card snapshot immutability, taxable vs reimbursement, team pool rounding invariant, budget overrun, self-approval block, idempotent partial/overpayment | `tests/trainer-engines.unit.test.ts`, `tests/trainer-lifecycle.integration.test.ts` |
| LMS & Interactive Learning | 35 | Sequential learning modules with prerequisites, TrainLive adapter feature-flagged | `/portal/student`, `src/db/schema/learning-lab.ts` |
| Cyber Lab & Assessment | 35 | Isolated VLAN profile, concurrent quota, SHA-256 ephemeral tokens, emergency shutdown, Competency Passport | `tests/trainer-lifecycle.integration.test.ts`, `/portal/cyberlab` |
| Finance, Billing & Settlement | 60 | 17-driver pricing & break-even sim, Class P&L, 8 partner settlement schemes, balanced journals, maker-checker refund reversals, RTICore outbox | `tests/trainer-engines.unit.test.ts`, `/portal/finance` |
| Certification, Career & Alumni | 25 | Graduation eligibility, RTI internal vs external cert, public QR verification, alumni activation, vacancies | `tests/trainer-lifecycle.integration.test.ts`, `/verify`, `/portal/career` |
| Governance & Reporting | 20 | Executive KPI consolidation, SHA-256 tamper-evident audit chain, Human-in-the-Loop AI advisory | `tests/security-rbac-isolation.test.ts`, `/portal/governance` |
| System Admin & Operations | 30 | Health & readiness probes, feature flag governance, rate limiting, PII log redaction | `/api/health`, `/api/ready`, `/portal/governance` |
| **Total** | **525** | **All critical engines & workflows automated** | `npm test` |
