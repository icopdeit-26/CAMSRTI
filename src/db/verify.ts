import { getDbContainer, runSqlMigrations } from './client';
import { organizations, programs, roles, trainers, featureFlags } from './schema';

async function main() {
  const container = getDbContainer();
  await runSqlMigrations(container);
  const [orgs, progs, roleList, trainerList, flags] = await Promise.all([
    container.db.select().from(organizations),
    container.db.select().from(programs),
    container.db.select().from(roles),
    container.db.select().from(trainers),
    container.db.select().from(featureFlags),
  ]);

  console.log('[db:verify] PostgreSQL integrity verification summary:');
  console.log(`  - Organizations : ${orgs.length}`);
  console.log(`  - Programs      : ${progs.length}`);
  console.log(`  - RBAC Roles    : ${roleList.length}`);
  console.log(`  - Trainers      : ${trainerList.length}`);
  console.log(`  - Feature Flags : ${flags.length}`);
  await container.close();
}

main().catch((err) => {
  console.error('[db:verify] Failed:', err);
  process.exit(1);
});
