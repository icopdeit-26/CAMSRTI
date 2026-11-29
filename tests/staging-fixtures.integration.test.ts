import { describe, it, expect } from 'vitest';
import { createDatabase, runSqlMigrations } from '@/db/client';
import { bootstrapProduction } from '@/db/production-bootstrap';
import { assertStagingFixtureTarget, provisionStagingFixtures } from '@/db/staging-fixtures';
import { generateTotpSecret, generateCurrentTotpCode } from '@/lib/security/auth';
import { users, tenants, partners, programs, cohorts, curriculumVersions, featureFlags } from '@/db/schema';
import { verifyAuditChain } from '@/lib/security/audit';

describe('Staging synthetic master data',()=>{
  it('fails closed outside an explicit isolated staging operator environment',()=>{
    const raw='postgresql://cams_migrator:example@db.example.invalid/camsrti?sslmode=verify-full';
    const env={NODE_ENV:'production' as const,CAMS_HOSTING_PROFILE:'hostinger-business',CAMS_DEPLOYMENT_STAGE:'staging',
      CAMS_STAGING_ORIGIN:'https://stage.example.invalid',APP_URL:'https://stage.example.invalid',APP_DOMAIN:'stage.example.invalid',
      CAMS_STAGING_FIXTURE_CONFIRM:'SYNTHETIC_AFTER_BOOTSTRAP_V1',CAMS_BOOTSTRAP_EXPECTED_HOST:'db.example.invalid',
      CAMS_BOOTSTRAP_EXPECTED_DATABASE:'camsrti',DATABASE_URL:'postgresql://runtime:example@db.example.invalid/camsrti?sslmode=verify-full',
      SESSION_SECRET:'1234567890'.repeat(4)};
    expect(()=>assertStagingFixtureTarget(env,raw)).not.toThrow();
    for(const patch of [{CAMS_DEPLOYMENT_STAGE:'production'},{CI:'true'},{CAMS_STAGING_FIXTURE_CONFIRM:''},{CAMS_BOOTSTRAP_EXPECTED_HOST:'other.example.invalid'}])
      expect(()=>assertStagingFixtureTarget({...env,...patch},raw)).toThrow();
    expect(()=>assertStagingFixtureTarget(env,raw.replace('verify-full','require'))).toThrow();
  });
  it('requires human bootstrap, provisions only draft synthetic data, preserves admin and rejects repeat',async()=>{
    const db=createDatabase('pglite://memory');
    try {
      await runSqlMigrations(db);
      await expect(provisionStagingFixtures(db.db)).rejects.toThrow(/bootstrap/);
      expect(await db.db.select().from(programs)).toHaveLength(0);
      const {secret}=generateTotpSecret('fixture-admin@example.invalid');
      await bootstrapProduction(db.db,{email:'fixture-admin@example.invalid',fullName:'Fixture administrator',legalName:'Synthetic HQ',
        password:crypto.randomUUID(),mfaSecret:secret,mfaCode:generateCurrentTotpCode(secret)});
      expect(await provisionStagingFixtures(db.db)).toEqual({regionalTenants:2,partners:2,programs:1,curricula:1,cohorts:3});
      expect(await db.db.select().from(users)).toHaveLength(1);
      expect(await db.db.select().from(tenants)).toHaveLength(3);
      expect(await db.db.select().from(partners)).toHaveLength(2);
      expect((await db.db.select().from(programs)).map(r=>r.status)).toEqual(['draft']);
      expect((await db.db.select().from(curriculumVersions)).map(r=>r.status)).toEqual(['draft']);
      expect((await db.db.select().from(cohorts)).map(r=>r.status)).toEqual(['proposed','proposed','proposed']);
      expect((await db.db.select().from(featureFlags)).every(r=>!r.isEnabled)).toBe(true);
      expect((await verifyAuditChain(db.db)).valid).toBe(true);
      await expect(provisionStagingFixtures(db.db)).rejects.toThrow();
      expect(await db.db.select().from(cohorts)).toHaveLength(3);
    } finally {await db.close();}
  },30000);
});
