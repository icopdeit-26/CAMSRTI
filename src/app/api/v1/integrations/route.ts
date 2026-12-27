import { eq, desc } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { withTenantTransaction } from '@/db/tenant-context';
import { featureFlags, integrationOutbox } from '@/db/schema';
import { apiError, apiSuccess, enforceRateLimit, getCorrelationId, getRequestSession } from '@/lib/http/api';
import { assertAuthenticated, assertMfaIfPrivileged, assertPermission } from '@/lib/security/rbac';
import { evaluateIntegrationReadiness } from '@/engines/integration-readiness';

export async function GET(request: Request) {
  const corr = getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session = await getRequestSession(request);
    assertAuthenticated(session); assertMfaIfPrivileged(session); assertPermission(session,'system:configure');
    return await withTenantTransaction(getDb(),session.tenantId,async db=>{
    const flags=await db.select({ flag:featureFlags.flagKey, enabled:featureFlags.isEnabled }).from(featureFlags);
    const outbox=await db.select({ id:integrationOutbox.id, target:integrationOutbox.targetSystem, event:integrationOutbox.eventType, status:integrationOutbox.status, reconciliationStatus:integrationOutbox.reconciliationStatus, createdAt:integrationOutbox.createdAt,attemptCount:integrationOutbox.attemptCount,nextAttemptAt:integrationOutbox.nextAttemptAt,remoteJournalId:integrationOutbox.remoteJournalId,lastError:integrationOutbox.lastError }).from(integrationOutbox).where(eq(integrationOutbox.tenantId,session.tenantId)).orderBy(desc(integrationOutbox.createdAt)).limit(100);
    return apiSuccess({ adapters:evaluateIntegrationReadiness(Object.fromEntries(flags.map(f=>[f.flag,f.enabled])),process.env),outbox },200,corr);
    });
  } catch(err) { return apiError(err,corr); }
}
