import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { createDatabase, runSqlMigrations } from '@/db/client';
import { withAtomicMutation } from '@/db/atomic';
import { organizations, auditEvents } from '@/db/schema';
import { recordAuditEvent, verifyAuditChain } from '@/lib/security/audit';

const url=process.env.CAMS_CI_POSTGRES_URL;
describe.skipIf(!url)('Native PostgreSQL transaction and concurrency acceptance',()=>{
 let container:ReturnType<typeof createDatabase>;
 beforeAll(async()=>{
   const target=new URL(url!);
   if(!['localhost','127.0.0.1'].includes(target.hostname)||target.pathname!=='/cams_ci_test')throw new Error('Only an isolated local cams_ci_test database is accepted.');
   container=createDatabase(url);
   await runSqlMigrations(container);
 },60000);
 afterAll(async()=>{if(container)await container.close();});
 it('rolls back business data and audit event together',async()=>{
   const code='ROLLBACK-'+crypto.randomUUID();
   await expect(withAtomicMutation(async db=>{
     const [row]=await db.insert(organizations).values({code,name:'Rollback fixture',legalName:'Rollback fixture',orgType:'headquarters'}).returning();
     if (!row) throw new Error('Expected inserted organization row');
     await recordAuditEvent(db,{action:'test.pg.rollback',entityType:'organization',entityId:row.id,payload:{code}});
     throw new Error('Intentional failure');
   },container)).rejects.toThrow('Intentional failure');
   expect(await container.db.select().from(organizations).where(eq(organizations.code,code))).toHaveLength(0);
   const events=await container.db.select().from(auditEvents).where(eq(auditEvents.action,'test.pg.rollback'));
   expect(events.some(e=>e.payload.code===code)).toBe(false);
 });
 it('serializes simultaneous writers and preserves audit hash chain',async()=>{
   const codes=Array.from({length:8},()=> 'CONCURRENT-'+crypto.randomUUID());
   await Promise.all(codes.map(code=>withAtomicMutation(async db=>{
     const [row]=await db.insert(organizations).values({code,name:'Concurrent fixture',legalName:'Concurrent fixture',orgType:'headquarters'}).returning();
     if (!row) throw new Error('Expected inserted organization row');
     await recordAuditEvent(db,{action:'test.pg.concurrent',entityType:'organization',entityId:row.id,payload:{code}});
   },container)));
   expect(await container.db.select().from(organizations).where(inArray(organizations.code,codes))).toHaveLength(codes.length);
   const audit=await verifyAuditChain(container.db);
   expect(audit.valid).toBe(true);
   const events=await container.db.select().from(auditEvents).where(eq(auditEvents.action,'test.pg.concurrent'));
   expect(events.filter(e=>codes.includes(String(e.payload.code)))).toHaveLength(codes.length);
   expect(new Set(events.map(e=>e.sequenceNumber)).size).toBe(events.length);
 },60000);
});
