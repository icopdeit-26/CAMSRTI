# Known Limitations, External Blockers & Verification Boundary

1. **GitHub Remote Repository (`https://github.com/serayamg/RTICyberAcademy`):**
   - Verified via `git ls-remote`: the remote repository returned `Repository not found` and `gh` CLI is not installed in the current workstation environment.
   - Local Git repository was initialized on branch `main`; pushing requires creating the GitHub repository and configuring credentials.
2. **External PostgreSQL Server / Docker / Hostinger VPS:**
   - Local workstation does not have Docker or a standalone PostgreSQL service installed (`psql` / `docker` absent).
   - The application therefore supports both production `pg` Pool (`postgresql://...`) and zero-dependency embedded PostgreSQL (`pglite://...` via `@electric-sql/pglite`), and all SQL migrations (`drizzle/0000_initial_enterprise_schema.sql`) and integration tests run against real PostgreSQL semantics.
3. **External Ecosystem Integrations (Feature-Flagged Off by Default):**
   - `FEATURE_TRAINLIVE_INTEGRATION=false`
   - `FEATURE_RTICORE_FINANCE_SYNC=false` (journals enqueue reliably into `integration_outbox` with `disabled_by_flag` status until endpoint & credentials are configured)
   - `FEATURE_PAYMENT_GATEWAY=false`
   - `FEATURE_WHATSAPP_BUSINESS_API=false`
   - `FEATURE_CYBER_LAB_REMOTE_PROVISIONER=false` (control plane records isolated VLAN metadata, quotas, and SHA-256 ephemeral tokens; hypervisor driver hook awaits Cyber Range host credentials)
4. **Load Testing & Independent Penetration Testing:**
   - Performance targets (2,000 concurrent users, p95 <= 500 ms) and independent DAST/penetration testing are not claimed as verified until executed against the provisioned Hostinger VPS staging environment.
