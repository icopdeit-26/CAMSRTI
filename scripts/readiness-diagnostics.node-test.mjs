import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/app/api/ready/route.ts',import.meta.url),'utf8');
test('readiness failure logs only a fixed phase and retains generic public 503',()=>{
  assert.match(source,/console\.warn\('\[CAMS_READINESS_FAILED\]', phase\)/);
  assert.match(source,/\} catch \{[\s\S]*?NextResponse\.json\(\{ ready: false \}, \{ status: 503/);
  assert.doesNotMatch(source,/console\.(?:warn|error|log)\([^\n]*(?:process\.env|error\.message|DATABASE_URL)/);
});
test('all critical readiness checks have diagnostic phases',()=>{
  for(const p of ['production_profile','hosting_environment','database_connection','runtime_privilege','release_identity','production_direct_rls','production_transcript_proof','production_child_rls','audit_gateway','independent_audit_reader','migration_files','migration_ledger','migration_checksum'])assert.ok(source.includes("'"+p+"'"),p);
});

test('public proof catalog gate is required by both production readiness entry points',()=>{
  const preflight=readFileSync(new URL('./production-activation-preflight.mjs',import.meta.url),'utf8');
  for(const code of [source,preflight]){
    for(const token of ["row_security_active(c.oid)","cams_transcript_proof_tenant","cams_transcript_proof_exact_lookup","cams_transcript_proof_sync","t.tgtype=29","DELETE,TRUNCATE,TRIGGER","NOT f.prosecdef"])assert.ok(code.includes(token),token);
  }
  assert.match(source,/proofRows\[0\]\?\.safe!==true/);
  assert.match(preflight,/check\(proof\?\.safe === true, 'TRANSCRIPT_PROOF'\)/);
});

test('managed readiness fails closed for unsafe COA and incomplete simulation isolation',()=>{
  for(const p of ['simulation_database_binding','coa_least_privilege','simulation_full_rls','simulation_external_flags'])assert.ok(source.includes("'"+p+"'"),p);
  assert.match(source,/assertDedicatedSimulationBinding\(\)/);
  assert.match(source,/has_any_column_privilege\(current_user,'public.chart_of_accounts','INSERT,UPDATE,REFERENCES'\)/);
  assert.match(source,/coaRows\[0\]\?\.safe!==true/);
  assert.match(source,/scoped\[0\]\.total!==scoped\[0\]\.enforced/);
  assert.match(source,/flagRows\[0\]\?\.safe!==true/);
});

test('production preflight and HTTP readiness agree on effective COA least privilege',()=>{
 const preflight=readFileSync(new URL('./production-activation-preflight.mjs',import.meta.url),'utf8');
 for(const code of [source,preflight]){
  assert.ok(code.includes("has_table_privilege(current_user,'public.chart_of_accounts','SELECT')"));
  assert.ok(code.includes("has_table_privilege(current_user,'public.chart_of_accounts','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')"));
  assert.ok(code.includes("has_any_column_privilege(current_user,'public.chart_of_accounts','INSERT,UPDATE,REFERENCES')"));
 }
 assert.ok(preflight.includes("check(coa?.safe === true, 'COA_LEAST_PRIVILEGE')"));
});

test('production readiness and operator preflight require the exact valid 0015 unique index',()=>{
  const preflight=readFileSync(new URL('./production-activation-preflight.mjs',import.meta.url),'utf8');
  const upgrade=readFileSync(new URL('./production-accounting-period-upgrade.mjs',import.meta.url),'utf8');
  const names=['i.indisunique','i.indisvalid','i.indisready','i.indislive',
    "i.indrelid=to_regclass('public.accounting_periods')",
    'i.indnkeyatts=2','i.indnatts=2','i.indpred IS NULL','i.indexprs IS NULL',
    "pg_get_indexdef(i.indexrelid,1,true)='tenant_id'",
    "pg_get_indexdef(i.indexrelid,2,true)='period_code'",
    "i.indexrelid=to_regclass('public.cams_accounting_period_tenant_code_uq')"];
  for(const code of [source,preflight,upgrade])for(const name of names)assert.ok(code.includes(name),name);
  assert.match(source,/phase = 'production_accounting_period_uniqueness'/);
  assert.match(source,/periodIndexRows\.length!==1\|\|periodIndexRows\[0\]\?\.safe!==true/);
  assert.match(preflight,/check\(periodIndex\?\.safe === true, 'ACCOUNTING_PERIOD_UNIQUENESS'\)/);
  assert.match(preflight,/expectedCodes = new Set\(\[[^\n]*'ACCOUNTING_PERIOD_UNIQUENESS'/);
});
