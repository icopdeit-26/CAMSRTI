import { and, eq, inArray } from 'drizzle-orm';
import { withAtomicDatabaseMutation } from '@/db/atomic';
import { assertTrainerPaymentAmount } from './trainer-payment-policy';
import type { AppDatabase } from '@/db/client';
import { accountingPeriods, chartOfAccounts, journalEntries, trainerFeeCalculations, trainerPayments, trainers } from '@/db/schema';
import { D,roundMoney } from '@/lib/money';
import { DomainValidationError } from '@/lib/http/api';
import { assertNoSelfApproval } from '@/lib/security/rbac';
import { recordAuditEvent } from '@/lib/security/audit';
import { postBalancedJournalEntry } from './operations-service';
import { recordTrainerPayment } from './trainer-service';
import type { JournalLineInput } from './finance-engine';

async function requirePostingConfig(db:AppDatabase,tenantId:string,lines:JournalLineInput[]) {
  const periodCode=new Date().toISOString().slice(0,7);
  const [period]=await db.select().from(accountingPeriods).where(and(eq(accountingPeriods.tenantId,tenantId),eq(accountingPeriods.periodCode,periodCode)));
  if(!period||period.isLocked)throw new DomainValidationError('Configured open accounting period required.','ACCOUNTING_PERIOD_REQUIRED',423);
  const codes=[...new Set(lines.map(l=>l.accountCode))];
  const accounts=await db.select().from(chartOfAccounts).where(and(inArray(chartOfAccounts.accountCode,codes),eq(chartOfAccounts.isActive,true)));
  if(accounts.length!==codes.length)throw new DomainValidationError('Active chart of accounts mapping required.','COA_MAPPING_REQUIRED',409);
  return periodCode;
}
export async function postTrainerPayable(db:AppDatabase,p:{feeId:string;tenantId:string;actorId:string;role:string}) {
  return withAtomicDatabaseMutation(db,async db=>{
  const [fee]=await db.select().from(trainerFeeCalculations).where(and(eq(trainerFeeCalculations.id,p.feeId),eq(trainerFeeCalculations.tenantId,p.tenantId)));
  if(!fee||fee.status!=='approved'||!fee.approvedBy||!fee.submittedBy)throw new DomainValidationError('Approved fee required.','APPROVED_FEE_REQUIRED',409);
  assertNoSelfApproval(p.actorId,fee.submittedBy,'trainer payable');
  const [trainer]=await db.select().from(trainers).where(eq(trainers.id,fee.trainerId));
  assertNoSelfApproval(p.actorId,trainer?.userId,'trainer payable');
  const [prior]=await db.select().from(journalEntries).where(and(eq(journalEntries.tenantId,p.tenantId),eq(journalEntries.sourceType,'trainer_payable'),eq(journalEntries.sourceId,fee.id)));
  if(prior)throw new DomainValidationError('Payable journal already exists; reconcile legacy state.','PAYABLE_EXISTS',409);
  const gross=D(fee.grossFee),net=D(fee.netPayable),tax=D(fee.withholdingTax);
  if(!gross.gt(0)||net.lt(0)||tax.lt(0)||!gross.eq(net.plus(tax))||!D(fee.otherDeductions).eq(0))throw new DomainValidationError('Unsupported or inconsistent fee components.','FEE_ACCOUNTING_MAPPING_REQUIRED',409);
  const lines:JournalLineInput[]=[{accountCode:'5101-TRAINER-EXPENSE',debitAmount:roundMoney(gross),creditAmount:'0.00'}];
  if(net.gt(0))lines.push({accountCode:'2101-TRAINER-PAYABLE',debitAmount:'0.00',creditAmount:roundMoney(net)});
  if(tax.gt(0)){const code=process.env.TRAINER_WITHHOLDING_COA?.trim();if(!code||['5101-TRAINER-EXPENSE','2101-TRAINER-PAYABLE','1101-CASH-BANK'].includes(code))throw new DomainValidationError('Approved withholding tax account mapping required.','TAX_COA_REQUIRED',409);const [account]=await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.accountCode,code),eq(chartOfAccounts.accountType,'liability'),eq(chartOfAccounts.isActive,true)));if(!account)throw new DomainValidationError('Withholding account must be an active liability.','TAX_COA_REQUIRED',409);lines.push({accountCode:code,debitAmount:'0.00',creditAmount:roundMoney(tax)});}
  const periodCode=await requirePostingConfig(db,p.tenantId,lines);
  const journal=await postBalancedJournalEntry(db,{tenantId:p.tenantId,periodCode,sourceType:'trainer_payable',sourceId:fee.id,description:'Trainer payable '+fee.calculationNumber,createdBy:fee.submittedBy,approvedBy:fee.approvedBy,lines});
  await db.update(trainerFeeCalculations).set({status:'payable_posted',updatedAt:new Date()}).where(eq(trainerFeeCalculations.id,fee.id));
  await recordAuditEvent(db,{tenantId:p.tenantId,actorUserId:p.actorId,actorRole:p.role,action:'trainer.payable.posted',entityType:'trainer_fee_calculation',entityId:fee.id,payload:{journalId:journal.id}});
  return journal;
  });
}
export async function recordTrainerPaymentWithJournal(db:AppDatabase,p:Parameters<typeof recordTrainerPayment>[1]) {
  assertTrainerPaymentAmount(p.amountPaid);
  return withAtomicDatabaseMutation(db,async db=>{
  const [fee]=await db.select().from(trainerFeeCalculations).where(eq(trainerFeeCalculations.id,p.feeCalculationId));
  if(!fee)throw new DomainValidationError('Fee not found.','FEE_NOT_FOUND',404);
  const [payable]=await db.select().from(journalEntries).where(and(eq(journalEntries.tenantId,fee.tenantId),eq(journalEntries.sourceType,'trainer_payable'),eq(journalEntries.sourceId,fee.id),eq(journalEntries.status,'posted')));
  if(!payable||!['payable_posted','payment_scheduled','paid'].includes(fee.status))throw new DomainValidationError('Posted payable required before recording payment.','PAYABLE_REQUIRED',409);
  const [existing]=await db.select().from(trainerPayments).where(eq(trainerPayments.idempotencyKey,p.idempotencyKey));
  if(existing){const same=await recordTrainerPayment(db,p);const [posted]=await db.select().from(journalEntries).where(and(eq(journalEntries.tenantId,fee.tenantId),eq(journalEntries.sourceType,'trainer_payment'),eq(journalEntries.sourceId,existing.id),eq(journalEntries.status,'posted')));if(!posted)throw new DomainValidationError('Legacy payment has no journal; reconcile before retry.','PAYMENT_RECONCILIATION_REQUIRED',409);return same;}
  const amount=roundMoney(p.amountPaid);
  const lines:JournalLineInput[]=[{accountCode:'2101-TRAINER-PAYABLE',debitAmount:amount,creditAmount:'0.00'},{accountCode:'1101-CASH-BANK',debitAmount:'0.00',creditAmount:amount}];
  const periodCode=await requirePostingConfig(db,fee.tenantId,lines);
  const payment=await recordTrainerPayment(db,p);
  if(!payment)throw new Error('Payment not persisted');
  await postBalancedJournalEntry(db,{tenantId:fee.tenantId,periodCode,sourceType:'trainer_payment',sourceId:payment.id,description:'Confirmed trainer payment '+payment.paymentReference,createdBy:p.actorUserId,approvedBy:fee.approvedBy??p.actorUserId,lines});
  return payment;
  });
}
