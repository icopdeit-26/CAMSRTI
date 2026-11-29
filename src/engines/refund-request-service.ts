import { withAtomicDatabaseMutation } from '@/db/atomic';
import { and, eq } from 'drizzle-orm';
import type { AppDatabase } from '@/db/client';
import { accountingPeriods, invoices, enrollments, refunds } from '@/db/schema';
import { D,roundMoney } from '@/lib/money';
import { DomainValidationError } from '@/lib/http/api';
import { assertNoSelfApproval } from '@/lib/security/rbac';
import { recordAuditEvent } from '@/lib/security/audit';
import { postBalancedJournalEntry } from './operations-service';

export function assertFullDeferredRefund(invoice:{invoiceStatus:string;revenueRecognitionStatus:string;paidAmount:string;totalAmount:string},amount:string|number) {
  if(invoice.invoiceStatus!=='paid'||invoice.revenueRecognitionStatus!=='deferred'||!D(amount).gt(0)||!D(amount).eq(D(invoice.totalAmount))||!D(invoice.paidAmount).eq(D(invoice.totalAmount)))throw new DomainValidationError('Only full refund of settled, deferred tuition is supported; partial and recognized revenue require separate accounting policy.','REFUND_POLICY_REQUIRED',409);
}
async function checkRefundable(db:AppDatabase,tenantId:string,invoiceId:string,amount:string|number) {
  const [invoice]=await db.select().from(invoices).where(and(eq(invoices.id,invoiceId),eq(invoices.tenantId,tenantId)));
  if(!invoice||invoice.invoiceType!=='student_tuition'||!invoice.enrollmentId)throw new DomainValidationError('Tuition invoice not found.','INVOICE_NOT_FOUND',404);
  assertFullDeferredRefund(invoice,amount);
  const [enrollment]=await db.select().from(enrollments).where(and(eq(enrollments.id,invoice.enrollmentId),eq(enrollments.tenantId,tenantId)));
  if(!enrollment||enrollment.status!=='active'||enrollment.paymentStatus!=='paid')throw new DomainValidationError('Active paid enrollment required; graduated or other enrollment needs separate review.','REFUND_ENROLLMENT_INVALID',409);
  return {invoice,enrollment};
}
export async function requestRefund(db:AppDatabase,p:{tenantId:string;invoiceId:string;amount:number;reason:string;actorId:string;role:string}) {
  return withAtomicDatabaseMutation(db, async db => {
  const {invoice}=await checkRefundable(db,p.tenantId,p.invoiceId,p.amount);
  const prior=await db.select().from(refunds).where(eq(refunds.invoiceId,invoice.id));
  if(prior.some(r=>r.status!=='rejected'))throw new DomainValidationError('Existing refund request or transaction.','REFUND_EXISTS',409);
  const [row]=await db.insert(refunds).values({tenantId:p.tenantId,invoiceId:invoice.id,enrollmentId:invoice.enrollmentId,refundNumber:'REF-'+crypto.randomUUID(),refundAmount:roundMoney(p.amount),reason:p.reason,status:'requested',requestedBy:p.actorId}).returning();
  await recordAuditEvent(db,{tenantId:p.tenantId,actorUserId:p.actorId,actorRole:p.role,action:'finance.refund.requested',entityType:'refund',entityId:row?.id,payload:{invoiceId:invoice.id,amount:roundMoney(p.amount)}});
  return row;
  });
}
export async function approveRefund(db:AppDatabase,p:{tenantId:string;refundId:string;actorId:string;role:string}) {
  return withAtomicDatabaseMutation(db, async db => {
  const [row]=await db.select().from(refunds).where(and(eq(refunds.id,p.refundId),eq(refunds.tenantId,p.tenantId)));
  if(!row||row.status!=='requested')throw new DomainValidationError('Requested refund not found.','REFUND_NOT_REQUESTED',409);
  assertNoSelfApproval(p.actorId,row.requestedBy,'refund');
  await checkRefundable(db,p.tenantId,row.invoiceId,row.refundAmount);
  const [updated]=await db.update(refunds).set({status:'approved',approvedBy:p.actorId}).where(eq(refunds.id,row.id)).returning();
  await recordAuditEvent(db,{tenantId:p.tenantId,actorUserId:p.actorId,actorRole:p.role,action:'finance.refund.approved',entityType:'refund',entityId:row.id,payload:{amount:row.refundAmount}});
  return updated;
  });
}
export async function confirmRefundDisbursement(db:AppDatabase,p:{tenantId:string;refundId:string;actorId:string;role:string;bankReference:string}) {
  return withAtomicDatabaseMutation(db, async db => {
  const [row]=await db.select().from(refunds).where(and(eq(refunds.id,p.refundId),eq(refunds.tenantId,p.tenantId)));
  if(!row||row.status!=='approved'||!row.approvedBy)throw new DomainValidationError('Approved refund required.','REFUND_NOT_APPROVED',409);
  assertNoSelfApproval(p.actorId,row.requestedBy,'refund disbursement');
  const {invoice,enrollment}=await checkRefundable(db,p.tenantId,row.invoiceId,row.refundAmount);
  const periodCode=new Date().toISOString().slice(0,7);
  const [period]=await db.select().from(accountingPeriods).where(and(eq(accountingPeriods.tenantId,p.tenantId),eq(accountingPeriods.periodCode,periodCode)));
  if(!period||period.isLocked)throw new DomainValidationError('Open accounting period required.','ACCOUNTING_PERIOD_REQUIRED',423);
  const [duplicate]=await db.select().from(refunds).where(eq(refunds.disbursementReference,p.bankReference));
  if(duplicate)throw new DomainValidationError('Disbursement reference already used.','DUPLICATE_BANK_REFERENCE',409);
  await postBalancedJournalEntry(db,{tenantId:p.tenantId,periodCode,sourceType:'refund',sourceId:row.id,description:'Confirmed tuition refund '+row.refundNumber,createdBy:row.requestedBy,approvedBy:row.approvedBy,lines:[{accountCode:'2301-DEFERRED-REVENUE',debitAmount:row.refundAmount,creditAmount:'0.00'},{accountCode:'1101-CASH-BANK',debitAmount:'0.00',creditAmount:row.refundAmount}]});
  await db.update(invoices).set({invoiceStatus:'refunded',revenueRecognitionStatus:'reversed',paidAmount:'0.00'}).where(eq(invoices.id,invoice.id));
  await db.update(enrollments).set({paymentStatus:'refunded',status:'refunded'}).where(eq(enrollments.id,enrollment.id));
  const [updated]=await db.update(refunds).set({status:'processed',disbursementReference:p.bankReference,processedAt:new Date()}).where(eq(refunds.id,row.id)).returning();
  await recordAuditEvent(db,{tenantId:p.tenantId,actorUserId:p.actorId,actorRole:p.role,action:'finance.refund.disbursement_confirmed',entityType:'refund',entityId:row.id,payload:{amount:row.refundAmount}});
  return updated;
  });
}

export async function rejectRefund(db:AppDatabase,p:{tenantId:string;refundId:string;actorId:string;role:string;reason:string}) {
  return withAtomicDatabaseMutation(db, async db => {
  const reason=p.reason.trim();
  if(reason.length<5||reason.length>1000)throw new DomainValidationError('Rejection reason required.','REFUND_REJECTION_REASON_REQUIRED');
  const [row]=await db.select().from(refunds).where(and(eq(refunds.id,p.refundId),eq(refunds.tenantId,p.tenantId)));
  if(!row||row.status!=='requested')throw new DomainValidationError('Requested refund not found.','REFUND_NOT_REQUESTED',409);
  assertNoSelfApproval(p.actorId,row.requestedBy,'refund rejection');
  const [updated]=await db.update(refunds).set({status:'rejected'}).where(and(eq(refunds.id,row.id),eq(refunds.tenantId,p.tenantId),eq(refunds.status,'requested'))).returning();
  if(!updated)throw new DomainValidationError('Refund request changed.','REFUND_REVIEW_CONFLICT',409);
  await recordAuditEvent(db,{tenantId:p.tenantId,actorUserId:p.actorId,actorRole:p.role,action:'finance.refund.rejected',entityType:'refund',entityId:row.id,payload:{reason}});
  return updated;
  });
}
