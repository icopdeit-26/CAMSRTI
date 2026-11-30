import assert from 'node:assert/strict';

const noOwnership = `
NOT EXISTS (
  SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind IN ('r','p','S')
    AND pg_has_role(current_user,c.relowner,'MEMBER')
)`;
const runtimeScope = `
NOT has_schema_privilege(current_user,'public','CREATE')
AND NOT pg_has_role(current_user,'cams_audit_gateway','MEMBER')
AND ${noOwnership}
AND has_table_privilege(current_user,'public._rti_schema_migrations','SELECT')
AND NOT has_table_privilege(current_user,'public._rti_schema_migrations','INSERT,UPDATE,DELETE,TRUNCATE')
AND NOT has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE')
AND NOT has_table_privilege(current_user,'public.feature_flags','INSERT,DELETE,TRUNCATE')
AND NOT EXISTS (
  SELECT 1 FROM unnest(ARRAY['roles','permissions','role_permissions']) AS catalog(name)
  WHERE has_table_privilege(current_user,'public.'||name,'INSERT,UPDATE,DELETE,TRUNCATE')
)
AND has_function_privilege(current_user,'cams_audit_private.chain_head()','EXECUTE')
AND has_function_privilege(current_user,'cams_audit_private.append_event(jsonb)','EXECUTE')
`;
const readerScope = `
NOT has_schema_privilege(current_user,'public','CREATE')
AND NOT pg_has_role(current_user,'cams_audit_gateway','MEMBER')
AND ${noOwnership}
AND has_table_privilege(current_user,'public.audit_events','SELECT')
AND NOT has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE')
AND NOT EXISTS (
  SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind IN ('r','p')
    AND c.relname<>'audit_events'
    AND has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
)
AND EXISTS (
  SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='audit_events'
    AND policyname='cams_audit_reader_global' AND cmd='SELECT'
    AND roles=ARRAY['cams_audit_reader'::name] AND qual='true'
)
`;

// Inspect effective grants, including inherited grants and ownership. Flags on
// pg_roles alone do not establish separation from the migrator or audit gateway.
// The caller separately verifies the expected login identity and TLS socket.
export async function assertStagingDatabasePrivileges(client,purpose) {
  assert.ok(purpose==='runtime'||purpose==='reader','Unknown database privilege purpose');
  const scope=purpose==='runtime'?runtimeScope:readerScope;
  const {rows}=await client.query(`
    SELECT r.rolcanlogin
      AND NOT (r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication)
      AND (${scope}) AS safe
    FROM pg_roles r WHERE r.rolname=current_user
  `);
  assert.ok(rows.length===1&&rows[0]?.safe===true,'Staging database effective privilege separation required');
}
