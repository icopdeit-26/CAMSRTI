# Architecture & Product Blueprint

## System Positioning

RTI CyberAcademy (`RTI CAMS`) is an independent, national-scale Cybersecurity Academy Management Ecosystem owned by **RTI Institute**. It integrates:
- Academy & Student Information Management (`M10`–`M13`)
- Partner & Regional Office Management (`M02`–`M04`)
- CRM, Sales, Marketing & Admissions (`M05`–`M09`)
- Trainer Master, Assignment, Credits, Mandays & Compensation (`M14`–`M18`)
- Digital Learning & Isolated Cyber Range Control Plane (`M19`–`M23`)
- Pricing, Billing, Class P&L, Partner Settlement & Subledger Accounting (`M24`–`M28`)
- Graduation, RTI Certificate Registry, Career & Alumni (`M29`–`M31`)
- Quality Assurance, Reporting, Human-in-the-Loop AI & System Administration (`M32`–`M35`)

## Layer Boundaries (`src/`)

1. **Presentation Layer (`src/app/`, `src/components/`):** Public SEO pages, role-filtered 12-portal navigation shell (`PortalShell.tsx`), and interactive operational workspaces (`PortalWorkspace.tsx`). Zero financial math or auth trust decisions live in React components.
2. **API Layer (`src/app/api/v1/`):** Versioned REST endpoints with Zod validation, sliding-window rate limiting, correlation IDs, structured error codes, and server-side RBAC/MFA/tenant checks.
3. **Domain Engines (`src/engines/`):** Pure calculation modules (`trainer-engine.ts`, `finance-engine.ts`) + transactional services (`trainer-service.ts`, `operations-service.ts`, `enterprise-workflows.ts`).
4. **Security & Governance (`src/lib/security/`):** Auth (`auth.ts`), RBAC & SoD (`rbac.ts`), SHA-256 hash-chained audit logs (`audit.ts`), and PII-redacting logger (`logger.ts`).
5. **Data Layer (`src/db/`):** 61 normalized PostgreSQL tables across 7 schema modules (`src/db/schema/`), supporting both `pg` Pool and embedded PostgreSQL (`@electric-sql/pglite`).

## Independence from TrainLive

RTI CyberAcademy runs with its own repository, database schema, RBAC, and deployment pipeline. TrainLive and external ecosystem integrations (RTICore Finance, Hosted Payment Gateway, WhatsApp Business API) are isolated behind feature flags (`FEATURE_TRAINLIVE_INTEGRATION`, `FEATURE_RTICORE_FINANCE_SYNC`, etc.) and the `integration_outbox` table.
