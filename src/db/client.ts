import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { drizzle as drizzleNodePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import fs from 'fs';
import { createHash } from 'node:crypto';
import path from 'path';
import * as schema from './schema';

export type AppDatabase = PgliteDatabase<typeof schema> | NodePgDatabase<typeof schema>;

interface DbContainer {
  db: AppDatabase;
  dialect: 'pglite' | 'postgres';
  close: () => Promise<void>;
  rawExecute: (sqlText: string) => Promise<void>;
  atomicMigration: (statements: string[], filename: string, checksum?: string) => Promise<void>;
}

const globalForDb = globalThis as unknown as {
  __rtiCamsDb?: DbContainer;
};

export function createDatabase(databaseUrl?: string): DbContainer {
  const url = databaseUrl ?? process.env.DATABASE_URL ?? 'pglite://./data/rti_cams_pg';

  if (process.env.NODE_ENV === 'production' && !/^postgres(?:ql)?:\/\//.test(url)) throw new Error('Production requires an explicit PostgreSQL database URL.');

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
      atomicMigration: async (statements, filename, checksum) => {
        await client.transaction(async tx => {
          for (const stmt of statements) await tx.exec(stmt);
          await tx.query('INSERT INTO _rti_schema_migrations (filename, checksum) VALUES ($1, $2)', [filename, checksum ?? null]);
        });
      },
    };
  }

  const pool = new Pool({
    connectionString: url,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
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
    atomicMigration: async (statements, filename, checksum) => {
      const connection = await pool.connect();
      try {
        await connection.query('BEGIN');
        await connection.query('SELECT pg_advisory_xact_lock(79132601)');
        const existing = await connection.query('SELECT filename, checksum FROM _rti_schema_migrations WHERE filename = $1', [filename]);
        if (existing.rowCount && existing.rows[0].checksum && checksum && existing.rows[0].checksum !== checksum) throw new Error('Migration checksum mismatch: ' + filename);
        if (!existing.rowCount) {
          for (const stmt of statements) await connection.query(stmt);
          await connection.query('INSERT INTO _rti_schema_migrations (filename, checksum) VALUES ($1, $2)', [filename, checksum ?? null]);
        }
        await connection.query('COMMIT');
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
  await container.rawExecute(`
    CREATE TABLE IF NOT EXISTS _rti_schema_migrations (
      id SERIAL PRIMARY KEY,
      filename VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      checksum VARCHAR(64)
    );
    ALTER TABLE _rti_schema_migrations ADD COLUMN IF NOT EXISTS checksum VARCHAR(64);
  `);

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
    const check = await container.db.execute(
      `SELECT filename, checksum FROM _rti_schema_migrations WHERE filename = '${filename.replace(/'/g, "''")}'`
    );
    const rows = (Array.isArray(check) ? check : (check as { rows?: unknown[] }).rows ?? []) as { checksum: string | null }[];
    if (rows.length > 0) {
      if (rows[0]?.checksum && rows[0].checksum !== checksum) throw new Error('Migration checksum mismatch: ' + filename);
      continue;
    }
    // Drizzle separates statements with "--> statement-breakpoint"
    const statements = sqlContent
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    await container.atomicMigration(statements, filename, checksum);
    applied.push(filename);
  }

  return applied;
}
