import { and, eq } from 'drizzle-orm';
import type { AppDatabase } from '@/db/client';
import { leads, tenants } from '@/db/schema';
import { setTenantContext } from '@/db/tenant-context';
import { DomainValidationError } from '@/lib/http/api';
import { recordAuditEvent } from '@/lib/security/audit';
import { NEXT_ACADEMY_CODE, NEXT_ACADEMY_SOURCE, NEXT_ACADEMY_CONSENT_VERSION, type NextAcademyInput } from '@/lib/next-academy';

/** Invoke only inside withAtomicMutation: serialize campaign deduplication, lead and consent audit. */
export async function registerNextAcademyInterest(db: AppDatabase, data: NextAcademyInput, correlationId?: string) {
  const headquarters = await db.select({ id: tenants.id }).from(tenants).where(and(eq(tenants.isHeadquarters, true), eq(tenants.status, 'active')));
  if (headquarters.length !== 1 || !headquarters[0]) throw new DomainValidationError('Pendaftaran sementara tidak tersedia.', 'HQ_UNAVAILABLE', 503);
  const tenantId = headquarters[0].id;
  await setTenantContext(db, tenantId);
  const [existing] = await db.select({ id: leads.id }).from(leads).where(and(
    eq(leads.tenantId, tenantId), eq(leads.email, data.email),
    eq(leads.interestedProgramCode, NEXT_ACADEMY_CODE), eq(leads.source, NEXT_ACADEMY_SOURCE),
  )).limit(1);
  // Do not let a repeat anonymous request overwrite an earlier record or reveal membership.
  if (existing) return;
  const consentAt = new Date().toISOString();
  const leadCode = `LD-NEXT-${crypto.randomUUID()}`;
  const [lead] = await db.insert(leads).values({
    tenantId, leadCode, fullName: data.name, email: data.email, phone: data.whatsapp ?? '',
    organizationName: data.organization || null, leadType: 'individual',
    interestedProgramCode: NEXT_ACADEMY_CODE, source: NEXT_ACADEMY_SOURCE,
    stage: 'new', score: data.organization ? 55 : 40,
    notes: JSON.stringify({ profile: data.profile, city: data.city, message: data.message || '',
      adultConfirmed: true, consent: { granted: true, version: NEXT_ACADEMY_CONSENT_VERSION, at: consentAt } }),
  }).returning({ id: leads.id });
  if (!lead) throw new Error('Lead creation failed');
  await recordAuditEvent(db, { tenantId, actorRole: 'public', action: 'crm.lead.registered', entityType: 'lead',
    entityId: lead.id, correlationId, payload: { leadCode, programCode: NEXT_ACADEMY_CODE,
      source: NEXT_ACADEMY_SOURCE, consentGranted: true, consentVersion: NEXT_ACADEMY_CONSENT_VERSION, consentAt } });
}
