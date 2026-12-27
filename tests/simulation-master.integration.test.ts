import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {describe,it,expect,vi} from 'vitest';
import {eq} from 'drizzle-orm';
import {assertLocalSimulation,createSimulationMaster} from '@/db/simulation-master';
import {createDatabase} from '@/db/client';
import {ROLE_DEFINITIONS,PERMISSION_DEFINITIONS} from '@/db/rbac-catalog';
import {externalIntegrationFlags} from '@/lib/security/integration-gates';
import {generateCurrentTotpCode,verifyTotpCode,verifyPassword} from '@/lib/security/auth';
import * as t from '@/db/schema';

describe('isolated synthetic simulation master',()=>{
 it('rejects production, external databases and absent explicit local consent',()=>{
  const env={NODE_ENV:'test',CAMS_SIMULATION_CONFIRM:'LOCAL_SYNTHETIC_ONLY'} as NodeJS.ProcessEnv;
  expect(()=>assertLocalSimulation(env,'pglite://memory')).not.toThrow();
  for(const patch of ([{NODE_ENV:'production'},{CAMS_DEPLOYMENT_STAGE:'production'},{CAMS_HOSTING_PROFILE:'hostinger-business'},{DATABASE_URL:'postgresql://localhost/other'},{CAMS_SIMULATION_CONFIRM:''}] satisfies Partial<NodeJS.ProcessEnv>[]))expect(()=>assertLocalSimulation({...env,...patch},'pglite://memory')).toThrow();
  expect(()=>assertLocalSimulation(env,'postgresql://localhost/other')).toThrow();
 });
 it('creates all roles, independent credentials and coherent masters without external integrations',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'cams-sim-test-'));
  const url='pglite://'+join(dir,'db');
  vi.stubEnv('CAMS_SIMULATION_CONFIRM','LOCAL_SYNTHETIC_ONLY');
  vi.stubEnv('DATABASE_URL','pglite://memory');
  vi.stubEnv('CAMS_HOSTING_PROFILE','');
  vi.stubEnv('CAMS_DEPLOYMENT_STAGE','');
  try{
   const {credentials,summary}=await createSimulationMaster(url);
   expect(summary.roles).toBe(ROLE_DEFINITIONS.length);
   expect(summary.permissions).toBe(PERMISSION_DEFINITIONS.length);
   expect(new Set(credentials.map(x=>x.role)).size).toBe(ROLE_DEFINITIONS.length);
   expect(new Set(credentials.map(x=>x.password)).size).toBe(credentials.length);
   expect(new Set(credentials.map(x=>x.totpSecret)).size).toBe(credentials.length);
   expect(credentials.every(x=>x.email.endsWith('@simulation.example.invalid'))).toBe(true);
   expect(summary.tenants).toBe(3);expect(summary.programs).toBeGreaterThanOrEqual(10);
   expect(summary.curricula).toBe(summary.programs);
   expect(summary.cohorts).toBeGreaterThanOrEqual(summary.programs*summary.tenants);
   expect(summary.periods).toBe(3);expect(summary.coa).toBeGreaterThanOrEqual(6);
   expect(summary.externalFlags).toBe(externalIntegrationFlags.length);expect(summary.externalEnabled).toBe(0);
   const db=createDatabase(url);
   try{
    const users=await db.db.select().from(t.users);
    expect(users).toHaveLength(credentials.length);
    expect(users.every(u=>u.mfaEnabled&&u.isActive)).toBe(true);
    const first=credentials[0]!;
    const [u]=await db.db.select().from(t.users).where(eq(t.users.email,first.email));
    expect(await verifyPassword(first.password,u!.passwordHash)).toBe(true);
    expect(verifyTotpCode(u!.mfaSecret!,generateCurrentTotpCode(first.totpSecret))).toBe(true);
    expect((await db.db.select().from(t.featureFlags)).every(f=>!f.isEnabled)).toBe(true);
    expect((await db.db.select().from(t.refunds))[0]?.status).toBe('requested');
    expect((await db.db.select().from(t.partnerSettlements))[0]?.status).toBe('calculated');
    const journals=await db.db.select().from(t.journalEntries);
    const lines=await db.db.select().from(t.journalLines);
    expect(journals).toHaveLength(1);expect(lines).toHaveLength(2);
    expect(journals[0]?.totalDebit).toBe(journals[0]?.totalCredit);
    expect(journals[0]?.createdBy).not.toBe(journals[0]?.approvedBy);
    expect((await db.db.select().from(t.graduationRecords))[0]?.eligibilityStatus).toBe('ineligible');
    expect((await db.db.select().from(t.lmsTranscripts))[0]?.issuedAt).toBeNull();
    expect(await db.db.select().from(t.lmsTranscriptPublicProofs)).toHaveLength(0);
    const outbox=await db.db.select().from(t.integrationOutbox);
    expect(outbox).toHaveLength(2);expect(outbox.every(x=>x.status==='disabled_by_flag'&&x.attemptCount===0)).toBe(true);
    expect((await db.db.select().from(t.notifications)).every(x=>x.channel==='in_app')).toBe(true);
    expect((await db.db.select().from(t.labSessions))[0]?.status).toBe('terminated');
    // Coverage of all registered personas is not equivalent to route-level UAT.
    expect(summary.transactions.disabledOutbox).toBe(2);

   }finally{await db.close();}
   await expect(createSimulationMaster(url)).rejects.toThrow('Fresh simulation database required');
  }finally{vi.unstubAllEnvs();await rm(dir,{recursive:true,force:true});}
 },180000);
});
