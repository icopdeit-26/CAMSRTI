# Staging operations (not production sign-off)
Run from repository root on authorized Hostinger VPS. Configure strong secrets and PostgreSQL. Run migrations with the release tooling before starting the app; readiness must not mutate DB. Check health and readiness. 
Backup: set BACKUP_DIR to a protected encrypted filesystem and run bash ops/backup-postgres.sh. Schedule hourly only after validating disk capacity, encrypted off-host transfer, retention and alerting. Restore only into a disposable isolated database first; verify checksum and pg_restore, then application smoke tests. Never restore over production without explicit approval.
External feature activation is blocked in governance pending adapter credentials and release evidence. No production integration traffic.
Remaining: distributed rate limiter, tenant security regression, production-equivalent CI, automated backup scheduling/off-host transfer and actual restore drill, performance and independent penetration tests.
