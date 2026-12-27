import { describe, it, expect, afterEach, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createDatabase, runSqlMigrations } from '@/db/client';
import { consumeSharedLimit } from '@/lib/security/shared-rate-limit';

describe('Consolidated security and migration foundation', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('rejects embedded databases in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => createDatabase('pglite://memory')).toThrow(/PostgreSQL/);
  });
  it('detects edited SQL after an audited migration', async () => {
    const dir=await mkdtemp(path.join(tmpdir(),'cams-migrations-'));
    const container=createDatabase('pglite://memory');
    try {
      const file=path.join(dir,'0000_probe.sql');
      await writeFile(file,'CREATE TABLE migration_probe(id int);');
      expect(await runSqlMigrations(container,dir)).toEqual(['0000_probe.sql']);
      expect(await runSqlMigrations(container,dir)).toEqual([]);
      await writeFile(file,'CREATE TABLE migration_probe(id text);');
      await expect(runSqlMigrations(container,dir)).rejects.toThrow(/checksum mismatch/);
    } finally {await container.close();await rm(dir,{recursive:true,force:true});}
  },60000);
  it('blocks an unverified legacy checksum instead of silently blessing it', async () => {
    const dir=await mkdtemp(path.join(tmpdir(),'cams-legacy-'));
    const container=createDatabase('pglite://memory');
    try {
      await writeFile(path.join(dir,'0000_probe.sql'),'CREATE TABLE legacy_probe(id int);');
      await runSqlMigrations(container,dir);
      await container.rawExecute("UPDATE _rti_schema_migrations SET checksum=NULL WHERE filename='0000_probe.sql'");
      await expect(runSqlMigrations(container,dir)).rejects.toThrow(/Unverified historical migration checksum/);
    } finally {await container.close();await rm(dir,{recursive:true,force:true});}
  },60000);
  it('rolls back failed migration and does not record it', async () => {
    const container = createDatabase('pglite://memory');
    try {
      await runSqlMigrations(container);
      const statements = ['CREATE TABLE test_atomic_ddl(id int)', 'INSERT INTO missing_table VALUES (1)'];
      const checksum = createHash('sha256').update(statements.join(';\n')).digest('hex');
      await expect(container.atomicMigration(statements, 'test-failed.sql', checksum)).rejects.toThrow();
      const result = await container.db.execute(sql`SELECT to_regclass('test_atomic_ddl') AS relation`);
      const rows = (Array.isArray(result) ? result : (result as { rows?: unknown[] }).rows ?? []) as { relation: string | null }[];
      expect(rows[0]?.relation).toBeNull();
      const ledger = await container.db.execute(sql`SELECT filename FROM _rti_schema_migrations WHERE filename='test-failed.sql'`);
      expect(Array.isArray(ledger) ? ledger : (ledger as { rows?: unknown[] }).rows ?? []).toHaveLength(0);
      expect(await consumeSharedLimit(container.db, 'security-test', 1, 60000)).toBe(true);
      expect(await consumeSharedLimit(container.db, 'security-test', 1, 60000)).toBe(false);
    } finally { await container.close(); }
  }, 60000);
});
