import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import assert from 'node:assert/strict';
import { createDatabase, runSqlMigrations } from '../src/db/client';
import { seedEnterpriseDatabase } from '../src/db/seed-data';
import { consumeSharedLimit } from '../src/lib/security/shared-rate-limit';
import { recordAuditEvent, verifyAuditChain } from '../src/lib/security/audit';
async function main() {
  const url = process.env.CAMS_PG_TEST_URL;
  if (!url || process.env.CI !== 'true' || new URL(url).pathname !== '/cams_ci') throw new Error('Dedicated disposable CI database required');
  const db = createDatabase(url);
  const pool = new Pool({connectionString:url,max:4});
  try {
    await runSqlMigrations(db);
    assert.equal((await runSqlMigrations(db)).length,0);
    await seedEnterpriseDatabase(db.db);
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
  } finally {await pool.end();await db.close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
