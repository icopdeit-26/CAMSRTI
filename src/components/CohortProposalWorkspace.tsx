'use client';
import {useState} from 'react';
type Props={programs:Array<{id:string;name:string;status:string}>;cohorts:Array<{id:string;tenantId:string;name:string;status:string;isMaker?:boolean;approvalStatus?:string;requestedBudgetAmount?:string|null}>;tenantId:string;canCreate:boolean;canReview:boolean;refresh:()=>void|Promise<void>};
export function CohortProposalWorkspace({programs,cohorts,tenantId,canCreate,canReview,refresh}:Props){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function send(method:string,body:unknown){
  setBusy(true);setError('');
  try{const r=await fetch('/api/v1/programs',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json();if(!r.ok||!j.ok)throw new Error(j.error?.message??'Action failed');await refresh();}
  catch(e){setError(e instanceof Error?e.message:'Action failed');}finally{setBusy(false);}
 }
 const input='block w-full rounded border border-slate-300 p-2';
 return <section id="cohort-proposal" className="rounded-xl border bg-white p-6 space-y-4 scroll-mt-4"><h3 className="font-bold text-slate-900">Cohort proposal & budget review</h3>
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 {canCreate&&<form className="grid gap-3 md:grid-cols-2" onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);
  void send('POST',{cohortCode:d.get('code'),name:d.get('name'),programId:d.get('program'),startDate:new Date(String(d.get('start'))).toISOString(),endDate:new Date(String(d.get('end'))).toISOString(),minEnrollment:Number(d.get('min')),maxCapacity:Number(d.get('max')),deliveryMethod:d.get('mode'),approvedBudgetAmount:Number(d.get('budget'))});}}>
 <label>Cohort code<input className={input} name="code" required minLength={4} maxLength={50}/></label><label>Name<input className={input} name="name" required minLength={4} maxLength={200}/></label>
 <label>Published program<select className={input} name="program" required><option value="">Select program</option>{programs.filter(p=>p.status==='published').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <label>Delivery method<select className={input} name="mode"><option>hybrid</option><option>online</option><option>offline</option></select></label>
 <label>Start<input className={input} type="datetime-local" name="start" required/></label><label>End<input className={input} type="datetime-local" name="end" required/></label>
 <label>Minimum enrollment<input className={input} type="number" name="min" defaultValue="10" min="1" max="100000" required/></label><label>Capacity<input className={input} type="number" name="max" defaultValue="25" min="1" max="100000" required/></label>
 <label>Requested budget (IDR)<input className={input} type="number" name="budget" min=".01" max="1000000000000" step=".01" required/></label><button disabled={busy} className="rounded bg-slate-900 text-white p-2">Create proposal</button></form>}
 {cohorts.filter(c=>c.tenantId===tenantId&&c.approvalStatus).map(c=><article key={c.id} className="border rounded p-3 flex flex-wrap gap-3 items-center"><span className="grow">{c.name} · {c.status} · {c.approvalStatus} · Requested IDR {c.requestedBudgetAmount??'—'}</span>
 {canCreate&&c.isMaker&&c.approvalStatus==='draft'&&<button disabled={busy} className="underline" onClick={()=>void send('PATCH',{id:c.id,action:'submit'})}>Submit budget</button>}
 {canCreate&&c.isMaker&&c.approvalStatus==='approved'&&<button disabled={busy} className="underline" onClick={()=>void send('PATCH',{id:c.id,action:'open'})}>Open enrollment</button>}
 {canReview&&!c.isMaker&&c.approvalStatus==='pending'&&<><button disabled={busy} className="underline" onClick={()=>void send('PATCH',{id:c.id,action:'approve'})}>Approve budget</button><button disabled={busy} className="underline" onClick={()=>{const reason=window.prompt('Rejection reason');if(reason)void send('PATCH',{id:c.id,action:'reject',reason});}}>Reject</button></>}
 </article>)}
 </section>;
}
