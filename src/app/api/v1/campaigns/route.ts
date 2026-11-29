import { withAtomicMutation } from '@/db/atomic';
import { z } from 'zod';
import { eq, desc } from 'drizzle-orm';
import { getDb } from '@/db/client';
import {withTenantTransaction,setTenantContext} from '@/db/tenant-context';
import { campaigns } from '@/db/schema';
import { apiError, apiSuccess, enforceRateLimit, getCorrelationId, getRequestSession, DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated, assertMfaIfPrivileged, assertPermission } from '@/lib/security/rbac';
import { recordAuditEvent } from '@/lib/security/audit';
import { readCampaignMetrics } from '@/engines/campaign-attribution';
import { registerBusinessProposal,readBusinessProposalOwners,transitionBusinessProposal,assertBusinessProposalMaker } from '@/engines/business-approval';

const campaignSchema = z.object({
  code: z.string().trim().min(3).max(64).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().min(3).max(200),
  channel: z.enum(['digital','campus_roadshow','corporate_event','referral','organic']),
  budgetAmount: z.number().finite().min(0).max(1e12),
});

export async function GET(request: Request) {
  const corr = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'crm:view');
    const rows = await withTenantTransaction(getDb(),session.tenantId,async db=>{
      const scoped=await db.select().from(campaigns).where(eq(campaigns.tenantId,session.tenantId)).orderBy(desc(campaigns.createdAt)).limit(100);
      const metrics=await readCampaignMetrics(db,session.tenantId,scoped.map(row=>row.id));
      const owners=await readBusinessProposalOwners(db,session,'campaign');
      return scoped.map(row=>({...row,metrics:metrics.get(row.id),...owners.get(row.id)}));
    });
    return apiSuccess(rows, 200, corr);
  } catch (err) { return apiError(err, corr); }
}

export async function POST(request: Request) {
  const corr = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertBusinessProposalMaker(session,'campaign');
    const parsed = campaignSchema.safeParse(await request.json());
    if (!parsed.success) throw new DomainValidationError('Invalid campaign details.', 'INVALID_CAMPAIGN');
    return await withAtomicMutation(async db => {
    await setTenantContext(db,session.tenantId);
    const [created] = await db.insert(campaigns).values({
      ...parsed.data, code: parsed.data.code.toUpperCase(), tenantId: session.tenantId,
      budgetAmount: parsed.data.budgetAmount.toFixed(2), status: 'draft',
    }).onConflictDoNothing().returning();
    if (!created) throw new DomainValidationError('Campaign code already exists.', 'CAMPAIGN_EXISTS', 409);
    await registerBusinessProposal(db,session,'campaign',created.id,created.budgetAmount);
    await recordAuditEvent(db, {
      tenantId: session.tenantId, actorUserId: session.sub, actorRole: session.roleCode,
      action: 'marketing.campaign.created', entityType: 'campaign', entityId: created.id,
      payload: { code: created.code, status: created.status },
    });
    return apiSuccess(created, 201, corr);
    });
  } catch (err) { return apiError(err, corr); }
}

export async function PATCH(request: Request) {
 const corr=getCorrelationId(request);
 try{
  enforceRateLimit(request);
  const session=await getRequestSession(request);assertAuthenticated(session);
  const parsed=z.object({id:z.string().uuid(),action:z.enum(['submit','approve','reject','archive']).optional(),status:z.literal('archived').optional(),reason:z.string().max(500).optional()}).strict().safeParse(await request.json());
  if(!parsed.success||(!parsed.data.action&&!parsed.data.status)||(parsed.data.action&&parsed.data.status))throw new DomainValidationError('Invalid campaign action','INVALID_CAMPAIGN');
  return apiSuccess(await transitionBusinessProposal(getDb(),session,'campaign',parsed.data.id,parsed.data.action??'archive',parsed.data.reason),200,corr);
 }catch(err){return apiError(err,corr);}
}
