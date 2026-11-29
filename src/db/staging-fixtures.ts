import { count, eq, sql } from 'drizzle-orm';
import type { AppDatabase } from './client';
import { organizations, tenants, users, roles, tenantMemberships, partners, specializations, competencyLevels, programs, curriculumVersions, cohorts, featureFlags } from './schema';
import { setTenantContext } from './tenant-context';
import { recordAuditEvent } from '../lib/security/audit';
import { assertHostingerEnvironment } from '../config/hosting';

export function assertStagingFixtureTarget(env: NodeJS.ProcessEnv, raw: string) {
  if (env.NODE_ENV !== 'production' || env.CAMS_HOSTING_PROFILE !== 'hostinger-business' ||
      env.CAMS_DEPLOYMENT_STAGE !== 'staging' || env.CAMS_STAGING_FIXTURE_CONFIRM !== 'SYNTHETIC_AFTER_BOOTSTRAP_V1' ||
      env.CI) throw new Error('Explicit operator-only staging fixture confirmation required');
  assertHostingerEnvironment(env);
  const url = new URL(raw);
  if (!env.CAMS_BOOTSTRAP_EXPECTED_HOST || url.hostname !== env.CAMS_BOOTSTRAP_EXPECTED_HOST ||
      url.hostname.includes('-pooler') || url.username !== 'cams_migrator' ||
      env.CAMS_BOOTSTRAP_EXPECTED_DATABASE !== 'camsrti' || url.pathname !== '/camsrti' ||
      url.searchParams.getAll('sslmode').length !== 1 || url.searchParams.get('sslmode') !== 'verify-full' ||
      [...url.searchParams.keys()].some(key => key !== 'sslmode' && key !== 'channel_binding'))
    throw new Error('Explicit direct staging database identity and TLS required');
}

/** Only after the authorized human bootstrap. Never creates accounts, payments, published programs or approved cohorts. */
export async function provisionStagingFixtures(db: AppDatabase) {
  return db.transaction(async transaction => {
    const tx = transaction as unknown as AppDatabase;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(79132601)`);
    const [hq] = await tx.select().from(tenants).where(eq(tenants.slug, 'rti-hq'));
    if (!hq?.isHeadquarters) throw new Error('Human administrator bootstrap required first');
    await setTenantContext(tx, hq.id);
    const admins = await tx.select({ id: users.id, active: users.isActive, mfa: users.mfaEnabled,
      membershipActive: tenantMemberships.isActive, role: roles.code, privileged: roles.isPrivileged,
      finance: roles.canApproveFinance })
      .from(users).innerJoin(tenantMemberships, eq(users.id, tenantMemberships.userId))
      .innerJoin(roles, eq(roles.id, tenantMemberships.roleId))
      .where(eq(tenantMemberships.tenantId, hq.id));
    if (admins.length !== 1 || !admins[0]?.active || !admins[0]?.mfa || !admins[0]?.membershipActive ||
        admins[0]?.role !== 'super_admin' || !admins[0]?.privileged || admins[0]?.finance)
      throw new Error('Expected one active MFA HQ administrator without finance approval authority');
    for (const table of [organizations, tenants, users]) {
      const [row] = await tx.select({ n: count() }).from(table);
      if (Number(row?.n) !== 1) throw new Error('Fixtures require an untouched post-bootstrap staging database');
    }
    for (const table of [partners, specializations, competencyLevels, programs, curriculumVersions, cohorts]) {
      const [row] = await tx.select({ n: count() }).from(table);
      if (Number(row?.n) !== 0) throw new Error('Existing business records; refusing to overwrite or duplicate');
    }
    const flags = await tx.select().from(featureFlags);
    if (!flags.length || flags.some(flag => flag.isEnabled)) throw new Error('All feature flags must remain disabled');
    const [specialization] = await tx.insert(specializations).values({code:'SYNTH-CF',name:'Synthetic foundation',description:'STAGING ONLY'}).returning();
    const [level] = await tx.insert(competencyLevels).values({code:'SYNTH-BASIC',name:'Synthetic basic',rankOrder:1}).returning();
    const [program] = await tx.insert(programs).values({code:'SYNTH-CF-001',name:'[STAGING] Cyber foundation',specializationId:specialization!.id,
      competencyLevelId:level!.id,summary:'Synthetic test data only',durationWeeks:1,academicCredits:'1',theoryHours:2,
      practicalHours:2,assessmentHours:1,tuitionFee:'0',status:'draft'}).returning();
    await tx.insert(curriculumVersions).values({programId:program!.id,version:'1.0.0',syllabusSummary:'STAGING ONLY',status:'draft'});
    const now = new Date();
    const start = new Date(now.getTime()+7*86400000), end = new Date(now.getTime()+14*86400000);
    for (const label of ['A','B']) {
      const [org] = await tx.insert(organizations).values({code:'SYNTH-REG-'+label,name:'[STAGING] Region '+label,
        legalName:'Synthetic organization '+label,orgType:'regional_partner',parentId:hq.organizationId}).returning();
      const [tenant] = await tx.insert(tenants).values({organizationId:org!.id,slug:'synthetic-region-'+label.toLowerCase(),
        name:'[STAGING] Region '+label,regionCode:'SYNTH-'+label}).returning();
      await setTenantContext(tx,tenant!.id);
      await tx.insert(partners).values({tenantId:tenant!.id,partnerCode:'SYNTH-PARTNER-'+label,legalEntityName:'Synthetic partner '+label,
        brandName:'[STAGING] Partner '+label,regionalTerritory:'Synthetic',contactName:'Synthetic contact',
        contactEmail:'partner-'+label.toLowerCase()+'@example.invalid',onboardingStatus:'applied'});
      await tx.insert(cohorts).values({tenantId:tenant!.id,cohortCode:'SYNTH-COHORT-'+label,name:'[STAGING] Cohort '+label,
        programId:program!.id,curriculumVersion:'1.0.0',startDate:start,endDate:end,status:'proposed'});
    }
    await setTenantContext(tx,hq.id);
    await tx.insert(cohorts).values({tenantId:hq.id,cohortCode:'SYNTH-COHORT-HQ',name:'[STAGING] HQ Cohort',
      programId:program!.id,curriculumVersion:'1.0.0',startDate:start,endDate:end,status:'proposed'});
    await recordAuditEvent(tx,{tenantId:hq.id,action:'system.staging.fixtures',entityType:'program',entityId:program!.id,
      payload:{synthetic:true,regionalTenants:2,partners:2,programs:1,cohorts:3,operatorInitiated:true}});
    return {regionalTenants:2,partners:2,programs:1,curricula:1,cohorts:3};
  });
}
