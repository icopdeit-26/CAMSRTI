import {D,roundMoney} from '@/lib/money';
import {DomainValidationError} from '@/lib/http/api';
export function assertTrainerPaymentAmount(amount:number){
 if(!Number.isFinite(amount)||!D(amount).gt(0)||!D(amount).eq(D(roundMoney(amount)))||!D(amount).lt('10000000000000000'))throw new DomainValidationError('Payment must be positive with at most two decimal places and within the ledger range.','INVALID_PAYMENT_AMOUNT');
}
export function assertTrainerPaymentReplay(existing:{feeCalculationId:string;amountPaid:string;paymentMethod:string;status:string},request:{feeCalculationId:string;amountPaid:number;paymentMethod?:string}){
 assertTrainerPaymentAmount(request.amountPaid);
 if(existing.feeCalculationId!==request.feeCalculationId||!D(existing.amountPaid).eq(D(roundMoney(request.amountPaid)))||existing.paymentMethod!==(request.paymentMethod??'bank_transfer')||!['paid','reconciled'].includes(existing.status))throw new DomainValidationError('Idempotency key already used for a different payment or non-final receipt.','IDEMPOTENCY_CONFLICT',409);
}
