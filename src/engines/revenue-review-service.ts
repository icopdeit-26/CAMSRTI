import {and,eq,inArray} from 'drizzle-orm';
import type {AppDatabase} from '@/db/client';
import {withAtomicDatabaseMutation} from '@/db/atomic';
import {setTenantContext} from '@/db/tenant-context';
import {approvalWorkflows,invoices,enrollments,cohorts,graduationRecords,refunds,payments,journalEntries,journalLines} from '@/db/schema';
import {D} from '@/lib/money';
import {DomainValidationError} from '@/lib/http/api';
import {assertNoSelfApproval} from '@/lib/security/rbac';
import {recordAuditEvent} from '@/lib/security/audit';
import {reviewableRevenueAmount,assertDeferredJournal,assertSettledPaymentEvidence} from './revenue-review-policy';
const key='tuition_revenue_review';
async function evidence(db:AppDatabase,tenantId:string,invoiceId:string){
 const [inv]=await db.select().from(invoices).where(and(eq(invoices.tenantId,tenantId),eq(invoices.id,invoiceId)));
 if(!inv?.enrollmentId||!inv.studentId||!inv.cohortId)throw new DomainValidationError('Linked tuition invoice required.','REVENUE_INVOICE_REQUIRED',409);
 const [enr]=await db.select().from(enrollments).where(and(eq(enrollments.tenantId,tenantId),eq(enrollments.id,inv.enrollmentId),eq(enrollments.studentId,inv.studentId),eq(enrollments.cohortId,inv.cohortId)));
 if(!enr||enr.status!=='completed'||enr.paymentStatus!=='paid')throw new DomainValidationError('Completed paid enrollment required for this limited review workflow.','REVENUE_COMPLETION_REQUIRED',409);
 const [cohort]=await db.select().from(cohorts).where(and(eq(cohorts.tenantId,tenantId),eq(cohorts.id,enr.cohortId),eq(cohorts.programId,enr.programId)));
 const now=new Date();
 if(!cohort||!['completed','closed'].includes(cohort.status)||cohort.endDate>now)throw new DomainValidationError('Completed cohort required.','REVENUE_COMPLETION_REQUIRED',409);
 const grad=await db.select().from(graduationRecords).where(and(eq(graduationRecords.tenantId,tenantId),eq(graduationRecords.enrollmentId,enr.id),eq(graduationRecords.studentId,enr.studentId),eq(graduationRecords.cohortId,enr.cohortId),eq(graduationRecords.programId,enr.programId)));
 if(grad.length!==1||grad[0]?.eligibilityStatus!=='graduated'||!grad[0].tuitionCleared||!grad[0].approvedBy||!grad[0].graduatedAt||grad[0].graduatedAt>now)throw new DomainValidationError('Verified graduation record required.','REVENUE_COMPLETION_REQUIRED',409);
 const amount=reviewableRevenueAmount(inv,enr.netTuition);
 const tenantPayments=await db.select().from(payments).where(eq(payments.tenantId,tenantId));
 const paymentIds=tenantPayments.filter(p=>p.invoiceId===inv.id).map(p=>p.id);
 const paymentJournals=paymentIds.length?await db.select().from(journalEntries).where(and(eq(journalEntries.tenantId,tenantId),eq(journalEntries.sourceType,'tuition_payment'),inArray(journalEntries.sourceId,paymentIds))):[];
 const paymentJournalIds=paymentJournals.map(j=>j.id);
 const paymentReversals=paymentJournalIds.length?await db.select().from(journalEntries).where(and(eq(journalEntries.tenantId,tenantId),inArray(journalEntries.reversesJournalId,paymentJournalIds))):[];
 const paymentLines=paymentJournalIds.length?await db.select().from(journalLines).where(inArray(journalLines.journalEntryId,paymentJournalIds)):[];
 assertSettledPaymentEvidence(inv,amount,tenantPayments,[...paymentJournals,...paymentReversals.filter(r=>!paymentJournalIds.includes(r.id))],paymentLines);
 const rs=await db.select().from(refunds).where(and(eq(refunds.tenantId,tenantId),eq(refunds.invoiceId,inv.id)));
 if(rs.some(r=>r.status!=='rejected'))throw new DomainValidationError('Refund conflict requires separate review.','REVENUE_REFUND_CONFLICT',409);
 const js=await db.select().from(journalEntries).where(and(eq(journalEntries.tenantId,tenantId),eq(journalEntries.sourceId,inv.id)));
 const originals=js.filter(j=>j.sourceType==='tuition_invoice');
 if(originals.length!==1||originals[0]?.status!=='posted'||originals[0]?.reversesJournalId!==null||!D(originals[0].totalDebit).eq(D(amount))||!D(originals[0].totalCredit).eq(D(amount))||js.some(j=>j.sourceType==='revenue_recognition'))throw new DomainValidationError('Unique unreconciled deferred tuition journal required.','DEFERRED_JOURNAL_REQUIRED',409);
 const original=originals[0]!;
 const reversals=await db.select({id:journalEntries.id}).from(journalEntries).where(and(eq(journalEntries.tenantId,tenantId),eq(journalEntries.reversesJournalId,original.id)));
 if(reversals.length)throw new DomainValidationError('Original journal has reversal evidence.','DEFERRED_JOURNAL_REQUIRED',409);
 const lines=await db.select().from(journalLines).where(eq(journalLines.journalEntryId,original.id));
 assertDeferredJournal(lines,amount);
 return {amount,invoiceId:inv.id,originalJournalId:original.id,graduationId:grad[0].id};
}
export async function requestRevenueReview(db:AppDatabase,p:{tenantId:string;invoiceId:string;policyReference:string;evidenceReference:string;actorId:string;role:string}){
 return withAtomicDatabaseMutation(db,async tx=>{
  await setTenantContext(tx,p.tenantId);
  const e=await evidence(tx,p.tenantId,p.invoiceId);
  const prior=await tx.select().from(approvalWorkflows).where(and(eq(approvalWorkflows.tenantId,p.tenantId),eq(approvalWorkflows.workflowKey,key),eq(approvalWorkflows.entityId,p.invoiceId)));
  if(prior.some(r=>r.status!=='rejected'))throw new DomainValidationError('Existing revenue review.','REVENUE_REVIEW_EXISTS',409);
  const [row]=await tx.insert(approvalWorkflows).values({tenantId:p.tenantId,workflowKey:key,entityType:'invoice',entityId:p.invoiceId,currentStage:'finance_review',status:'pending',requestedBy:p.actorId,amount:e.amount,history:[{stage:'finance_review',action:'requested',actorId:p.actorId,notes:JSON.stringify({policyReference:p.policyReference,evidenceReference:p.evidenceReference,originalJournalId:e.originalJournalId,graduationId:e.graduationId}),timestamp:new Date().toISOString()}]}).returning();
  if(!row)throw new Error('Review request not persisted');
  await recordAuditEvent(tx,{tenantId:p.tenantId,actorUserId:p.actorId,actorRole:p.role,action:'finance.revenue_review.requested',entityType:'approval_workflow',entityId:row.id,payload:{...e,policyReference:p.policyReference,evidenceReference:p.evidenceReference,nonPosting:true}});
  return row;
 });
}
export async function reviewRevenueProposal(db:AppDatabase,p:{tenantId:string;reviewId:string;decision:'reviewed'|'rejected';notes:string;actorId:string;role:string}){
 return withAtomicDatabaseMutation(db,async tx=>{
  await setTenantContext(tx,p.tenantId);
  const [row]=await tx.select().from(approvalWorkflows).where(and(eq(approvalWorkflows.id,p.reviewId),eq(approvalWorkflows.tenantId,p.tenantId),eq(approvalWorkflows.workflowKey,key)));
  if(!row||row.status!=='pending'||row.entityType!=='invoice'||!row.amount)throw new DomainValidationError('Pending revenue review required.','REVENUE_REVIEW_NOT_FOUND',409);
  assertNoSelfApproval(p.actorId,row.requestedBy,'revenue proposal');
  if(p.decision==='reviewed'){
   const e=await evidence(tx,p.tenantId,row.entityId);
   const saved=JSON.parse(row.history[0]?.notes??'{}') as {originalJournalId?:string;graduationId?:string};
   if(!D(row.amount).eq(D(e.amount))||saved.originalJournalId!==e.originalJournalId||saved.graduationId!==e.graduationId)throw new DomainValidationError('Revenue evidence changed.','REVENUE_REVIEW_STALE',409);
  }
  const [updated]=await tx.update(approvalWorkflows).set({status:p.decision,currentStage:p.decision==='reviewed'?'policy_authorization_required':'rejected',history:[...row.history,{stage:'finance_review',action:p.decision,actorId:p.actorId,notes:p.notes,timestamp:new Date().toISOString()}],updatedAt:new Date()}).where(and(eq(approvalWorkflows.id,row.id),eq(approvalWorkflows.tenantId,p.tenantId),eq(approvalWorkflows.status,'pending'))).returning();
  if(!updated)throw new DomainValidationError('Review state changed.','REVENUE_REVIEW_STALE',409);
  await recordAuditEvent(tx,{tenantId:p.tenantId,actorUserId:p.actorId,actorRole:p.role,action:'finance.revenue_review.'+p.decision,entityType:'approval_workflow',entityId:row.id,payload:{invoiceId:row.entityId,amount:row.amount,notes:p.notes,nonPosting:true}});
  return updated;
 });
}
