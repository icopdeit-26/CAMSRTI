import { getDb } from '@/db/client';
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
    return apiSuccess(metrics, 200, corrId);
  } catch (err) {
    return apiError(err, corrId);
  }
}
