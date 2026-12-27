import {describe,it,expect} from 'vitest';
import {assertPaymentReplay} from '@/engines/payment-replay-policy';
const existing={invoiceId:'invoice-a',amount:'100.00',paymentChannel:'bank_transfer',externalReference:'bank-ref'};
const request={invoiceId:'invoice-a',amount:100,externalReference:'bank-ref'};
describe('payment replay identity',()=>{it('accepts the same receipt and amount',()=>expect(()=>assertPaymentReplay(existing,request)).not.toThrow());it('rejects different invoice, amount, channel or reference',()=>{for(const patch of [{invoiceId:'invoice-b'},{amount:101},{paymentChannel:'virtual_account'},{externalReference:'other'},{externalReference:undefined}])expect(()=>assertPaymentReplay(existing,{...request,...patch})).toThrow('Idempotency key already used for a different payment.');});});
