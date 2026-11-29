import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { sql } from 'drizzle-orm';
import { operatorDatabaseUrl, createOperatorDatabase } from './operator';
import { assertStagingFixtureTarget, provisionStagingFixtures } from './staging-fixtures';

async function main() {
  const raw = operatorDatabaseUrl();
  if (!raw) throw new Error('Operator URL required');
  assertStagingFixtureTarget(process.env, raw);
  const db = createOperatorDatabase();
  try {
    if (db.dialect !== 'postgres') throw new Error('Native PostgreSQL required');
    const identity = await db.db.execute(sql`SELECT current_database() AS name, current_user AS role,
      (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS tls`);
    const rows = (Array.isArray(identity) ? identity : (identity as {rows?: unknown[]}).rows ?? []) as {name:string;role:string;tls:boolean}[];
    if (rows[0]?.name !== 'camsrti' || rows[0]?.role !== 'cams_migrator' || rows[0]?.tls !== true) throw new Error('Staging database identity mismatch');
    const ledger = await db.db.execute(sql`SELECT filename,checksum FROM public._rti_schema_migrations`);
    const entries = (Array.isArray(ledger) ? ledger : (ledger as {rows?:unknown[]}).rows ?? []) as {filename:string;checksum:string|null}[];
    const files = (await readdir('drizzle')).filter(name=>name.endsWith('.sql'));
    if (!files.length || entries.length !== files.length) throw new Error('Migration ledger mismatch');
    for (const name of files) {
      const checksum = createHash('sha256').update(await readFile('drizzle/'+name)).digest('hex');
      if (entries.find(row=>row.filename===name)?.checksum!==checksum) throw new Error('Migration checksum mismatch');
    }
    console.log(JSON.stringify(await provisionStagingFixtures(db.db)));
  } finally { await db.close(); }
}
main().catch(()=>{console.error('Staging fixture provisioning refused or rolled back; verify target, ledger and human bootstrap.');process.exitCode=1;});
