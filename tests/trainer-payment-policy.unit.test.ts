import {describe,it,expect} from 'vitest';
import {assertTrainerPaymentAmount,assertTrainerPaymentReplay} from '@/engines/trainer-payment-policy';
describe('trainer payment ledger safeguards',()=>{
 it('rejects invalid amounts before any replay or journal operation',()=>{for(const n of [0,-1,NaN,Infinity,0.001,10000000000000000])expect(()=>assertTrainerPaymentAmount(n)).toThrow('Payment must be positive');for(const n of [0.01,100,2000000.25])expect(()=>assertTrainerPaymentAmount(n)).not.toThrow();});
 it('permits only exact final receipt replay',()=>{const row={feeCalculationId:'fee-a',amountPaid:'100.00',paymentMethod:'bank_transfer',status:'paid'};const req={feeCalculationId:'fee-a',amountPaid:100};expect(()=>assertTrainerPaymentReplay(row,req)).not.toThrow();for(const patch of [{feeCalculationId:'fee-b'},{amountPaid:100.001},{amountPaid:101},{paymentMethod:'cash'}])expect(()=>assertTrainerPaymentReplay(row,{...req,...patch})).toThrow();for(const status of ['scheduled','reversed'])expect(()=>assertTrainerPaymentReplay({...row,status},req)).toThrow('Idempotency key already used');});
});
