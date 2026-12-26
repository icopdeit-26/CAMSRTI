// Read-only operator preflight. Never print connection URLs, credentials or raw exceptions.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export function validateInputs(env, version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number);
  if (major !== 22 || minor < 12) throw new Error('NODE_VERSION');
  if (env.NODE_ENV !== 'production' || env.CAMS_HOSTING_PROFILE !== 'hostinger-business' || env.CAMS_DEPLOYMENT_STAGE !== 'production') throw new Error('PRODUCTION_PROFILE');
  if (env.APP_URL !== 'https://cams.rtiinstitute.id' || env.APP_DOMAIN !== 'cams.rtiinstitute.id') throw new Error('PRODUCTION_ORIGIN');
  if (!/^[a-f0-9]{40}$/.test(env.CAMS_EXPECTED_RELEASE_SHA ?? '')) throw new Error('EXPECTED_RELEASE_SHA');
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new Error('TLS_DISABLED');
  function parse(raw) {
    let u;
    try { u = new URL(raw); } catch { throw new Error('DATABASE_URL_INVALID'); }
    if (!['postgresql:', 'postgres:'].includes(u.protocol) || !u.username || !u.password || u.pathname !== '/camsrti' ||
      !/^ep-shiny-star-bi436oxo(?:-pooler)?\.c-5\.ap-southeast-1\.aws\.neon\.tech$/.test(u.hostname) ||
      u.hash || (u.port && u.port !== '5432') || u.searchParams.getAll('sslmode').length !== 1 ||
      u.searchParams.get('sslmode') !== 'verify-full' ||
      [...u.searchParams.keys()].some(k => !['sslmode','channel_binding'].includes(k))) throw new Error('DATABASE_IDENTITY_OR_TLS');
    const cb = u.searchParams.getAll('channel_binding');
    if (cb.length > 1 || cb.some(v => !['require','prefer'].includes(v))) throw new Error('CHANNEL_BINDING');
    return u;
  }
  const runtime = parse(env.DATABASE_URL);
  const reader = parse(env.CAMS_AUDIT_READER_DATABASE_URL);
  if (reader.username !== 'cams_audit_reader' || runtime.username !== 'cams_runtime' ||
      runtime.hostname !== reader.hostname || runtime.port !== reader.port ||
      ['cams_migrator','cams_audit_gateway'].includes(runtime.username)) throw new Error('IDENTITY_SEPARATION');
  return { runtime, reader };
}

export async function withReadOnly(Client, url, fn) {
  const client = new Client({ connectionString: url.toString(), connectionTimeoutMillis: 10000, statement_timeout: 15000 });
  try {
    await client.connect();
    await client.query('BEGIN READ ONLY');
    return await fn(client);
  } finally {
    try { await client.query('ROLLBACK'); } catch { /* connection may not have opened */ }
    await client.end();
  }
}
function check(condition, name) { if (!condition) throw new Error(name); console.log('PASS ' + name); }
const expectedCodes = new Set(['NODE_VERSION','PRODUCTION_PROFILE','PRODUCTION_ORIGIN','EXPECTED_RELEASE_SHA','TLS_DISABLED','DATABASE_URL_INVALID','DATABASE_IDENTITY_OR_TLS','CHANNEL_BINDING','IDENTITY_SEPARATION','RUNTIME_IDENTITY','RUNTIME_LEAST_PRIVILEGE','COA_LEAST_PRIVILEGE','MIGRATION_MANIFEST','DIRECT_RLS','TRANSCRIPT_PROOF','ACCOUNTING_PERIOD_UNIQUENESS','CHILD_RLS','AUDIT_GATEWAY','AUDIT_READER','PUBLIC_RELEASE','HTTP_READINESS']);

export async function run(env = process.env) {
  const { runtime, reader } = validateInputs(env);
  console.log('PASS PRODUCTION_CONFIGURATION');
  const { default: pg } = await import('pg');
  await withReadOnly(pg.Client, runtime, async db => {
    const { rows: [identity] } = await db.query("SELECT current_user AS role,current_database() AS db,(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls");
    check(identity?.role === decodeURIComponent(runtime.username) && identity.db === 'camsrti' && identity.tls === true, 'RUNTIME_IDENTITY');
    const { rows: [priv] } = await db.query(`SELECT NOT (r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR has_schema_privilege(current_user,'public','CREATE')
      OR has_table_privilege(current_user,'public._rti_schema_migrations','INSERT,UPDATE,DELETE,TRUNCATE')
      OR has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE')
      OR EXISTS(SELECT 1 FROM unnest(ARRAY['roles','permissions','role_permissions']) AS catalog(name) WHERE has_table_privilege(current_user,'public.'||name,'INSERT,UPDATE,DELETE,TRUNCATE'))
      OR has_table_privilege(current_user,'public.feature_flags','INSERT,DELETE,TRUNCATE')
      OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','S') AND pg_has_role(current_user,c.relowner,'MEMBER'))) AS safe FROM pg_roles r WHERE r.rolname=current_user`);
    check(priv?.safe === true, 'RUNTIME_LEAST_PRIVILEGE');
    const {rows:[coa]}=await db.query("SELECT has_table_privilege(current_user,'public.chart_of_accounts','SELECT') AND NOT has_table_privilege(current_user,'public.chart_of_accounts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AND NOT has_any_column_privilege(current_user,'public.chart_of_accounts','INSERT,UPDATE,REFERENCES') AS safe");
    check(coa?.safe === true, 'COA_LEAST_PRIVILEGE');
    const files = readdirSync('drizzle').filter(f => f.endsWith('.sql'));
    const { rows: ledger } = await db.query('SELECT filename,checksum FROM public._rti_schema_migrations');
    const map = new Map(ledger.map(r => [r.filename,r.checksum]));
    check(files.length > 0 && ledger.length === files.length && map.size === files.length && files.every(f => map.get(f) === createHash('sha256').update(readFileSync(resolve('drizzle',f))).digest('hex')), 'MIGRATION_MANIFEST');
    const { rows: [coverage] } = await db.query(`SELECT count(*)::int AS total,count(*) FILTER(WHERE c.relrowsecurity AND c.relforcerowsecurity AND EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid))::int AS enforced FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname='tenant_id' AND NOT a.attisdropped WHERE n.nspname='public' AND c.relkind IN ('r','p')`);
    check(coverage?.total >= 54 && coverage.total === coverage.enforced, 'DIRECT_RLS');
    const { rows: [proof] } = await db.query(`SELECT COALESCE((
 SELECT c.relrowsecurity AND c.relforcerowsecurity AND row_security_active(c.oid)
 AND has_table_privilege(current_user,c.oid,'SELECT')
 AND has_table_privilege(current_user,c.oid,'INSERT')
 AND has_table_privilege(current_user,c.oid,'UPDATE')
 AND NOT has_table_privilege(current_user,c.oid,'DELETE,TRUNCATE,TRIGGER')
 AND (SELECT count(*) FROM pg_policy p WHERE p.polrelid=c.oid)=2
 AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polname='cams_transcript_proof_tenant' AND p.polcmd='*' AND p.polpermissive AND p.polroles=ARRAY[0::oid] AND p.polqual IS NOT NULL AND p.polwithcheck IS NOT NULL)
 AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polname='cams_transcript_proof_exact_lookup' AND p.polcmd='r' AND p.polpermissive AND p.polroles=ARRAY[0::oid] AND p.polqual IS NOT NULL)
 AND EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_proc f ON f.oid=t.tgfoid WHERE t.tgrelid=to_regclass('public.lms_transcripts') AND t.tgname='cams_transcript_proof_sync' AND NOT t.tgisinternal AND t.tgenabled IN ('O','A') AND t.tgtype=29 AND f.oid=to_regprocedure('public.cams_sync_transcript_proof()') AND NOT f.prosecdef)
 FROM pg_class c WHERE c.oid=to_regclass('public.lms_transcript_public_proofs')
),false) AS safe`);
    check(proof?.safe === true, 'TRANSCRIPT_PROOF');
    const { rows: [periodIndex] } = await db.query(`SELECT COALESCE((
 SELECT i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
 AND i.indrelid=to_regclass('public.accounting_periods')
 AND i.indnkeyatts=2 AND i.indnatts=2 AND i.indpred IS NULL AND i.indexprs IS NULL
 AND pg_get_indexdef(i.indexrelid,1,true)='tenant_id'
 AND pg_get_indexdef(i.indexrelid,2,true)='period_code'
 FROM pg_index i WHERE i.indexrelid=to_regclass('public.cams_accounting_period_tenant_code_uq')),false) AS safe`);
    check(periodIndex?.safe === true, 'ACCOUNTING_PERIOD_UNIQUENESS');
    const { rows: child } = await db.query(`SELECT c.relname,c.relrowsecurity AND c.relforcerowsecurity AND EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid) AS enforced FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('journal_lines','learning_releases')`);
    check(child.length === 2 && child.every(r => r.enforced === true), 'CHILD_RLS');
    const { rows: [gateway] } = await db.query(`SELECT has_schema_privilege(current_user,'cams_audit_private','USAGE') AND has_function_privilege(current_user,'cams_audit_private.chain_head()','EXECUTE') AND has_function_privilege(current_user,'cams_audit_private.append_event(jsonb)','EXECUTE') AS safe`);
    check(gateway?.safe === true, 'AUDIT_GATEWAY');
  });
  await withReadOnly(pg.Client, reader, async db => {
    const { rows: [result] } = await db.query(`SELECT current_user='cams_audit_reader' AND current_database()='camsrti' AND (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AND NOT (r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication) AND NOT has_schema_privilege(current_user,'public','CREATE') AND NOT pg_has_role(current_user,'cams_audit_gateway','MEMBER') AND NOT has_table_privilege(current_user,'public.audit_events','INSERT,UPDATE,DELETE,TRUNCATE') AND has_table_privilege(current_user,'public.audit_events','SELECT') AND NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND (pg_has_role(current_user,c.relowner,'MEMBER') OR (c.relname<>'audit_events' AND has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')))) AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='audit_events' AND policyname='cams_audit_reader_global' AND cmd='SELECT' AND roles=ARRAY['cams_audit_reader'::name] AND qual='true') AS safe FROM pg_roles r WHERE r.rolname=current_user`);
    check(result?.safe === true,'AUDIT_READER');
  });
  const response = await fetch('https://cams.rtiinstitute.id/api/ready',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  check(response.ok,'HTTP_READINESS');
  const result = await response.json();
  check(result.ready === true && result.commit === env.CAMS_EXPECTED_RELEASE_SHA,'PUBLIC_RELEASE');
  console.log('PASS technical preflight; authenticated MFA, business UAT and recovery certification still required.');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch(error => {
    console.error('FAIL ' + (expectedCodes.has(error?.message) ? error.message : 'CONNECTION_OR_QUERY_FAILED'));
    process.exitCode = 1;
  });
}
