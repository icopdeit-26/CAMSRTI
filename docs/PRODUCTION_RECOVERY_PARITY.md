# Production recovery parity evidence — P0 / #101, #103

This is an **additional read-only recovery gate**, not an automated backup, restore, migration, or production authorization. Follow `PRODUCTION_DATABASE_ACTIVATION.md` and the exact reviewed release's native operator scripts. Use PostgreSQL 16, the actual verified production endpoint, and a separately isolated restore of a fresh independent encrypted backup.

## Why this gate exists

The 2026-12-24 read-only comparison of the production 17-ledger baseline and its historical pre-0014 recovery copy detected a relation ACL difference: the historical copy permits runtime writes to the chart of accounts that current production denies. The historical copies are not equivalent production backups. Keep them unchanged as historical evidence. A restore must not silently widen least privilege.

## Operator evidence

1. Use a protected operator workstation, separate direct identities, verified TLS, and an approved maintenance/change reference. Verify the source independently against the actual production runtime binding. Do not put credentials in chat, screenshots, command arguments, CI, or the repository.
2. Create and retain a fresh **independent encrypted** backup outside production/provider storage; record its encrypted artifact checksum, restore point, exact release and approved secure location in the protected evidence register. Validate the encryption key's recovery path. Preserve existing provider branches and snapshots.
3. In a separate isolated PostgreSQL 16 target, restore the backup with reviewed role/ownership mapping and no application traffic. Do not run this procedure against the existing production endpoint as a restore destination. Capture restoration exit status, table/data verification, migration ledger/checksum parity, sequence state, role memberships and explicit security control tests. An independently reviewed backup and full restore are still mandatory.
4. From the approved exact checkout, execute `scripts/production-recovery-parity.sql` on the quiescent source at the matching restore point and on the isolated restored target using protected local connection configuration and equivalent catalog visibility. Example, with preconfigured PostgreSQL service aliases **containing no secrets on the command line** and credentials provided securely by the operator:

```sh
umask 077
PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=60000' \
  PGSERVICE=cams_recovery_source psql -X -qAt -v ON_ERROR_STOP=1 \
  -f scripts/production-recovery-parity.sql > source-parity.txt
PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=60000' \
  PGSERVICE=cams_recovery_isolated psql -X -qAt -v ON_ERROR_STOP=1 \
  -f scripts/production-recovery-parity.sql > isolated-parity.txt
diff -u source-parity.txt isolated-parity.txt
```

Only proceed after both queries exit successfully, each output contains exactly 17 expected categories (including zero-count categories), and the independent reviewer evaluates any difference. Do not treat a failed or empty query as a match. All unexplained disparities are NO-GO. Keep parity output in protected evidence storage, not public logs.

## Scope and limitations

The query reports deterministic SHA-256 fingerprints of catalog metadata for public relations, columns, constraints, indexes, RLS policies, triggers, functions, views, sequence definitions, database/schema/default/relation/column/function ACLs, and CAMS role flags and memberships. It normalizes ACL elements by privilege and role name instead of depending on OID ordering. It emits counts/digests, not table contents, function text, usernames of individual application users, or credential values.

This query does **not** verify table row content, sequence current values, every dependency/extension/cluster setting, effective permission paths outside the inspected catalogs, data freshness, restore completeness, identity binding, encrypted artifact access, or business UAT. Equal metadata digests alone do not certify restoration. Match the same PostgreSQL major version and catalog visibility; independently review any expected role mapping or managed-provider differences, and explicitly verify runtime COA SELECT-only permissions, RLS enforcement, ledger integrity and restored data. Do not weaken permissions to manufacture a match.

## Observed validation

Read-only execution on the production target and historical pre-0014 recovery copy, both 17-ledger baseline, returned 17 categories each. 16 matched; only relation ACL differed, consistent with the documented COA least-privilege finding in #103. This trial is not a new backup or restoration. Production mutations: none.
