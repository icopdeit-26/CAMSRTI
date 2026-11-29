import { withAtomicMutation } from '@/db/atomic';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { withTenantTransaction } from '@/db/tenant-context';
import { partners, partnerContracts, regionalOffices, tenants } from '@/db/schema';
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
  executiveReadScope,
} from '@/lib/security/rbac';
import { getExecutiveDashboardMetrics, onboardRegionalPartner } from '@/engines/enterprise-workflows';
import type { PartnerSettlementScheme } from '@/engines/finance-engine';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'partner:view');

    const db = getDb();
    const national=session.isHeadquarters && session.mfaVerified &&
      ['super_admin','academy_director','partner_manager'].includes(session.roleCode);
    const ids=national?(await db.select({id:tenants.id}).from(tenants).where(eq(tenants.status,'active'))).map(t=>t.id):[session.tenantId];
    const batches=[];
    for(const id of ids){
      batches.push(await withTenantTransaction(db,id,async tx=>({
        partners:await tx.select().from(partners).where(eq(partners.tenantId,id)),
        contracts:await tx.select().from(partnerContracts).where(eq(partnerContracts.tenantId,id)),
        offices:await tx.select().from(regionalOffices).where(eq(regionalOffices.tenantId,id)),
      })));
    }
    const allPartners=batches.flatMap(b=>b.partners),allContracts=batches.flatMap(b=>b.contracts),allOffices=batches.flatMap(b=>b.offices);
    const kpis=session.permissions.includes('executive:view')
      ? await getExecutiveDashboardMetrics(db,executiveReadScope(session)==='national'?null:session.tenantId)
      : null;

    return apiSuccess({ partners: allPartners, contracts: allContracts, offices: allOffices, kpis }, 200, corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}

const onboardSchema = z.object({
  partnerCode: z.string().min(3).max(40),
  legalEntityName: z.string().min(3),
  brandName: z.string().min(3),
  classifications: z.array(z.string()).min(1),
  regionalTerritory: z.string().min(2),
  regionCode: z.string().min(2).max(16),
  province: z.string().min(2),
  city: z.string().min(2),
  contactName: z.string().min(2),
  contactEmail: z.string().email(),
  contactPhone: z.string().optional(),
  revenueShareScheme: z.enum([
    'gross_pct',
    'eligible_net_collection_pct',
    'fixed_per_student',
    'fixed_per_class',
    'tiered',
    'delivery_fee',
    'profit_sharing',
    'hybrid',
  ]),
  revenueShareRate: z.union([z.number(), z.string()]),
  fixedFeeAmount: z.union([z.number(), z.string()]).optional(),
});

export async function POST(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'partner:create');

    if (!session.isHeadquarters || !session.mfaVerified || !['super_admin','academy_director','partner_manager'].includes(session.roleCode)) {
      throw new DomainValidationError(
        'Only National HQ may onboard and activate new regional partner tenants.',
        'HQ_AUTHORITY_REQUIRED',
        403
      );
    }

    const body = await request.json();
    const parsed = onboardSchema.safeParse(body);
    if (!parsed.success) {
      throw new DomainValidationError('Invalid partner onboarding payload.', 'INVALID_PAYLOAD');
    }

    return await withAtomicMutation(async db => {
    const result = await onboardRegionalPartner(db, {
      ...parsed.data,
      revenueShareScheme: parsed.data.revenueShareScheme as PartnerSettlementScheme,
      actorUserId: session.sub,
      actorRole: session.roleCode,
    });

    return apiSuccess(result, 201, corrId);
    });
  } catch (err) {
    return apiError(err, corrId);
  }
}
