import { getDbContainer, runSqlMigrations } from './client';
import { seedEnterpriseDatabase } from './seed-data';

async function main() {
  if (process.env.NODE_ENV === 'production' || /^postgres(?:ql)?:\/\//i.test(process.env.DATABASE_URL ?? '')) {
    throw new Error('Demo seed is not permitted on production or external PostgreSQL databases.');
  }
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
