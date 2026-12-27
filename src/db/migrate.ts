import { runSqlMigrations } from './client';
import {createOperatorDatabase} from './operator';

async function main() {
  const container = createOperatorDatabase();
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
  console.error('[db:migrate] Failed; inspect protected operator diagnostics. Error type:', err instanceof Error ? err.name : 'Unknown');
  process.exit(1);
});
