import {D,roundMoney} from '@/lib/money';
import {DomainValidationError} from '@/lib/http/api';
export function assertPaymentReplay(existing:{invoiceId:string;amount:string;paymentChannel:string;externalReference:string|null},request:{invoiceId:string;amount:number;paymentChannel?:string;externalReference?:string}){
 if(existing.invoiceId!==request.invoiceId||!D(existing.amount).eq(D(roundMoney(request.amount)))||existing.paymentChannel!==(request.paymentChannel??'bank_transfer')||existing.externalReference!==(request.externalReference??null))throw new DomainValidationError('Idempotency key already used for a different payment.','IDEMPOTENCY_CONFLICT',409);
}
