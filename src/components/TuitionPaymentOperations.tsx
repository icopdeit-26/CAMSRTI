'use client';
import {useRef,useState} from 'react';
type Row=Record<string,unknown>;
export function TuitionPaymentOperations({invoices,tenantId,refresh}:{invoices:Row[];tenantId:string;refresh:()=>Promise<void>}){
 const pending=useRef(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[selected,setSelected]=useState('');
 const eligible=invoices.filter(r=>r.tenantId===tenantId&&r.invoiceType==='student_tuition'&&['issued','partially_paid'].includes(String(r.invoiceStatus)));
 const invoice=eligible.find(r=>r.id===selected);
 return <section id="tuition-payment-verification" className="rounded-xl border bg-white p-6 space-y-3 scroll-mt-4"><h3 className="font-bold">M25 · Record Verified Tuition Payment</h3>
 <p className="text-sm text-slate-600">Record an independently verified bank receipt only. This does not initiate a transfer or verify a payment gateway. Reuse the same bank reference for retries.</p>
 <form className="grid gap-3 md:grid-cols-2" onSubmit={async e=>{e.preventDefault();if(pending.current||!invoice)return;const d=new FormData(e.currentTarget),reference=String(d.get('reference')??'').trim();if(!reference||reference.length>70)return;pending.current=true;setBusy(true);setMessage('');try{const response=await fetch('/api/v1/finance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'record_payment',invoiceId:invoice.id,amount:Number(d.get('amount')),paymentChannel:'bank_transfer',externalReference:reference,idempotencyKey:'manual:'+tenantId+':'+reference})});const j=await response.json();if(!response.ok||!j.ok)throw new Error(j.error?.message??'Payment rejected');setMessage(j.data?.deduplicated?'Previously recorded payment confirmed.':'Verified receipt recorded.');await refresh();}catch(e){setMessage(e instanceof Error?e.message:'Payment unavailable. Check the register before retrying with the same reference.');}finally{pending.current=false;setBusy(false);}}}>
 <label>Tuition invoice<select required value={selected} onChange={e=>setSelected(e.target.value)} className="block w-full border rounded p-2"><option value="">Select invoice</option>{eligible.map(r=><option key={String(r.id)} value={String(r.id)}>{String(r.invoiceNumber)} · IDR {String(r.totalAmount)} · paid {String(r.paidAmount)}</option>)}</select></label>
 <label>Verified amount (IDR)<input required name="amount" type="number" min=".01" step=".01" className="block w-full border rounded p-2"/></label>
 <label>Unique bank receipt reference<input required name="reference" minLength={4} maxLength={70} className="block w-full border rounded p-2"/></label>
 <label className="flex items-center gap-2"><input type="checkbox" required/> I have checked the actual bank receipt.</label>
 <button type="submit" disabled={busy||!invoice} className="rounded bg-slate-900 text-white p-2 disabled:opacity-50">Record verified receipt</button>
 </form>{message&&<p role="status">{message}</p>}</section>;
}
