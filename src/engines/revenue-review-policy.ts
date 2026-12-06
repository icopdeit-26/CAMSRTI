import {D} from '@/lib/money';
import {buildBillingEvidence} from './billing-evidence';
import {DomainValidationError} from '@/lib/http/api';
export function reviewableRevenueAmount(invoice:{invoiceType:string;invoiceStatus:string;revenueRecognitionStatus:string;currency:string;totalAmount:string;paidAmount:string;taxAmount:string},netTuition:string){
 const total=D(invoice.totalAmount);
 if(invoice.invoiceType!=='student_tuition'||invoice.invoiceStatus!=='paid'||invoice.revenueRecognitionStatus!=='deferred'||invoice.currency!=='IDR'||!total.isFinite()||!total.gt(0)||!total.eq(D(invoice.paidAmount))||!total.eq(D(netTuition))||!D(invoice.taxAmount).eq(0))throw new DomainValidationError('Only fully settled untaxed deferred tuition with matching enrollment is supported for review.','REVENUE_POLICY_REQUIRED',409);
 return total.toFixed(2);
}
export function assertDeferredJournal(lines:ReadonlyArray<{accountCode:string;debitAmount:string;creditAmount:string}>,amount:string){
 if(lines.length!==2||!lines.some(l=>l.accountCode==='1201-AR-TUITION'&&D(l.debitAmount).eq(D(amount))&&D(l.creditAmount).eq(0))||!lines.some(l=>l.accountCode==='2301-DEFERRED-REVENUE'&&D(l.creditAmount).eq(D(amount))&&D(l.debitAmount).eq(0)))throw new DomainValidationError('Matching original deferred revenue journal required.','DEFERRED_JOURNAL_REQUIRED',409);
}

/** Internal payment ledger proof, not external bank reconciliation. */
export function assertSettledPaymentEvidence(invoice:Parameters<typeof buildBillingEvidence>[0][number],amount:string,tenantPayments:Parameters<typeof buildBillingEvidence>[1],journals:Parameters<typeof buildBillingEvidence>[3],lines:Parameters<typeof buildBillingEvidence>[4]){
 const related=tenantPayments.filter(p=>p.tenantId===invoice.tenantId&&p.invoiceId===invoice.id);
 const result=buildBillingEvidence([invoice],tenantPayments,[],journals,lines);
 const matches=result.payments.filter((_,i)=>tenantPayments[i]?.tenantId===invoice.tenantId&&tenantPayments[i]?.invoiceId===invoice.id);
 if(!related.length||new Set(related.map(p=>p.id)).size!==related.length||matches.length!==related.length||
    matches.some(p=>p.evidenceStatus!=='internal_match'&&p.evidenceStatus!=='internal_match_no_external_reference')||
    !related.reduce((sum,p)=>sum.plus(D(p.amount)),D(0)).eq(D(amount))){
  throw new DomainValidationError('Complete verified collection and matching unreversed payment journals required.','REVENUE_PAYMENT_EVIDENCE_REQUIRED',409);
 }
}
