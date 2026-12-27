import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDatabase, runSqlMigrations } from '@/db/client';
import { withAtomicMutation } from '@/db/atomic';
import { leads, auditEvents, organizations, tenants } from '@/db/schema';
import { nextAcademySchema, NEXT_ACADEMY_CODE, NEXT_ACADEMY_SOURCE } from '@/lib/next-academy';
import { registerNextAcademyInterest } from '@/engines/next-academy-intake';

const fixture = { name: 'Synthetic Learner', email: 'Learner@EXAMPLE.INVALID', profile: 'Mahasiswa',
  city: 'Yogyakarta', whatsapp: '', adult: true, pdpConsent: true } as const;

describe('NeXT Academy single intake', () => {
  it('validates consent, adult status, limits and server-owned program attribution', () => {
    expect(nextAcademySchema.parse(fixture).email).toBe('learner@example.invalid');
    for (const patch of [{ adult: false }, { pdpConsent: false }, { website: 'bot' }, { email: 'not-email' },
      { city: 'x'.repeat(101) }, { interestedProgramCode: 'OTHER' }, { whatsapp: 'abc' }]) {
      expect(nextAcademySchema.safeParse({ ...fixture, ...patch }).success).toBe(false);
    }
  });
  it('keeps one campaign lead, preserves other CRM interests, and records consent atomically', async () => {
    const container = createDatabase('pglite://memory');
    try {
      await runSqlMigrations(container);
      const [org] = await container.db.insert(organizations).values({ code: 'NEXT-HQ', name: 'Synthetic HQ', legalName: 'Synthetic HQ', orgType: 'headquarters' }).returning();
      const [hq] = await container.db.insert(tenants).values({ organizationId: org!.id, slug: 'next-hq', name: 'HQ', isHeadquarters: true, status: 'active' }).returning();
      const data = nextAcademySchema.parse(fixture);
      await container.db.insert(leads).values({ tenantId: hq!.id, leadCode: 'SYNTH-GENERAL', fullName: 'Other interest', email: data.email, phone: '', interestedProgramCode: 'OTHER' });
      await withAtomicMutation(db => registerNextAcademyInterest(db, data), container);
      await withAtomicMutation(db => registerNextAcademyInterest(db, { ...data, name: 'Changed' }), container);
      const records = await container.db.select().from(leads).where(eq(leads.tenantId, hq!.id));
      expect(records).toHaveLength(2);
      const lead = records.find(x => x.interestedProgramCode === NEXT_ACADEMY_CODE);
      expect(lead).toMatchObject({ source: NEXT_ACADEMY_SOURCE, stage: 'new', fullName: fixture.name, email: data.email });
      expect(JSON.parse(lead!.notes!)).toMatchObject({ adultConfirmed: true, consent: { granted: true, version: 'next-academy-2027-v1' }, city: fixture.city });
      const events = await container.db.select().from(auditEvents).where(eq(auditEvents.entityId, lead!.id));
      expect(events).toHaveLength(1);
      expect(events[0]?.payload).toMatchObject({ programCode: NEXT_ACADEMY_CODE, consentGranted: true });
    } finally { await container.close(); }
  }, 60000);
});
