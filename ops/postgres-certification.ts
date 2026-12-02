import { readFile, mkdtemp, copyFile, readdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pool } from 'pg';
import {certifyTenantPolicyInventory} from './tenant-rls-certification';
import {certifyPublicTranscriptProof} from './transcript-proof-certification';
import {withTenantTransaction} from '../src/db/tenant-context';
import {sql} from 'drizzle-orm';
import assert from 'node:assert/strict';
import { createDatabase, runSqlMigrations } from '../src/db/client';
import { bootstrapProduction } from '../src/db/production-bootstrap';
import { generateTotpSecret, generateCurrentTotpCode, verifyPassword } from '../src/lib/security/auth';
import { seedEnterpriseDatabase } from '../src/db/seed-data';
import { consumeSharedLimit } from '../src/lib/security/shared-rate-limit';
import { recordAuditEvent, verifyAuditChain } from '../src/lib/security/audit';
import {changeMfaWithIndependentApproval} from '../src/db/mfa-lifecycle';
async function main() {
  const url = process.env.CAMS_PG_TEST_URL;
  if (!url || process.env.CI !== 'true' || new URL(url).pathname !== '/cams_ci' || !['localhost','127.0.0.1'].includes(new URL(url).hostname)) throw new Error('Dedicated disposable CI database required');
  const db = createDatabase(url);
  const pool = new Pool({connectionString:url,max:4});
  try {
    await runSqlMigrations(db);
    assert.equal((await runSqlMigrations(db)).length,0);

    // Execute the versioned CP-04F candidate on disposable CI only, and prove
    // the unconditional rollback restores the complete policy/flag inventory.
    const rehearsal = await pool.connect();
    try {
      const identity = await rehearsal.query("SELECT current_database() AS name");
      assert.equal(identity.rows[0].name, 'cams_ci');
      assert.equal(process.env.CI, 'true');
      const snapshot = async () => ({
        flags: (await rehearsal.query("SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname")).rows,
        policies: (await rehearsal.query("SELECT * FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname")).rows,
        ledger: (await rehearsal.query("SELECT filename,checksum FROM public._rti_schema_migrations ORDER BY filename")).rows,
      });
      const before = await snapshot();
      // Clean migration replay does not include the manually deployed Neon baseline.
      // Certify the candidate's exact delta here; the 11-to-56 transition is
      // separately certified on an isolated clone of the live baseline.
      const baselineForce = before.flags.filter(row => row.relforcerowsecurity).length;
      assert.equal(baselineForce, 1, 'clean CI baseline must include only the new proof registry');
      assert.deepEqual(before.flags.filter(row=>row.relforcerowsecurity).map(row=>row.relname), ['lms_transcript_public_proofs']);
      assert.deepEqual(before.policies.filter(row=>row.tablename==='lms_transcript_public_proofs').map(row=>[row.policyname,row.cmd]), [['cams_transcript_proof_exact_lookup','SELECT'],['cams_transcript_proof_tenant','ALL']]);
      const statements = (await readFile('ops/cp04-expanded-rls-rehearsal.sql','utf8'))
        .split('\n').filter(line => !line.trim().startsWith('--')).join('\n')
        .split(';').map(statement => statement.trim()).filter(Boolean);
      assert.equal(statements[0], 'BEGIN');
      assert.equal(statements.at(-1), 'ROLLBACK');
      assert.equal(statements.filter(statement => statement.startsWith('CREATE POLICY ')).length,45);
      assert.ok(statements.slice(1,-1).every(statement => /^(SET LOCAL |ALTER TABLE public\.|CREATE POLICY |SELECT count\(\*\) AS )/.test(statement)), 'Unexpected rehearsal statement');
      const targets = statements.filter(statement => statement.startsWith('CREATE POLICY ')).map(statement => {
        const match = /^CREATE POLICY ([a-z_0-9]+) ON public\.([a-z_]+)\s/.exec(statement);
        assert.ok(match, 'Unexpected policy declaration');
        return { policy: match[1]!, table: match[2]! };
      });
      assert.equal(new Set(targets.map(target => target.table)).size, 45);
      for (const target of targets) {
        assert.ok(before.flags.some(row => row.relname === target.table && !row.relforcerowsecurity));
        assert.ok(!before.policies.some(row => row.tablename === target.table && row.policyname === target.policy));
      }
      const results = [];
      for (const statement of statements.slice(0,-1)) results.push(await rehearsal.query(statement));
      assert.equal(Number(results.at(-2)?.rows[0]?.force_rls_tables), baselineForce + 45);
      assert.equal(Number(results.at(-1)?.rows[0]?.policies), before.policies.length + 45);
      const during = await snapshot();
      for (const target of targets) {
        assert.ok(during.flags.some(row => row.relname === target.table && row.relrowsecurity && row.relforcerowsecurity));
        assert.ok(during.policies.some(row => row.tablename === target.table && row.policyname === target.policy && row.cmd === 'ALL' && row.qual && row.with_check));
      }
      assert.deepEqual(during.ledger, before.ledger);
      await rehearsal.query(statements.at(-1)!);
      assert.deepEqual(await snapshot(), before);
      console.log('PASS CP-04F clean CI baseline: 45 additional FORCE RLS tables, 45 additional policies, exact inventory and complete rollback');
    } finally {
      await rehearsal.query('ROLLBACK').catch(() => undefined);
      rehearsal.release();
    }

    // Bootstrap in a separate clean database on the disposable CI server.
    await pool.query('CREATE DATABASE cams_bootstrap_ci');
    const bootstrapUrl = new URL(url); bootstrapUrl.pathname='/cams_bootstrap_ci';
    const initial = createDatabase(bootstrapUrl.toString());
    const concurrent = createDatabase(bootstrapUrl.toString());
    const fixture = await mkdtemp(join(tmpdir(), 'cams-migration-ci-'));
    try {
      const baseline = '0000_initial_enterprise_schema.sql';
      await copyFile(join('drizzle', baseline), join(fixture, baseline));
      const initialResults = await Promise.all([runSqlMigrations(initial, fixture), runSqlMigrations(concurrent, fixture)]);
      assert.deepEqual(initialResults.flat(), [baseline]);
      const allFiles = (await readdir('drizzle')).filter(name => name.endsWith('.sql')).sort();
      const upgraded = await Promise.all([runSqlMigrations(initial), runSqlMigrations(concurrent)]);
      assert.deepEqual(upgraded.flat().sort(), allFiles.filter(name => name !== baseline));
      assert.deepEqual(await runSqlMigrations(initial), []);
      await writeFile(join(fixture, '9999_ci_rollback.sql'), 'CREATE TABLE cams_ci_rollback_probe(id integer);\n--> statement-breakpoint\nSELECT * FROM cams_nonexistent_rollback_fixture;');
      await assert.rejects(runSqlMigrations(initial, fixture));
      const probe = new Pool({connectionString:bootstrapUrl.toString(),max:1});
      try {
        assert.equal((await probe.query("SELECT to_regclass('public.cams_ci_rollback_probe') AS relation")).rows[0].relation,null);
        assert.equal((await probe.query("SELECT filename FROM _rti_schema_migrations WHERE filename='9999_ci_rollback.sql'")).rowCount,0);
      } finally { await probe.end(); }
      await writeFile(join(fixture, baseline), '-- intentionally modified baseline for checksum test');
      await assert.rejects(runSqlMigrations(initial, fixture), /checksum mismatch/);
      const legacyProbe=new Pool({connectionString:bootstrapUrl.toString(),max:1});
      try {
        const original=(await legacyProbe.query('SELECT checksum FROM _rti_schema_migrations WHERE filename=$1',[baseline])).rows[0].checksum;
        await legacyProbe.query('UPDATE _rti_schema_migrations SET checksum=NULL WHERE filename=$1',[baseline]);
        await assert.rejects(runSqlMigrations(initial),/Unverified historical migration checksum/);
        await legacyProbe.query('UPDATE _rti_schema_migrations SET checksum=$1 WHERE filename=$2',[original,baseline]);
        assert.deepEqual(await runSqlMigrations(initial),[]);
      } finally { await legacyProbe.end(); }
      console.log('PASS legacy checksum rejection in disposable PostgreSQL');
      console.log('PASS concurrent baseline install, existing schema upgrade, replay, rollback and checksum rejection');
      const {secret}=generateTotpSecret('bootstrap@example.invalid');
      const input={email:'bootstrap@example.invalid',fullName:'CI Administrator',legalName:'CI Organization',password:crypto.randomUUID(),mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)};
      await bootstrapProduction(initial.db,input);
      const {users,featureFlags}=await import('../src/db/schema');
      const accounts=await initial.db.select().from(users);
      assert.equal(accounts.length,1);
      assert.equal(accounts[0]?.mfaEnabled,true);
      assert.ok(await verifyPassword(input.password,accounts[0]!.passwordHash));
      const flags=await initial.db.select().from(featureFlags);
      assert.equal(flags.length,13);
      assert.ok(flags.every(f=>!f.isEnabled));
      await assert.rejects(bootstrapProduction(initial.db,input),/clean migrated database/);
    } finally {await concurrent.close();await initial.close();await rm(fixture,{recursive:true,force:true});await pool.query('DROP DATABASE cams_bootstrap_ci');}
    await seedEnterpriseDatabase(db.db);
    // Exercise the exact operator grants on the isolated database, without exposing credentials.
    const runtime = await pool.connect();
    try {
      await runtime.query('CREATE ROLE cams_hostinger_ci LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB');
      const grantSql=(await readFile('ops/hostinger-runtime-grants.sql','utf8')).replace(":'runtime_role'","'cams_hostinger_ci'");
      await runtime.query(grantSql);
      await runtime.query('SET ROLE cams_hostinger_ci');
      assert.equal((await runtime.query('SELECT filename FROM _rti_schema_migrations LIMIT 1')).rowCount,1);
      await assert.rejects(runtime.query('DELETE FROM _rti_schema_migrations'),/permission denied/i);
      await assert.rejects(runtime.query('DELETE FROM audit_events'),/permission denied/i);
      await assert.rejects(runtime.query('CREATE TABLE public.cams_forbidden_probe(id integer)'),/permission denied/i);
      for(const table of ['roles','permissions','role_permissions']){
        await assert.rejects(runtime.query('DELETE FROM '+table),/permission denied/i);
        assert.equal((await runtime.query("SELECT has_table_privilege(current_user,$1,'INSERT,UPDATE,DELETE,TRUNCATE') AS unsafe",['public.'+table])).rows[0].unsafe,false);
      }
      await assert.rejects(runtime.query('DELETE FROM feature_flags'),/permission denied/i);
      assert.ok((await runtime.query('SELECT id FROM tenants LIMIT 1')).rowCount);
      console.log('PASS managed runtime grants: read ledger, deny ledger/audit deletion and DDL');
    } finally {
      await runtime.query('RESET ROLE').catch(()=>undefined);
      await runtime.query('ROLLBACK').catch(()=>undefined);
      runtime.release();
    }
    await certifyPublicTranscriptProof(pool);
    const version = await pool.query('SHOW server_version_num');
    assert.equal(Math.floor(Number(version.rows[0].server_version_num)/10000),16);
    await Promise.all(Array.from({length:12},(_,i)=>recordAuditEvent(db.db,{action:'ci.concurrent',entityType:'test',payload:{i}})));
    assert.equal((await verifyAuditChain(db.db)).valid,true);
    const limits=await Promise.all(Array.from({length:12},()=>consumeSharedLimit(db.db,'ci-shared-limit',5,60000)));
    assert.equal(limits.filter(Boolean).length,5);
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const tenants=await c.query("SELECT id FROM tenants WHERE slug IN ('rti-jakarta','rti-surabaya') ORDER BY slug");
      assert.equal(tenants.rowCount,2);
      const a=tenants.rows[0].id,b=tenants.rows[1].id;
      await c.query('CREATE ROLE cams_ci_rls NOLOGIN NOSUPERUSER NOBYPASSRLS');
      await c.query('GRANT USAGE ON SCHEMA public TO cams_ci_rls');
      await c.query('GRANT SELECT, UPDATE ON invoices, payments TO cams_ci_rls');
      await c.query(await readFile('ops/rls-staging-candidate.sql','utf8'));
      await c.query('SET LOCAL ROLE cams_ci_rls');
      await c.query("SELECT set_config('app.tenant_id',$1,true)",[a]);
      const own=await c.query('SELECT tenant_id FROM invoices');
      assert.ok((own.rowCount??0)>0,'fixture must contain own invoice');
      assert.ok(own.rows.every(row=>row.tenant_id===a));
      assert.equal((await c.query('SELECT id FROM invoices WHERE tenant_id=$1',[b])).rowCount,0);
      await c.query('SAVEPOINT denied_write');
      await assert.rejects(c.query('UPDATE invoices SET tenant_id=$1 WHERE tenant_id=$2',[b,a]),/row-level security/i);
      await c.query('ROLLBACK TO SAVEPOINT denied_write');
      await c.query("SELECT set_config('app.tenant_id','',true)");
      assert.equal((await c.query('SELECT id FROM invoices')).rowCount,0);
      await c.query('ROLLBACK');
      console.log('PASS PostgreSQL 16 migrations, repeat migration, audit concurrency, isolated invoice RLS read/write/missing context');
    } finally {await c.query('ROLLBACK').catch(()=>undefined);c.release();}
    // Prove central MFA changes cannot inspect only an RLS-filtered membership subset.
    const mfaFixtureSecret=generateTotpSecret('mfa-rls@example.invalid').secret;
    await assert.rejects(db.db.transaction(async transaction=>{
      const scoped=transaction as unknown as typeof db.db;
      await scoped.execute(sql`ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY`);
      await scoped.execute(sql`ALTER TABLE public.tenant_memberships FORCE ROW LEVEL SECURITY`);
      await scoped.execute(sql`SET LOCAL ROLE cams_hostinger_ci`);
      await assert.rejects(changeMfaWithIndependentApproval(scoped,{
        targetUserId:crypto.randomUUID(),tenantId:crypto.randomUUID(),operation:'recover',
        approvalReference:'CI-MFA-RLS-REJECTION',newSecret:mfaFixtureSecret,newCode:generateCurrentTotpCode(mfaFixtureSecret),
        maker:{userId:crypto.randomUUID(),password:'unused',code:'000000'},
        checker:{userId:crypto.randomUUID(),password:'unused',code:'000000'}
      }),/global membership visibility/);
      throw new Error('ROLLBACK_MFA_RLS_FIXTURE');
    }),/ROLLBACK_MFA_RLS_FIXTURE/);
    console.log('PASS central MFA operation rejects RLS-filtered membership visibility; fixture rolled back');
    await certifyTenantPolicyInventory(pool);

    // Non-vacuous child-table RLS certification, isolated transaction only.
    const child = await pool.connect();
    try {
      await child.query('BEGIN');
      assert.equal((await child.query('SELECT current_database() AS name')).rows[0].name,'cams_ci');
      const scopes = (await child.query("SELECT id FROM tenants WHERE slug IN ('rti-jakarta','rti-surabaya') ORDER BY slug")).rows;
      assert.equal(scopes.length,2);
      const program = (await child.query("SELECT id FROM programs WHERE code='OF-I01'")).rows[0]?.id;
      const actor = (await child.query('SELECT id FROM users ORDER BY id LIMIT 1')).rows[0]?.id;
      assert.ok(program && actor);
      const fixtures: Array<{tenant:string;journal:string;cohort:string;line:string;release:string;draft:string;module:string}> = [];
      for (const [i,scope] of scopes.entries()) {
        const tenant = String(scope.id);
        const journal = (await child.query("INSERT INTO journal_entries(tenant_id,journal_number,period_code,source_type,description,total_debit,total_credit,created_by,approved_by) VALUES($1,$2,'2026-11','tuition_invoice','CI fixture',10,10,$3,$3) RETURNING id",[tenant,'CP04-CHILD-'+i,actor])).rows[0].id;
        const line = (await child.query("INSERT INTO journal_lines(journal_entry_id,account_code,debit_amount) VALUES($1,'1101-CASH-BANK',10) RETURNING id",[journal])).rows[0].id;
        await child.query("INSERT INTO journal_lines(journal_entry_id,account_code,credit_amount) VALUES($1,'1201-AR-TUITION',10)",[journal]);
        const cohort = (await child.query("INSERT INTO cohorts(tenant_id,cohort_code,name,program_id,curriculum_version,start_date,end_date) VALUES($1,$2,'CI fixture',$3,'1.0.0',now(),now()+interval '1 day') RETURNING id",[tenant,'CP04-CHILD-'+i,program])).rows[0].id;
        const makeReleaseParts = async (suffix:string) => {
          const draft = (await child.query("INSERT INTO learning_content_drafts(program_id,title,content_type,content_body,created_by) VALUES($1,'CI fixture','lesson','CI fixture',$2) RETURNING id",[program,actor])).rows[0].id;
          const learningModuleId = (await child.query("INSERT INTO learning_modules(program_id,module_code,title,sequence_order) VALUES($1,$2,'CI fixture',99) RETURNING id",[program,'CP04-CHILD-'+i+suffix])).rows[0].id;
          return {draft,module:learningModuleId};
        };
        const initial = await makeReleaseParts('-base');
        const release = (await child.query('INSERT INTO learning_releases(draft_id,cohort_id,module_id,published_by) VALUES($1,$2,$3,$4) RETURNING id',[initial.draft,cohort,initial.module,actor])).rows[0].id;
        const unused = await makeReleaseParts('-probe');
        fixtures.push({tenant,journal,cohort,line,release,...unused});
      }
      // Reproduce the observed Neon journal baseline on clean CI, and reuse
      // the exact cohort/release candidate SQL from the versioned rehearsal.
      const candidate = (await readFile('ops/cp04-expanded-rls-rehearsal.sql','utf8')).split(';');
      for (const table of ['cohorts','learning_releases']) {
        const ddl = candidate.map(x=>x.trim()).filter(x=>x.startsWith('ALTER TABLE public.'+table+' ')||(/^(CREATE POLICY [a-z_0-9]+ ON public\.)/.test(x)&&x.includes(' ON public.'+table+'\n')));
        assert.equal(ddl.length,3,table+' candidate DDL');
        for (const statement of ddl) await child.query(statement);
      }
      await child.query('ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY');
      await child.query('ALTER TABLE public.journal_entries FORCE ROW LEVEL SECURITY');
      await child.query("CREATE POLICY cams_journal_parent_scope ON public.journal_entries FOR ALL USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)");
      await child.query('ALTER TABLE public.journal_lines ENABLE ROW LEVEL SECURITY');
      await child.query('ALTER TABLE public.journal_lines FORCE ROW LEVEL SECURITY');
      await child.query("CREATE POLICY cams_journal_line_scope ON public.journal_lines FOR ALL USING (EXISTS (SELECT 1 FROM public.journal_entries j WHERE j.id=journal_lines.journal_entry_id AND j.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)) WITH CHECK (EXISTS (SELECT 1 FROM public.journal_entries j WHERE j.id=journal_lines.journal_entry_id AND j.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid))");
      await child.query('SET LOCAL ROLE cams_hostinger_ci');
      assert.equal((await child.query('SELECT rolsuper OR rolbypassrls AS unsafe FROM pg_roles WHERE rolname=current_user')).rows[0].unsafe,false);
      const denied = async (statement:string,params:unknown[]) => {
        await child.query('SAVEPOINT child_negative');
        await assert.rejects(child.query(statement,params),/row-level security/i);
        await child.query('ROLLBACK TO SAVEPOINT child_negative');
        await child.query('RELEASE SAVEPOINT child_negative');
      };
      assert.equal(fixtures.length,2,'exactly two child RLS fixtures required');
      const [tenantA,tenantB] = fixtures;
      assert.ok(tenantA && tenantB,'both child RLS fixtures must exist');
      assert.notEqual(tenantA.tenant,tenantB.tenant,'fixtures must represent distinct tenants');
      const fixturePairs = [[tenantA,tenantB],[tenantB,tenantA]] as const;
      for (const [own,other] of fixturePairs) {
        await child.query("SELECT set_config('app.tenant_id',$1,true)",[own.tenant]);
        assert.equal((await child.query('SELECT id FROM journal_lines WHERE journal_entry_id=$1',[own.journal])).rowCount,2);
        assert.equal((await child.query('SELECT id FROM journal_lines WHERE journal_entry_id=$1',[other.journal])).rowCount,0);
        assert.equal((await child.query('SELECT id FROM learning_releases WHERE cohort_id=$1',[own.cohort])).rowCount,1);
        assert.equal((await child.query('SELECT id FROM learning_releases WHERE cohort_id=$1',[other.cohort])).rowCount,0);
        assert.equal((await child.query("UPDATE journal_lines SET memo='CI probe' WHERE id=$1",[other.line])).rowCount,0);
        assert.equal((await child.query('UPDATE learning_releases SET published_at=published_at WHERE id=$1',[other.release])).rowCount,0);
        await denied('UPDATE journal_lines SET journal_entry_id=$1 WHERE id=$2',[other.journal,own.line]);
        await denied('UPDATE learning_releases SET cohort_id=$1 WHERE id=$2',[other.cohort,own.release]);
        await denied("INSERT INTO journal_lines(journal_entry_id,account_code) VALUES($1,'1101-CASH-BANK')",[other.journal]);
        await denied('INSERT INTO learning_releases(draft_id,cohort_id,module_id,published_by) VALUES($1,$2,$3,$4)',[own.draft,other.cohort,own.module,actor]);
        await child.query('SAVEPOINT child_positive');
        assert.equal((await child.query("INSERT INTO journal_lines(journal_entry_id,account_code) VALUES($1,'1101-CASH-BANK') RETURNING id",[own.journal])).rowCount,1);
        assert.equal((await child.query('INSERT INTO learning_releases(draft_id,cohort_id,module_id,published_by) VALUES($1,$2,$3,$4) RETURNING id',[own.draft,own.cohort,own.module,actor])).rowCount,1);
        await child.query('ROLLBACK TO SAVEPOINT child_positive');
        await child.query('RELEASE SAVEPOINT child_positive');
      }
      await child.query("SELECT set_config('app.tenant_id','',true)");
      assert.equal((await child.query('SELECT id FROM journal_lines')).rowCount,0);
      assert.equal((await child.query('SELECT id FROM learning_releases')).rowCount,0);
      await child.query('ROLLBACK');
      console.log('PASS CP-04E two-tenant journal_lines and learning_releases child RLS: own reads/inserts, cross-tenant read/update/insert/reparent denial, no-context denial; fixtures rolled back');
    } finally { await child.query('ROLLBACK').catch(()=>undefined); child.release(); }

    const contextId='11111111-1111-4111-8111-111111111111';
    await withTenantTransaction(db.db,contextId,async tx=>{
      const value=await tx.execute(sql`SELECT current_setting('app.tenant_id',true) AS tenant`);
      assert.equal((value as unknown as {rows:{tenant:string}[]}).rows[0]?.tenant,contextId);
    });
    const outside=await db.db.execute(sql`SELECT NULLIF(current_setting('app.tenant_id',true),'') AS tenant`);
    assert.equal((outside as unknown as {rows:{tenant:string|null}[]}).rows[0]?.tenant,null);
    await assert.rejects(withTenantTransaction(db.db,'bad-context',async()=>undefined),/Invalid tenant context/);
    console.log('PASS transaction-local tenant context and cleanup');
  } finally {await pool.end();await db.close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
