import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { getDbContainer, type AppDatabase } from './client';
import type * as schema from './schema';

/** Serialize covered production mutations until their audit and ledger writes commit.
 * The global PostgreSQL advisory lock is deliberately conservative; replace with
 * ordered entity locks after load tests and full audit writer migration.
 */
export async function withAtomicMutation<T>(work: (tx: AppDatabase) => Promise<T>, container = getDbContainer()): Promise<T> {
  if (container.dialect === 'postgres') {
    const db = container.db as NodePgDatabase<typeof schema>;
    return db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(20261127, 1)`);
      return work(tx as unknown as AppDatabase);
    });
  }
  const db = container.db as PgliteDatabase<typeof schema>;
  return db.transaction(tx => work(tx as unknown as AppDatabase));
}

/** Domain entry points also require atomicity when called outside HTTP routes. */
export async function withAtomicDatabaseMutation<T>(db: AppDatabase, work: (tx: AppDatabase) => Promise<T>): Promise<T> {
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(20261127, 1)`);
    return work(tx as unknown as AppDatabase);
  });
}
