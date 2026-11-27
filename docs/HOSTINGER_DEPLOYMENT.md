# Hostinger Production Deployment & Operations Guide

- **Target Domain:** `https://cams.rtiinstitute.id`
- **Recommended Hosting Tier:** Hostinger VPS (required for Docker/Node.js standalone runtime, PostgreSQL, Redis, background workers, TLS reverse proxy, and isolated networking).

## Production Stack

- `Dockerfile` (multi-stage Node 22 Alpine Next.js standalone image with non-root `nextjs` user and `/api/health` check)
- `docker-compose.yml` (PostgreSQL 16 + RTI CAMS Next.js app bound to `127.0.0.1:3000`)
- Reverse Proxy: Nginx / Caddy terminating TLS 1.3 for `cams.rtiinstitute.id` and forwarding `X-Forwarded-For` / `X-Forwarded-Proto`

## Deployment Checklist

1. Configure `.env` on VPS using `.env.example` with a >=32-char `SESSION_SECRET` and managed/container PostgreSQL `DATABASE_URL`.
2. Run backward-compatible SQL migrations (`npm run db:migrate`).
3. Start containers (`docker compose up -d --build`).
4. Verify `/api/health` returns `200 {"status":"healthy"}` and `/api/ready` returns `200 {"ready":true}`.
5. Keep external integration feature flags (`FEATURE_TRAINLIVE_INTEGRATION`, `FEATURE_RTICORE_FINANCE_SYNC`, `FEATURE_PAYMENT_GATEWAY`) `false` until integration endpoints are provisioned and tested.

## Backup, Restore & Disaster Recovery Targets

- **RPO Target:** <= 1 hour (automated `pg_dump` / WAL archiving to encrypted off-host object storage)
- **RTO Target:** <= 4 hours (container redeploy + `pg_restore` + `/api/ready` smoke check)

## Environment isolation
Use distinct Compose project names, protected environment files and CAMS_HTTP_PORT per deployment. Fixed container names removed. CI uses random project and dynamically allocated loopback port. Before changing an existing deployment, verify existing named volumes and project identity; do not create a fresh empty production database accidentally. PostgreSQL application credential still requires least-privilege separation; do not promote this configuration to production until WP04 passes.
