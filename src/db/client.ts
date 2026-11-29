import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { drizzle as drizzleNodePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import fs from 'fs';
import { createHash } from 'node:crypto';
import path from 'path';
import * as schema from './schema';
import { pgRuntimeOptions, isHostingerBusiness } from '../config/hosting';

export type AppDatabase = PgliteDatabase<typeof schema> | NodePgDatabase<typeof schema>;

interface DbContainer {
  db: AppDatabase;
  dialect: 'pglite' | 'postgres';
  close: () => Promise<void>;
  rawExecute: (sqlText: string) => Promise<void>;
  initializeMigrationLedger: () => Promise<void>;
  atomicMigration: (statements: string[], filename: string, checksum: string) => Promise<boolean>;
}

const MIGRATION_LEDGER_SQL = `
    CREATE TABLE IF NOT EXISTS _rti_schema_migrations (
      id SERIAL PRIMARY KEY,
      filename VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      checksum VARCHAR(64)
    );
    ALTER TABLE _rti_schema_migrations ADD COLUMN IF NOT EXISTS checksum VARCHAR(64);
`;

const globalForDb = globalThis as unknown as {
  __rtiCamsDb?: DbContainer;
};

export function createDatabase(databaseUrl?: string): DbContainer {
  const url = databaseUrl ?? process.env.DATABASE_URL ?? 'pglite://./data/rti_cams_pg';

  if (process.env.NODE_ENV === 'production' && !/^postgres(?:ql)?:\/\//.test(url)) throw new Error('Production requires an explicit PostgreSQL database URL.');

  if (isHostingerBusiness() && !/^postgres(?:ql)?:\/\//.test(url)) throw new Error('Hostinger requires external PostgreSQL');

  if (url.startsWith('pglite://')) {
    const target = url.slice('pglite://'.length);
    let client: PGlite;
    if (target === 'memory' || target === ':memory:') {
      client = new PGlite();
    } else {
      const resolvedPath = path.resolve(process.cwd(), target);
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
      client = new PGlite(resolvedPath);
    }
    const db = drizzlePglite(client, { schema });
    return {
      db,
      dialect: 'pglite',
      close: async () => {
        await client.close();
      },
      rawExecute: async (sqlText: string) => {
        await client.exec(sqlText);
      },
      initializeMigrationLedger: async () => { await client.transaction(async tx => { await tx.exec(MIGRATION_LEDGER_SQL); }); },
      atomicMigration: async (statements, filename, checksum) => {
        return client.transaction(async tx => {
          const existing = await tx.query<{checksum: string | null}>('SELECT checksum FROM _rti_schema_migrations WHERE filename = $1', [filename]);
          if (existing.rows.length) {
            if (!existing.rows[0]?.checksum) throw new Error('Unverified historical migration checksum: ' + filename);
            if (existing.rows[0].checksum !== checksum) throw new Error('Migration checksum mismatch: ' + filename);
            return false;
          }
          for (const stmt of statements) await tx.exec(stmt);
          await tx.query('INSERT INTO _rti_schema_migrations (filename, checksum) VALUES ($1, $2)', [filename, checksum]);
          return true;
        });
      },
    };
  }

  const pool = new Pool({
    connectionString: url,
    ...pgRuntimeOptions(url),
  });
  const db = drizzleNodePg(pool, { schema });
  return {
    db,
    dialect: 'postgres',
    close: async () => {
      await pool.end();
    },
    rawExecute: async (sqlText: string) => {
      await pool.query(sqlText);
    },
    initializeMigrationLedger: async () => {
      const connection = await pool.connect();
      try {
        await connection.query('BEGIN');
        await connection.query('SELECT pg_advisory_xact_lock(79132601)');
        await connection.query(MIGRATION_LEDGER_SQL);
        await connection.query('COMMIT');
      } catch (err) { await connection.query('ROLLBACK'); throw err; } finally { connection.release(); }
    },
    atomicMigration: async (statements, filename, checksum) => {
      const connection = await pool.connect();
      try {
        await connection.query('BEGIN');
        await connection.query('SELECT pg_advisory_xact_lock(79132601)');
        const existing = await connection.query('SELECT filename, checksum FROM _rti_schema_migrations WHERE filename = $1', [filename]);
        if (existing.rowCount && !existing.rows[0].checksum) throw new Error('Unverified historical migration checksum: ' + filename);
        if (existing.rowCount && existing.rows[0].checksum !== checksum) throw new Error('Migration checksum mismatch: ' + filename);
        if (!existing.rowCount) {
          for (const stmt of statements) await connection.query(stmt);
          await connection.query('INSERT INTO _rti_schema_migrations (filename, checksum) VALUES ($1, $2)', [filename, checksum]);
        }
        await connection.query('COMMIT');
        return !existing.rowCount;
      } catch (err) { await connection.query('ROLLBACK'); throw err; } finally { connection.release(); }
    },
  };
}

export function getDbContainer(): DbContainer {
  if (!globalForDb.__rtiCamsDb) {
    globalForDb.__rtiCamsDb = createDatabase();
  }
  return globalForDb.__rtiCamsDb;
}

export function getDb(): AppDatabase {
  return getDbContainer().db;
}

export async function runSqlMigrations(
  container: DbContainer,
  migrationsDir = path.resolve(process.cwd(), 'drizzle')
): Promise<string[]> {
  await container.initializeMigrationLedger();

  if (!fs.existsSync(migrationsDir)) {
    throw new Error('Migration directory missing');
  }

  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const applied: string[] = [];

  for (const filename of sqlFiles) {
    const fullPath = path.join(migrationsDir, filename);
    const sqlContent = fs.readFileSync(fullPath, 'utf-8');
    const checksum = createHash('sha256').update(sqlContent).digest('hex');
    // Drizzle separates statements with "--> statement-breakpoint"
    const statements = sqlContent
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (await container.atomicMigration(statements, filename, checksum)) applied.push(filename);
  }

  return applied;
}
