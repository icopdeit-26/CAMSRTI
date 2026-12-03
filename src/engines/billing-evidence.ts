// Read-only internal evidence. Never updates payment status or asserts bank reconciliation.
type Invoice={id:string;tenantId:string;invoiceNumber:string;invoiceType:string;currency:string;totalAmount:string;invoiceStatus:string;issuedAt:Date};
type Payment={id:string;tenantId:string;invoiceId:string;paymentNumber:string;amount:string;paymentChannel:string;externalReference:string|null;status:string;verifiedBy:string|null;paidAt:Date};
type Refund={tenantId:string;invoiceId:string;refundNumber:string;refundAmount:string;status:string;createdAt:Date;processedAt:Date|null};
type Journal={id:string;tenantId:string;journalNumber:string;sourceType:string;sourceId:string|null;reversesJournalId:string|null;status:string;totalDebit:string;totalCredit:string};
type Line={journalEntryId:string;accountCode:string;debitAmount:string;creditAmount:string};
function cents(v:string):bigint|null{if(!/^\d{1,16}(?:\.\d{1,2})?$/.test(v))return null;const [whole,frac='']=v.split('.');return BigInt(whole!)*100n+BigInt(frac.padEnd(2,'0'));}
function key(a:string,b:string){return JSON.stringify([a,b]);}
function group<T>(items:readonly T[],k:(x:T)=>string){const out=new Map<string,T[]>();for(const x of items){const id=k(x),rows=out.get(id)??[];rows.push(x);out.set(id,rows);}return out;}
export function buildBillingEvidence(invoices:readonly Invoice[],payments:readonly Payment[],refunds:readonly Refund[],journals:readonly Journal[],lines:readonly Line[]){
 const invoiceMap=group(invoices,x=>key(x.tenantId,x.id));
 const journalMap=group(journals.filter(j=>j.sourceType==='tuition_payment'&&j.sourceId!==null),j=>key(j.tenantId,j.sourceId!));
 const reversalSet=new Set(journals.filter(j=>j.reversesJournalId!==null).map(j=>key(j.tenantId,j.reversesJournalId!)));
 const lineMap=group(lines,l=>l.journalEntryId);
 const refs=group(payments.filter(p=>p.externalReference?.trim()),p=>JSON.stringify([p.tenantId,p.paymentChannel,p.externalReference!.trim()]));
 const history:Array<{tenantId:string;invoiceNumber:string;event:string;reference:string;currency:string;amount:string;recordedAt:string;currentStatus:string}>=[];
 for(const i of invoices)history.push({tenantId:i.tenantId,invoiceNumber:i.invoiceNumber,event:'invoice_recorded',reference:i.invoiceNumber,currency:i.currency,amount:i.totalAmount,recordedAt:i.issuedAt.toISOString(),currentStatus:i.invoiceStatus});
 const rows=payments.map(p=>{
  const invs=invoiceMap.get(key(p.tenantId,p.invoiceId))??[],i=invs.length===1?invs[0]:undefined;
  const js=journalMap.get(key(p.tenantId,p.id))??[],j=js.length===1?js[0]:undefined;
  const a=cents(p.amount),ls=j?lineMap.get(j.id)??[]:[];
  const cash=ls.filter(l=>l.accountCode==='1101-CASH-BANK'),ar=ls.filter(l=>l.accountCode==='1201-AR-TUITION');
  let evidenceStatus='internal_match';
  if(!i)evidenceStatus='invoice_missing_or_ambiguous';
  else if(i.invoiceType!=='student_tuition'||i.currency!=='IDR')evidenceStatus='unsupported_invoice';
  else if(!['verified','reconciled'].includes(p.status)||!p.verifiedBy)evidenceStatus='payment_not_verified';
  else if(a===null||a<=0n)evidenceStatus='invalid_payment_amount';
  else if(p.externalReference?.trim()&&(refs.get(JSON.stringify([p.tenantId,p.paymentChannel,p.externalReference.trim()]))?.length??0)>1)evidenceStatus='duplicate_external_reference';
  else if(!j)evidenceStatus='journal_missing_or_ambiguous';
  else if(j.status!=='posted'||j.reversesJournalId!==null||reversalSet.has(key(j.tenantId,j.id)))evidenceStatus='journal_reversed_or_not_posted';
  else if(cents(j.totalDebit)!==a||cents(j.totalCredit)!==a||ls.length!==2||cash.length!==1||ar.length!==1||cents(cash[0]!.debitAmount)!==a||cents(cash[0]!.creditAmount)!==0n||cents(ar[0]!.creditAmount)!==a||cents(ar[0]!.debitAmount)!==0n)evidenceStatus='journal_amount_or_account_mismatch';
  else if(!p.externalReference?.trim())evidenceStatus='internal_match_no_external_reference';
  history.push({tenantId:p.tenantId,invoiceNumber:i?.invoiceNumber??'Unlinked',event:'payment_recorded',reference:p.paymentNumber,currency:i?.currency??'Unknown',amount:p.amount,recordedAt:p.paidAt.toISOString(),currentStatus:p.status});
  return {tenantId:p.tenantId,paymentNumber:p.paymentNumber,invoiceNumber:i?.invoiceNumber??'Unlinked',currency:i?.currency??'Unknown',amount:p.amount,paymentStatus:p.status,journalNumber:j?.journalNumber??'',evidenceStatus};
 });
 for(const f of refunds){const invs=invoiceMap.get(key(f.tenantId,f.invoiceId))??[],i=invs.length===1?invs[0]:undefined;const base={tenantId:f.tenantId,invoiceNumber:i?.invoiceNumber??'Unlinked',reference:f.refundNumber,currency:i?.currency??'Unknown',amount:f.refundAmount,currentStatus:f.status};history.push({...base,event:'refund_requested',recordedAt:f.createdAt.toISOString()});if(f.status==='processed'&&f.processedAt)history.push({...base,event:'refund_processed',recordedAt:f.processedAt.toISOString()});}
 return {payments:rows,history:history.sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt))};
}
