import {D} from '@/lib/money';
import {DomainValidationError} from '@/lib/http/api';
export function reviewableRevenueAmount(invoice:{invoiceType:string;invoiceStatus:string;revenueRecognitionStatus:string;currency:string;totalAmount:string;paidAmount:string;taxAmount:string},netTuition:string){
 const total=D(invoice.totalAmount);
 if(invoice.invoiceType!=='student_tuition'||invoice.invoiceStatus!=='paid'||invoice.revenueRecognitionStatus!=='deferred'||invoice.currency!=='IDR'||!total.isFinite()||!total.gt(0)||!total.eq(D(invoice.paidAmount))||!total.eq(D(netTuition))||!D(invoice.taxAmount).eq(0))throw new DomainValidationError('Only fully settled untaxed deferred tuition with matching enrollment is supported for review.','REVENUE_POLICY_REQUIRED',409);
 return total.toFixed(2);
}
export function assertDeferredJournal(lines:ReadonlyArray<{accountCode:string;debitAmount:string;creditAmount:string}>,amount:string){
 if(lines.length!==2||!lines.some(l=>l.accountCode==='1201-AR-TUITION'&&D(l.debitAmount).eq(D(amount))&&D(l.creditAmount).eq(0))||!lines.some(l=>l.accountCode==='2301-DEFERRED-REVENUE'&&D(l.creditAmount).eq(D(amount))&&D(l.debitAmount).eq(0)))throw new DomainValidationError('Matching original deferred revenue journal required.','DEFERRED_JOURNAL_REQUIRED',409);
}
