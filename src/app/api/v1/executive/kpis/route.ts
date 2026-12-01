import { getDb } from '@/db/client';
import { eq } from 'drizzle-orm';
import { organizations, tenants } from '@/db/schema';
import {
  apiError,
  apiSuccess,
  enforceRateLimit,
  getCorrelationId,
  getRequestSession,
} from '@/lib/http/api';
import {
  assertAuthenticated,
  assertMfaIfPrivileged,
  assertPermission,
  executiveReadScope,
} from '@/lib/security/rbac';
import { getExecutiveDashboardMetrics } from '@/engines/enterprise-workflows';

export async function GET(request: Request) {
  const corrId = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session);
    assertMfaIfPrivileged(session);
    assertPermission(session, 'executive:view');

    const db = getDb();
    const scopeTenant = executiveReadScope(session)==='national' ? null : session.tenantId;
    const metrics = await getExecutiveDashboardMetrics(db, scopeTenant);
    const organizationDirectory=await db.select({id:organizations.id,code:organizations.code,name:organizations.name,orgType:organizations.orgType,province:organizations.province,city:organizations.city,status:organizations.status}).from(organizations).innerJoin(tenants,eq(tenants.organizationId,organizations.id)).where(scopeTenant===null?eq(tenants.status,'active'):eq(tenants.id,scopeTenant));
    return apiSuccess({...metrics,organizationDirectory}, 200, corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}
