// Read-only invoice collection monitoring. Not a reconciled accounts receivable ledger.
type Invoice={tenantId:string;invoiceNumber:string;invoiceType:string;currency:string;totalAmount:string;paidAmount:string;invoiceStatus:string;dueDate:Date;issuedAt:Date};
function cents(v:string):bigint|null{
 if(!/^\d{1,16}(?:\.\d{1,2})?$/.test(v))return null;
 const [whole,fraction='']=v.split('.');
 return BigInt(whole!)*100n+BigInt(fraction.padEnd(2,'0'));
}
function amount(v:bigint){return (v/100n).toString()+'.'+(v%100n).toString().padStart(2,'0');}
const day=86400000;
const utcDay=(d:Date)=>Math.floor(d.getTime()/day);
export function buildReceivableReport(invoices:readonly Invoice[],asOf:Date){
 if(!Number.isFinite(asOf.getTime()))throw new Error('Invalid report date');
 const rows:Array<{tenantId:string;invoiceNumber:string;invoiceType:string;currency:string;totalAmount:string;paidAmount:string;outstandingAmount:string;dueDate:string;daysOverdue:number;bucket:string}>=[];
 const totals=new Map<string,{tenantId:string;currency:string;bucket:string;invoiceCount:number;value:bigint}>();
 let exceptions=0;
 for(const i of invoices){
  if(['draft','void','refunded','paid'].includes(i.invoiceStatus))continue;
  if(!['issued','partially_paid'].includes(i.invoiceStatus)){exceptions++;continue;}
  const total=cents(i.totalAmount),paid=cents(i.paidAmount);
  if(total===null||paid===null||total<=paid||!Number.isFinite(i.dueDate.getTime())||!Number.isFinite(i.issuedAt.getTime())||! /^[A-Z]{3}$/.test(i.currency)||(i.invoiceStatus==='issued'&&paid!==0n)||(i.invoiceStatus==='partially_paid'&&paid===0n)){exceptions++;continue;}
  if(i.issuedAt.getTime()>asOf.getTime())continue;
  const daysOverdue=Math.max(0,utcDay(asOf)-utcDay(i.dueDate)),bucket=daysOverdue===0?'Current':daysOverdue<=30?'1-30':daysOverdue<=60?'31-60':daysOverdue<=90?'61-90':'91+';
  const balance=total-paid;
  rows.push({tenantId:i.tenantId,invoiceNumber:i.invoiceNumber,invoiceType:i.invoiceType,currency:i.currency,totalAmount:amount(total),paidAmount:amount(paid),outstandingAmount:amount(balance),dueDate:i.dueDate.toISOString(),daysOverdue,bucket});
  const key=JSON.stringify([i.tenantId,i.currency,bucket]);
  const group=totals.get(key)??{tenantId:i.tenantId,currency:i.currency,bucket,invoiceCount:0,value:0n};
  group.invoiceCount++;group.value+=balance;totals.set(key,group);
 }
 return {asOf:asOf.toISOString(),exceptions,rows:rows.sort((a,b)=>b.daysOverdue-a.daysOverdue||a.invoiceNumber.localeCompare(b.invoiceNumber)),aging:[...totals.values()].map(({value,...g})=>({...g,outstandingAmount:amount(value)})).sort((a,b)=>a.tenantId.localeCompare(b.tenantId)||a.currency.localeCompare(b.currency)||['Current','1-30','31-60','61-90','91+'].indexOf(a.bucket)-['Current','1-30','31-60','61-90','91+'].indexOf(b.bucket))};
}
