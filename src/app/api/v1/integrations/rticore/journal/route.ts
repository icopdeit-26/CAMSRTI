import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { withTenantTransaction } from '@/db/tenant-context';
import { journalEntries, journalLines, integrationOutbox } from '@/db/schema';
import { validateBalancedJournal } from '@/engines/finance-engine';
import { apiError, apiSuccess, enforceRateLimit, getCorrelationId, getRequestSession, DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated, assertMfaIfPrivileged, assertPermission } from '@/lib/security/rbac';
import { D } from '@/lib/money';

// Export contract for reviewed RTICore mapping, NOT a remote posting action.
export async function GET(request: Request) {
  const corr=getCorrelationId(request);
  try {
    enforceRateLimit(request);
    const session=await getRequestSession(request);
    assertAuthenticated(session);assertMfaIfPrivileged(session);assertPermission(session,'finance:view');
    const parsed=z.string().uuid().safeParse(new URL(request.url).searchParams.get('journalId'));
    if(!parsed.success)throw new DomainValidationError('Valid journalId required.','INVALID_JOURNAL_ID');
    return await withTenantTransaction(getDb(),session.tenantId,async db=>{
    const [journal]=await db.select().from(journalEntries).where(and(eq(journalEntries.id,parsed.data),eq(journalEntries.tenantId,session.tenantId)));
    if(!journal||journal.status!=='posted')throw new DomainValidationError('Posted journal not found.','JOURNAL_NOT_FOUND',404);
    const lines=await db.select({accountCode:journalLines.accountCode,costCenterId:journalLines.costCenterId,debitAmount:journalLines.debitAmount,creditAmount:journalLines.creditAmount}).from(journalLines).where(eq(journalLines.journalEntryId,journal.id));
    const totals=validateBalancedJournal(lines);
    if(!D(totals.totalDebit).eq(D(journal.totalDebit))||!D(totals.totalCredit).eq(D(journal.totalCredit)))throw new DomainValidationError('Journal header/line totals mismatch.','RECONCILIATION_MISMATCH',409);
    const [outbox]=await db.select({idempotencyKey:integrationOutbox.idempotencyKey,status:integrationOutbox.status}).from(integrationOutbox).where(and(eq(integrationOutbox.tenantId,session.tenantId),eq(integrationOutbox.idempotencyKey,`OUTBOX-JRN-${journal.id}`)));
    return apiSuccess({schemaVersion:'cams-journal-export/1',sourceSystem:'CAMSRTI',tenantId:journal.tenantId,journalId:journal.id,journalNumber:journal.journalNumber,period:journal.periodCode,currency:'IDR',sourceType:journal.sourceType,totalDebit:totals.totalDebit,totalCredit:totals.totalCredit,lines,outbox:outbox??null,remotePosting:'not_attempted'},200,corr);
    });
  }catch(err){return apiError(err,corr);}
}
