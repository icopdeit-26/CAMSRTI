import {describe,it,expect} from 'vitest';
import {reviewableRevenueAmount,assertDeferredJournal,assertSettledPaymentEvidence} from '@/engines/revenue-review-policy';
const inv={invoiceType:'student_tuition',invoiceStatus:'paid',revenueRecognitionStatus:'deferred',currency:'IDR',totalAmount:'100.00',paidAmount:'100.00',taxAmount:'0.00'};
describe('nonposting revenue review eligibility',()=>{
 it('accepts matching fully settled untaxed deferred tuition only',()=>{expect(reviewableRevenueAmount(inv,'100.00')).toBe('100.00');for(const patch of [{paidAmount:'99.99'},{taxAmount:'1.00'},{revenueRecognitionStatus:'recognized'},{invoiceStatus:'refunded'},{currency:'USD'},{totalAmount:'0.00'},{invoiceType:'corporate_tuition'}])expect(()=>reviewableRevenueAmount({...inv,...patch},'100.00')).toThrow();expect(()=>reviewableRevenueAmount(inv,'99.00')).toThrow();});
 it('requires the exact original deferred liability journal',()=>{const lines=[{accountCode:'1201-AR-TUITION',debitAmount:'100.00',creditAmount:'0.00'},{accountCode:'2301-DEFERRED-REVENUE',debitAmount:'0.00',creditAmount:'100.00'}];expect(()=>assertDeferredJournal(lines,'100.00')).not.toThrow();expect(()=>assertDeferredJournal(lines,'99.00')).toThrow();expect(()=>assertDeferredJournal([lines[0]!],'100.00')).toThrow();expect(()=>assertDeferredJournal([lines[0]!,{...lines[1]!,accountCode:'4101-TUITION-REVENUE'}],'100.00')).toThrow();});
});

describe('revenue review collection evidence',()=>{
 const date=new Date('2026-12-06T00:00:00Z');
 const invoice={...inv,id:'invoice',tenantId:'tenant',invoiceNumber:'INV-FIXTURE',issuedAt:date};
 const p={id:'p1',tenantId:'tenant',invoiceId:invoice.id,paymentNumber:'PAY-FIXTURE',amount:'100.00',paymentChannel:'bank_transfer',externalReference:'fixture-ref',status:'verified',verifiedBy:'checker',paidAt:date};
 const j={id:'j1',tenantId:'tenant',journalNumber:'J-FIXTURE',sourceType:'tuition_payment',sourceId:p.id,reversesJournalId:null,status:'posted',totalDebit:'100.00',totalCredit:'100.00'};
 const lines=[{journalEntryId:j.id,accountCode:'1101-CASH-BANK',debitAmount:'100.00',creditAmount:'0.00'},{journalEntryId:j.id,accountCode:'1201-AR-TUITION',debitAmount:'0.00',creditAmount:'100.00'}];
 it('accepts exact verified internal collection without claiming bank reconciliation',()=>{
  expect(()=>assertSettledPaymentEvidence(invoice,'100.00',[p],[j],lines)).not.toThrow();
  expect(()=>assertSettledPaymentEvidence(invoice,'100.00',[{...p,externalReference:null}],[j],lines)).not.toThrow();
 });
 it('rejects absent, pending, duplicate, mismatched, or reversed payment evidence',()=>{
  for(const rows of [[],[{...p,status:'pending'}],[{...p,verifiedBy:null}],[p,{...p,id:'p2',invoiceId:'other'}]])expect(()=>assertSettledPaymentEvidence(invoice,'100.00',rows,[j],lines)).toThrow();
  expect(()=>assertSettledPaymentEvidence(invoice,'99.99',[p],[j],lines)).toThrow();
  expect(()=>assertSettledPaymentEvidence(invoice,'100.00',[p],[],lines)).toThrow();
  expect(()=>assertSettledPaymentEvidence(invoice,'100.00',[p],[j,{...j,id:'j2',sourceType:'reversal',reversesJournalId:j.id}],lines)).toThrow();
 });
});
