import {describe,it,expect} from 'vitest';
import {assertFullDeferredRefund} from '@/engines/refund-request-service';
const paid={invoiceStatus:'paid',revenueRecognitionStatus:'deferred',paidAmount:'1000.00',totalAmount:'1000.00'};
describe('Full deferred tuition refund policy',()=>{
 it('permits full settled deferred refund',()=>expect(()=>assertFullDeferredRefund(paid,1000)).not.toThrow());
 it.each([0,-1,500,1001])('rejects invalid or partial amount %s',a=>expect(()=>assertFullDeferredRefund(paid,a)).toThrow());
 it.each(['recognized','partially_recognized','reversed'])('rejects %s revenue',status=>expect(()=>assertFullDeferredRefund({...paid,revenueRecognitionStatus:status},1000)).toThrow());
 it.each(['partially_paid','refunded','void'])('rejects %s invoice',status=>expect(()=>assertFullDeferredRefund({...paid,invoiceStatus:status},1000)).toThrow());
 it('rejects outstanding balance',()=>expect(()=>assertFullDeferredRefund({...paid,paidAmount:'999.00'},1000)).toThrow());
});
