import {describe,it,expect} from 'vitest';
import {reviewableRevenueAmount,assertDeferredJournal} from '@/engines/revenue-review-policy';
const inv={invoiceType:'student_tuition',invoiceStatus:'paid',revenueRecognitionStatus:'deferred',currency:'IDR',totalAmount:'100.00',paidAmount:'100.00',taxAmount:'0.00'};
describe('nonposting revenue review eligibility',()=>{
 it('accepts matching fully settled untaxed deferred tuition only',()=>{expect(reviewableRevenueAmount(inv,'100.00')).toBe('100.00');for(const patch of [{paidAmount:'99.99'},{taxAmount:'1.00'},{revenueRecognitionStatus:'recognized'},{invoiceStatus:'refunded'},{currency:'USD'},{totalAmount:'0.00'},{invoiceType:'corporate_tuition'}])expect(()=>reviewableRevenueAmount({...inv,...patch},'100.00')).toThrow();expect(()=>reviewableRevenueAmount(inv,'99.00')).toThrow();});
 it('requires the exact original deferred liability journal',()=>{const lines=[{accountCode:'1201-AR-TUITION',debitAmount:'100.00',creditAmount:'0.00'},{accountCode:'2301-DEFERRED-REVENUE',debitAmount:'0.00',creditAmount:'100.00'}];expect(()=>assertDeferredJournal(lines,'100.00')).not.toThrow();expect(()=>assertDeferredJournal(lines,'99.00')).toThrow();expect(()=>assertDeferredJournal([lines[0]!],'100.00')).toThrow();expect(()=>assertDeferredJournal([lines[0]!,{...lines[1]!,accountCode:'4101-TUITION-REVENUE'}],'100.00')).toThrow();});
});
