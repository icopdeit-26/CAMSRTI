import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { drizzle as drizzleNodePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import * as schema from './schema';

export type AppDatabase = PgliteDatabase<typeof schema> | NodePgDatabase<typeof schema>;

interface DbContainer {
  db: AppDatabase;
  dialect: 'pglite' | 'postgres';
  close: () => Promise<void>;
  rawExecute: (sqlText: string) => Promise<void>;
}

const globalForDb = globalThis as unknown as {
  __rtiCamsDb?: DbContainer;
};

export function createDatabase(databaseUrl?: string): DbContainer {
  const configuredUrl = databaseUrl ?? process.env.DATABASE_URL;
  if (process.env.NODE_ENV === 'production' && !configuredUrl) {
    throw new Error('DATABASE_URL is required in production');
  }
  const url = configuredUrl ?? 'pglite://./data/rti_cams_pg';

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
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  if (!fs.existsSync(migrationsDir)) {
    return [];
  }

  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const applied: string[] = [];

  for (const filename of sqlFiles) {
    // Check if migration already applied
    const check = await container.db.execute(
      `SELECT filename FROM _rti_schema_migrations WHERE filename = '${filename.replace(/'/g, "''")}'`
    );
    const rows = Array.isArray(check) ? check : (check as { rows?: unknown[] }).rows ?? [];
    if (rows.length > 0) {
      continue;
    }

    const fullPath = path.join(migrationsDir, filename);
    const sqlContent = fs.readFileSync(fullPath, 'utf-8');
    // Drizzle separates statements with "--> statement-breakpoint"
    const statements = sqlContent
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const stmt of statements) {
      await container.rawExecute(stmt);
    }

    await container.rawExecute(
      `INSERT INTO _rti_schema_migrations (filename) VALUES ('${filename.replace(/'/g, "''")}');`
    );
    applied.push(filename);
  }

  return applied;
}
