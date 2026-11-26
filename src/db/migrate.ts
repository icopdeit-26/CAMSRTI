import { getDbContainer, runSqlMigrations } from './client';

async function main() {
  const container = getDbContainer();
  console.log(`[db:migrate] Dialect: ${container.dialect}`);
  const applied = await runSqlMigrations(container);
  if (applied.length === 0) {
    console.log('[db:migrate] Database schema is up to date.');
  } else {
    console.log(`[db:migrate] Applied ${applied.length} migration(s): ${applied.join(', ')}`);
  }
  await container.close();
}

main().catch((err) => {
  console.error('[db:migrate] Failed:', err);
  process.exit(1);
});
