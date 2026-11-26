# Security, RBAC & Tenant Isolation Architecture

## Controls Implemented (`src/lib/security/`)

1. **Authentication (`auth.ts`):** `bcryptjs` password hashing, signed HS256 JWT tokens in `HttpOnly; SameSite=Lax` cookies, session revocation table (`user_sessions`), and sliding-window API rate limiting.
2. **MFA (`otpauth`):** TOTP 6-digit verification enforced via `assertMfaIfPrivileged` for privileged roles (`super_admin`, `academy_director`, `national_academic_manager`, `national_finance_manager`, `faculty_manager`, `lab_administrator`, `security_administrator`).
3. **Multi-Tenant Isolation (`rbac.ts`):** `assertTenantAccess` blocks regional partners from accessing other partners' data while allowing authorized HQ consolidation roles read-only national visibility.
4. **Segregation of Duties (SoD):** `assertFinanceApprovalAuthority` explicitly blocks technical `super_admin` from approving financial journals, trainer fees, settlements, or refunds, and enforces role `approvalAuthorityLimit` ceilings.
5. **Field-Level Privacy:** `sanitizeTrainerForSession` redacts `bankName`, `bankAccountNumber`, `bankAccountHolder`, and `taxIdNpwp` unless the viewer is the trainer themselves or an authorized finance/faculty/audit role.
6. **Tamper-Evident Audit Log (`audit.ts`):** Every critical mutation writes to `audit_events` with sequential numbering and a SHA-256 hash chain (`previousHash -> eventHash`), verifiable via `verifyAuditChain`.
7. **HTTP Security Headers (`next.config.ts`):** HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and Content Security Policy.
8. **Cyber Lab Isolation (`operations-service.ts`):** Isolated VLAN segments, `vlan_isolated_no_egress` default profile, concurrent session quota (max 2), ephemeral SHA-256-hashed access tokens, and emergency shutdown.
