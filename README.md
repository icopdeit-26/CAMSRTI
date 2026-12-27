# RTI CyberAcademy (RTI CAMS)

**Enterprise Cybersecurity Academy Management, Learning, Partnership, Trainer & Financial Ecosystem**

- **System Owner:** RTI Institute (National Headquarters)
- **Target Production Domain:** `https://cams.rtiinstitute.id`
- **Architecture:** Modular Monolith · Multi-Tenant · Multi-Regional · Multi-Partner · Multi-Portal (12 Portals, 35 Enterprise Modules, 25 Core Engines)
- **Independence:** Standalone greenfield application with independent repository, PostgreSQL schema, RBAC, and release lifecycle (zero modification to TrainLive).

## Technology Stack

- **Frontend / App Router:** Next.js 16 (TypeScript strict mode), React 19, Tailwind CSS v4
- **Database:** PostgreSQL (`pg` driver for production; embedded PostgreSQL via `@electric-sql/pglite` for local dev & zero-dependency CI testing), Drizzle ORM + versioned SQL migrations (`drizzle/0000_initial_enterprise_schema.sql`)
- **Financial Precision:** `decimal.js` (zero IEEE-754 floating-point arithmetic in fee, credit, pricing, or journal calculations)
- **Security & Auth:** JWT (`jose`) HTTP-only sessions, `bcryptjs` password hashing, TOTP MFA (`otpauth`), SHA-256 tamper-evident audit log hash chain, RBAC + Tenant Isolation + Segregation of Duties
- **Testing:** Vitest + `fast-check` property-based tests

## Quick Start (Local Development)

```bash
cp .env.example .env.local
npm install
npm run db:migrate
npm run db:seed
npm run db:verify
npm run dev
```

Open `http://localhost:3000` for the public website or `http://localhost:3000/login` for the 12 Enterprise Portals.

## Verification & Quality Gates

```bash
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint
npm test            # Unit, Property-Based, Security/RBAC, & PostgreSQL Integration Tests
npm run build       # Production Next.js standalone build
```

## Production (Hostinger Business Web Hosting)

Use the managed Next.js Node 22 app and external PostgreSQL with verified TLS, not the Docker Compose production stack. See [managed deployment runbook](docs/HOSTINGER_DEPLOYMENT.md). Docker remains a CI reference environment. Do not enable automatic production deployment before protected main acceptance.
