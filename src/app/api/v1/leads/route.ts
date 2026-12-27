import { withAtomicMutation } from '@/db/atomic';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {readAuthorizedTenantScopes,setTenantContext} from '@/db/tenant-context';
import { leads, campaigns, tenants } from '@/db/schema';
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
import { registerLeadWithDedup } from '@/engines/enterprise-workflows';
import { summarizePipelineStages } from '@/engines/sales-pipeline-summary';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'crm:view');

    const batches=await readAuthorizedTenantScopes(getDb(),session,'crm',async(tx,tenantId)=>({
      leads:await tx.select().from(leads).where(eq(leads.tenantId,tenantId)),
      campaigns:await tx.select().from(campaigns).where(eq(campaigns.tenantId,tenantId))
    }));
    const scopedLeads=batches.flatMap(b=>b.leads).sort((a,b)=>b.createdAt.getTime()-a.createdAt.getTime());
    return apiSuccess({leads:scopedLeads,campaigns:batches.flatMap(b=>b.campaigns),pipelineSummary:summarizePipelineStages(scopedLeads)},200,corrId);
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
  source: z.string().max(64).optional(),
  campaignId: z.string().uuid().optional(),
  // Optional public inquiry route flag
  publicInquiry: z.boolean().optional(),
});

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  let anonymous=false;
  try {
    enforceRateLimit(request, 'crm:lead');
    const body = await request.json();
    const parsed = createLeadSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid lead registration payload.', 'INVALID_LEAD_PAYLOAD');
    }

    const session = await getRequestSession(request);
    anonymous=!session;
    if(!session&&parsed.data.campaignId)throw new DomainValidationError('Authenticated campaign attribution required.','CAMPAIGN_AUTH_REQUIRED',403);
    return await withAtomicMutation(async db => {

    let targetTenantId = session?.tenantId;
    if (!session) {
      // Allow public registration/consultation inquiry to route to HQ tenant
      const [hqTenant] = await db.select().from(tenants).where(eq(tenants.isHeadquarters,true));
      if (!hqTenant) {
        throw new DomainValidationError('Headquarters tenant unavailable.', 'HQ_MISSING', 500);
      }
      targetTenantId = hqTenant.id;
    } else {
      assertMfaIfPrivileged(session);
      assertPermission(session, 'crm:create');
    }

    if(!targetTenantId)throw new DomainValidationError('Tenant required.','TENANT_REQUIRED',403);
    await setTenantContext(db,targetTenantId);
    const created = await registerLeadWithDedup(db, {
      tenantId: targetTenantId,
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      phone: parsed.data.phone,
      organizationName: parsed.data.organizationName,
      leadType: parsed.data.leadType,
      interestedProgramCode: parsed.data.interestedProgramCode,
      source: session ? parsed.data.source ?? 'sales_portal' : 'public_website',
      campaignId: parsed.data.campaignId,
      actorUserId: session?.sub,
      actorRole: session?.roleCode,
    });

    return session?apiSuccess(created,201,corrId):apiSuccess({received:true},202,corrId);
    });
  } catch (err) {
    if(anonymous&&err instanceof DomainValidationError&&err.code==='DUPLICATE_LEAD')return apiSuccess({received:true},202,corrId);
    return apiError(err, corrId);
  }
}

