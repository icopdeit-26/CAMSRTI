import { z } from 'zod';
import { eq, desc } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { leads, campaigns, admissionApplications, cohorts, programs, students, enrollments } from '@/db/schema';
import {
  apiError,
  apiSuccess,
  enforceRateLimit,
  getCorrelationId,
  getRequestSession,
  DomainValidationError,
} from '@/lib/http/api';
import {
  assertAuthenticated,
  assertMfaIfPrivileged,
  assertPermission,
} from '@/lib/security/rbac';
import { registerLeadWithDedup, convertAdmissionToEnrollment } from '@/engines/enterprise-workflows';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'crm:view');

    const db = getDb();
    const leadList = session.isHeadquarters
      ? await db.select().from(leads).orderBy(desc(leads.createdAt))
      : await db
          .select()
          .from(leads)
          .where(eq(leads.tenantId, session.tenantId))
          .orderBy(desc(leads.createdAt));

    const campaignList = session.isHeadquarters
      ? await db.select().from(campaigns)
      : await db.select().from(campaigns).where(eq(campaigns.tenantId, session.tenantId));

    return apiSuccess({ leads: leadList, campaigns: campaignList }, 200, corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}

const createLeadSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(6),
  organizationName: z.string().optional(),
  leadType: z.enum(['individual', 'corporate']).optional(),
  interestedProgramCode: z.string().optional(),
  source: z.string().optional(),
  // Optional public inquiry route flag
  publicInquiry: z.boolean().optional(),
});

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request, 'crm:lead');
    const body = await request.json();
    const parsed = createLeadSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid lead registration payload.', 'INVALID_LEAD_PAYLOAD');
    }

    const session = await getRequestSession(request);
    const db = getDb();

    let targetTenantId = session?.tenantId;
    if (!session) {
      // Allow public registration/consultation inquiry to route to HQ tenant
      const [hqTenant] = await db
        .select()
        .from((await import('@/db/schema')).tenants)
        .where(eq((await import('@/db/schema')).tenants.isHeadquarters, true));
      if (!hqTenant) {
        throw new DomainValidationError('Headquarters tenant unavailable.', 'HQ_MISSING', 500);
      }
      targetTenantId = hqTenant.id;
    } else {
      assertMfaIfPrivileged(session);
      assertPermission(session, 'crm:create');
    }

    const created = await registerLeadWithDedup(db, {
      tenantId: targetTenantId!,
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      phone: parsed.data.phone,
      organizationName: parsed.data.organizationName,
      leadType: parsed.data.leadType,
      interestedProgramCode: parsed.data.interestedProgramCode,
      source: parsed.data.source ?? (session ? 'sales_portal' : 'public_website'),
      actorUserId: session?.sub,
      actorRole: session?.roleCode,
    });

    return apiSuccess(created, 201, corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}

// Re-export helpers for admission route modularity check
export { admissionApplications, cohorts, programs, students, enrollments, convertAdmissionToEnrollment };
