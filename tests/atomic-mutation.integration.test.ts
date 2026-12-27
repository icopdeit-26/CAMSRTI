import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDatabase, runSqlMigrations } from '@/db/client';
import { withAtomicMutation } from '@/db/atomic';
import { organizations, auditEvents } from '@/db/schema';
import { recordAuditEvent } from '@/lib/security/audit';

describe('Database transaction atomicity', () => {
  const container = createDatabase('pglite://memory');
  beforeAll(async () => { await runSqlMigrations(container); }, 60000);
  afterAll(async () => { await container.close(); });
  it('rolls back business record and audit event together', async () => {
    await expect(withAtomicMutation(async db => {
      const [org] = await db.insert(organizations).values({ code:'ATOMIC-ROLLBACK',name:'Test',legalName:'Test',orgType:'headquarters' }).returning();
      if (!org) throw new Error('Expected inserted organization row');
      await recordAuditEvent(db,{action:'atomic.rollback',entityType:'organization',entityId:org.id});
      throw new Error('Injected failure after audit write');
    },container)).rejects.toThrow('Injected failure');
    expect(await container.db.select().from(organizations).where(eq(organizations.code,'ATOMIC-ROLLBACK'))).toHaveLength(0);
    expect(await container.db.select().from(auditEvents).where(eq(auditEvents.action,'atomic.rollback'))).toHaveLength(0);
  });
  it('commits business record and audit event together', async () => {
    await withAtomicMutation(async db => {
      const [org] = await db.insert(organizations).values({code:'ATOMIC-COMMIT',name:'Test',legalName:'Test',orgType:'headquarters'}).returning();
      if (!org) throw new Error('Expected inserted organization row');
      await recordAuditEvent(db,{action:'atomic.commit',entityType:'organization',entityId:org.id});
    },container);
    expect(await container.db.select().from(organizations).where(eq(organizations.code,'ATOMIC-COMMIT'))).toHaveLength(1);
    expect(await container.db.select().from(auditEvents).where(eq(auditEvents.action,'atomic.commit'))).toHaveLength(1);
  });
});
