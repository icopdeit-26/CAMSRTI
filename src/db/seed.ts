import { getDbContainer, runSqlMigrations } from './client';
import { seedEnterpriseDatabase } from './seed-data';

async function main() {
  const container = getDbContainer();
  console.log(`[db:seed] Running migrations on ${container.dialect}...`);
  await runSqlMigrations(container);
  const res = await seedEnterpriseDatabase(container.db);
  if (res.seeded) {
    console.log('[db:seed] Enterprise RTI CyberAcademy seed data inserted successfully.');
  } else {
    console.log('[db:seed] Database already seeded; skipping.');
  }
  await container.close();
}

main().catch((err) => {
  console.error('[db:seed] Failed:', err);
  process.exit(1);
});
