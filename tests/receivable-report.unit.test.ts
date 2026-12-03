import {describe,it,expect} from 'vitest';
import {buildReceivableReport} from '@/engines/receivable-report';
const now=new Date('2026-12-03T10:00:00Z');
const i={tenantId:'t1',invoiceNumber:'I1',invoiceType:'student_tuition',currency:'IDR',totalAmount:'100.10',paidAmount:'20.05',invoiceStatus:'partially_paid',dueDate:new Date('2026-11-03T23:59:00Z'),issuedAt:new Date('2026-10-01')};
describe('invoice receivable collection report',()=>{
 it('uses exact cents and separates tenant and currency',()=>{const r=buildReceivableReport([i,{...i,invoiceNumber:'I2'},{...i,tenantId:'t2'},{...i,currency:'USD'}],now);expect(r.rows[0]?.outstandingAmount).toBe('80.05');expect(r.aging).toHaveLength(3);expect(r.aging.find(g=>g.tenantId==='t1'&&g.currency==='IDR')?.outstandingAmount).toBe('160.10');});
 it('uses UTC date aging boundaries without mixing current and overdue',()=>{const r=buildReceivableReport([0,1,30,31,60,61,90,91].map((d,n)=>({...i,invoiceNumber:String(n),dueDate:new Date(now.getTime()-d*86400000)})),now);expect(r.aging.map(g=>[g.bucket,g.invoiceCount])).toEqual([['Current',1],['1-30',2],['31-60',2],['61-90',2],['91+',1]]);});
 it('excludes noncollectible and inconsistent records and reports exceptions',()=>{const r=buildReceivableReport([{...i,invoiceStatus:'void'},{...i,invoiceStatus:'paid'},{...i,invoiceStatus:'refunded'},{...i,invoiceStatus:'draft'},{...i,paidAmount:'101.00'},{...i,paidAmount:'NaN'},{...i,invoiceStatus:'issued'},{...i,currency:'unknown'},{...i,issuedAt:new Date('2027-01-01')}],now);expect(r.rows).toEqual([]);expect(r.exceptions).toBe(4);});
});
