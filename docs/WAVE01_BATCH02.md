# Wave 01 batch 02
Verified baseline 3af85213: runs 45859294209 and 45859287087 success.
Financial payment, journal and refund mutations use transaction-scoped serialization and rollback. The coarse global financial lock is deliberate until per-resource lock ordering is certified. Existing refund workflow still treats a partial refund as terminal; separate partial-refund lifecycle and persisted maker-checker request are outstanding. Trainer payments, budget, settlement and period-close concurrency remain open.
RLS candidate for invoices/payments and transaction-local context helper added, not applied or wired to runtime. Requires isolated PostgreSQL 16, non-owner NOBYPASSRLS application role, endpoint conversion, HQ read policy and cross-tenant tests. Do not activate prematurely.
UAT IDs remain NOT RUN; candidate mappings below are not evidence. Full 525 exact assertions pending.
