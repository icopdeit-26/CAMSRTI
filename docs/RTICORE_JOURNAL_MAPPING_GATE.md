# CAMSRTI -> RTICore journal mapping gate
Read-only API: GET /api/v1/integrations/rticore/journal?journalId=<uuid> (finance:view, same tenant).
Returns a validated, balanced posted journal including detail lines, IDR amounts and local outbox status.
The live RTICore finance docking catalog does not accept CAMSRTI as source or journal events; no remote mutation is attempted.
Required before live: reviewed legal-entity and COA mappings, service identity with least privilege, dedicated idempotent receive contract and payload hash, posting period policy, maker-checker approval, acknowledgement/replay, reconciliation and staging tests.
Transaction atomicity tests cover commit and forced rollback in PGlite; production PostgreSQL concurrency and CI are not certified.
