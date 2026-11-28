import { describe, it, expect, afterEach, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { createDatabase, runSqlMigrations } from '@/db/client';
import { consumeSharedLimit } from '@/lib/security/shared-rate-limit';

describe('Consolidated security and migration foundation', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('rejects embedded databases in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => createDatabase('pglite://memory')).toThrow(/PostgreSQL/);
  });
  it('rolls back failed migration and does not record it', async () => {
    const container = createDatabase('pglite://memory');
    try {
      await runSqlMigrations(container);
      await expect(container.atomicMigration(['CREATE TABLE test_atomic_ddl(id int)', 'INSERT INTO missing_table VALUES (1)'], 'test-failed.sql')).rejects.toThrow();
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
