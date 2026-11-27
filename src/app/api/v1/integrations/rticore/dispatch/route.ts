import { and,eq,asc } from 'drizzle-orm';
import { z } from 'zod';
import { withAtomicMutation } from '@/db/atomic';
import { featureFlags,integrationOutbox,journalEntries,journalLines } from '@/db/schema';
import { apiError,apiSuccess,enforceRateLimit,getCorrelationId,getRequestSession,DomainValidationError } from '@/lib/http/api';
import { assertAuthenticated,assertMfaIfPrivileged,assertPermission } from '@/lib/security/rbac';
import { recordAuditEvent } from '@/lib/security/audit';
import { journalEnvelope,envelopeHash,DockingError } from '@/engines/cams-journal-contract';
import { MAX_ATTEMPTS,retryDelay,validateReceipt,destination } from '@/engines/rticore-dispatch-policy';

const schema=z.object({action:z.enum(['dispatch','reconcile','reset_retry']),outboxId:z.string().uuid(),reason:z.string().trim().min(12).max(500).optional()});
export async function POST(request:Request){
 const corr=getCorrelationId(request);
 try{
  enforceRateLimit(request,'finance:docking');const session=await getRequestSession(request);assertAuthenticated(session);assertMfaIfPrivileged(session);assertPermission(session,'finance:post');
  if(process.env.FEATURE_RTICORE_FINANCE_SYNC!=='true')throw new DomainValidationError('Integration disabled.','INTEGRATION_DISABLED',503);
  const token=process.env.RTICORE_FINANCE_API_TOKEN;if(!token||token.length<32)throw new DomainValidationError('Service credential not configured.','INTEGRATION_CONFIGURATION_REQUIRED',503);
  const url=destination(process.env.RTICORE_FINANCE_API_URL);
  const parsed=schema.safeParse(await request.json());if(!parsed.success)throw new DomainValidationError('Invalid integration action.','INVALID_ACTION');
  const {action,outboxId,reason}=parsed.data;
  const scope=and(eq(integrationOutbox.id,outboxId),eq(integrationOutbox.tenantId,session.tenantId),eq(integrationOutbox.targetSystem,'rticore_finance'));
  const context=await withAtomicMutation(async db=>{
   const [flag]=await db.select().from(featureFlags).where(eq(featureFlags.flagKey,'FEATURE_RTICORE_FINANCE_SYNC'));
   if(!flag?.isEnabled)throw new DomainValidationError('Integration disabled.','INTEGRATION_DISABLED',503);
   const [row]=await db.select().from(integrationOutbox).where(scope);
   if(!row||!row.idempotencyKey.startsWith('OUTBOX-JRN-'))throw new DomainValidationError('Journal outbox not found.','OUTBOX_NOT_FOUND',404);
   if(action==='reset_retry'){
    assertPermission(session,'system:configure');
    const abandonedFinalAttempt=row.status==='dispatching'&&row.attemptCount>=MAX_ATTEMPTS&&!!row.leaseExpiresAt&&row.leaseExpiresAt<=new Date();
    if((row.status!=='dead_letter'&&!abandonedFinalAttempt)||!reason)throw new DomainValidationError('Dead letter and reason required.','RESET_NOT_ALLOWED',409);
    await db.update(integrationOutbox).set({status:'failed',attemptCount:0,nextAttemptAt:null,lastError:null,leaseToken:null,leaseExpiresAt:null}).where(scope);
    await recordAuditEvent(db,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'integration.rticore.retry_reset',entityType:'integration_outbox',entityId:row.id,payload:{reason,abandonedFinalAttempt}});
    return {reset:true as const};
   }
   const journalId=row.idempotencyKey.slice('OUTBOX-JRN-'.length);
   if(!z.string().uuid().safeParse(journalId).success)throw new DomainValidationError('Invalid journal reference.','JOURNAL_NOT_FOUND',409);
   const [journal]=await db.select().from(journalEntries).where(and(eq(journalEntries.id,journalId),eq(journalEntries.tenantId,session.tenantId),eq(journalEntries.status,'posted')));
   if(!journal)throw new DomainValidationError('Posted journal required.','JOURNAL_NOT_FOUND',409);
   const lines=await db.select({accountCode:journalLines.accountCode,costCenterId:journalLines.costCenterId,debitAmount:journalLines.debitAmount,creditAmount:journalLines.creditAmount}).from(journalLines).where(eq(journalLines.journalEntryId,journal.id)).orderBy(asc(journalLines.id));
   const envelope=journalEnvelope({schemaVersion:'cams-journal/1',sourceSystem:'CAMSRTI',tenantId:journal.tenantId,journalId:journal.id,idempotencyKey:row.idempotencyKey,period:journal.periodCode,currency:'IDR',sourceType:journal.sourceType,journalNumber:journal.journalNumber,lines,totalDebit:journal.totalDebit,totalCredit:journal.totalCredit});
   const payloadHash=envelopeHash(envelope);
   if(row.payloadHash&&row.payloadHash!==payloadHash)throw new DomainValidationError('Local journal changed after dispatch.','PAYLOAD_HASH_MISMATCH',409);
   const now=new Date();
   if(row.leaseExpiresAt&&row.leaseExpiresAt>now)throw new DomainValidationError('Dispatch already in progress.','DISPATCH_BUSY',409);
   if(action==='dispatch'){
    if(!['pending','disabled_by_flag','failed','dispatching'].includes(row.status)||row.attemptCount>=MAX_ATTEMPTS||(row.nextAttemptAt&&row.nextAttemptAt>now))throw new DomainValidationError('Outbox is not eligible for retry.','RETRY_NOT_DUE',409);
   }else if(row.status!=='acknowledged')throw new DomainValidationError('Acknowledgement required before reconciliation.','ACK_REQUIRED',409);
   const leaseToken=crypto.randomUUID(),attempt=action==='dispatch'?row.attemptCount+1:row.attemptCount;
   await db.update(integrationOutbox).set({status:action==='dispatch'?'dispatching':row.status,attemptCount:attempt,payloadHash,leaseToken,leaseExpiresAt:new Date(now.getTime()+60000)}).where(scope);
   return {reset:false as const,leaseToken,attempt,envelope,payloadHash,previousReceipt:row.externalReference};
  });
  if(context.reset)return apiSuccess({status:'failed',retryReset:true},200,corr);
  const expected={tenantId:context.envelope.tenantId,journalId:context.envelope.journalId,idempotencyKey:context.envelope.idempotencyKey,payloadHash:context.payloadHash};
  let ack:ReturnType<typeof validateReceipt>|undefined;let failure:string|null=null;let permanent=false;
  try{
   const target=new URL(url);if(action==='reconcile')target.searchParams.set('idempotencyKey',expected.idempotencyKey);
   const res=await fetch(target,{method:action==='dispatch'?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:action==='dispatch'?JSON.stringify(context.envelope):undefined,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
   if(!res.ok){failure='REMOTE_HTTP_'+res.status;permanent=[400,401,403,409,413,422].includes(res.status);}
   else{const raw=await res.json();ack=validateReceipt(raw,expected);if(context.previousReceipt&&context.previousReceipt!==ack.receiptId)throw new DockingError('RECEIPT_CHANGED');}
  }catch(e){failure=e instanceof DockingError?e.code:'REMOTE_UNAVAILABLE';permanent=e instanceof DockingError;}
  return await withAtomicMutation(async db=>{
   const [row]=await db.select().from(integrationOutbox).where(and(scope,eq(integrationOutbox.leaseToken,context.leaseToken)));
   if(!row)throw new DomainValidationError('Lease expired; retry safely with same key.','LEASE_LOST',409);
   const done=new Date();
   if(failure||!ack){
    const dead=action==='dispatch'&&(permanent||context.attempt>=MAX_ATTEMPTS);
    const status=action==='reconcile'?'acknowledged':dead?'dead_letter':'failed';
    await db.update(integrationOutbox).set({status,lastError:failure??'INVALID_ACK',nextAttemptAt:action==='dispatch'&&!dead?new Date(done.getTime()+retryDelay(context.attempt)):null,leaseToken:null,leaseExpiresAt:null}).where(scope);
    await recordAuditEvent(db,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'integration.rticore.failed',entityType:'integration_outbox',entityId:row.id,payload:{action,status,attempt:context.attempt,code:failure}});
    return apiSuccess({status,error:failure,attempt:context.attempt},202,corr);
   }
   await db.update(integrationOutbox).set({status:'acknowledged',externalReference:ack.receiptId,reconciliationStatus:ack.status==='received'?'unreconciled':ack.status,remoteJournalId:ack.remoteJournalId,lastError:null,nextAttemptAt:null,leaseToken:null,leaseExpiresAt:null,processedAt:done}).where(scope);
   await recordAuditEvent(db,{tenantId:session.tenantId,actorUserId:session.sub,actorRole:session.roleCode,action:'integration.rticore.acknowledged',entityType:'integration_outbox',entityId:row.id,payload:{action,status:ack.status,receiptId:ack.receiptId}});
   return apiSuccess({status:'acknowledged',reconciliationStatus:ack.status,receiptId:ack.receiptId,remoteJournalId:ack.remoteJournalId},200,corr);
  });
 }catch(e){return apiError(e instanceof DockingError?new DomainValidationError(e.code,e.code,e.status):e,corr);}
}
