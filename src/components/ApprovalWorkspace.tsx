'use client';
import {useState,useRef} from 'react';
import type {SessionPayload} from '@/lib/security/auth';
type RecordRow=Record<string,unknown>;
type Props={kind:'timesheet'|'refund';session:SessionPayload;data:Record<string,unknown>;reload:()=>Promise<void>};
export function ApprovalWorkspace({kind,session,data,reload}:Props){
 const isTime=kind==='timesheet';
 const canSubmit=session.permissions.includes(isTime?'trainer_timesheet:submit':'finance:post');
 const canApprove=session.permissions.includes(isTime?'trainer_timesheet:approve':'refund:approve');
 const rows=(data[isTime?'timesheets':'refunds'] as RecordRow[]|undefined)??[];
 const targets=(data[isTime?'assignments':'invoices'] as RecordRow[]|undefined)??[];
 const [target,setTarget]=useState(''),[activity,setActivity]=useState('teaching_delivery'),[workDate,setWorkDate]=useState(''),[hours,setHours]=useState(''),[eligible,setEligible]=useState(''),[reason,setReason]=useState('');
 const [onlyPending,setOnlyPending]=useState(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 const pending=useRef(false);
 async function execute(body:Record<string,unknown>){
  if(pending.current)return;
  pending.current=true;setBusy(true);setMessage('');setFailed(false);
  try{
   const response=await fetch(isTime?'/api/v1/trainers/actions':'/api/v1/finance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const result=await response.json();
   if(!response.ok||!result.ok)throw new Error(result.error?.message??'Operation rejected');
   setMessage('Record saved.');await reload();
  }catch(error){setFailed(true);setMessage(error instanceof Error?error.message:'Operation failed');}finally{pending.current=false;setBusy(false);}
 }
 const makerKey=isTime?'submittedBy':'requestedBy';
 const actionable=rows.filter(r=>canApprove&&r.status===(isTime?'submitted':'requested')&&Boolean(r[makerKey])&&r[makerKey]!==session.sub);
 if(!canSubmit&&!canApprove)return null;
 const field='w-full rounded border border-slate-300 px-3 py-2 text-sm';
 const action='rounded bg-[#2B124C] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50';
 return <section id={isTime?"timesheets":"refunds"} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
 <h3 className="font-bold text-[#2B124C]">{isTime?'Trainer Timesheet':'Student Refund'} — Maker / Checker</h3>
 {canSubmit&&<form className="space-y-3" onSubmit={event=>{event.preventDefault();if(isTime&&Number(eligible)>Number(hours)){setFailed(true);setMessage('Eligible hours cannot exceed actual hours');return;}void execute(isTime?{action:'submit_timesheet',assignmentId:target,activityType:activity,workDate:new Date(workDate).toISOString(),rawActualHours:Number(hours),eligibleHours:Number(eligible),evidenceNotes:reason}:{action:'request_refund',invoiceId:target,refundAmount:Number(hours),reason});}}>
 <label className="block text-sm">{isTime?'Assignment':'Invoice'}<select required className={field} value={target} onChange={e=>setTarget(e.target.value)}><option value="">Select record</option>{targets.filter(r=>isTime?['approved','confirmed','in_progress','completed'].includes(String(r.status)):!['void','refunded'].includes(String(r.invoiceStatus))&&Number(r.paidAmount)>0).map(r=><option key={String(r.id)} value={String(r.id)}>{String(r.assignmentCode??r.invoiceNumber??r.id)}</option>)}</select></label>
 {isTime&&<><label className="block text-sm">Activity<select className={field} value={activity} onChange={e=>setActivity(e.target.value)}>{['teaching_delivery','lab_supervision','mentoring','assessment','curriculum_dev','preparation','travel'].map(a=><option key={a}>{a}</option>)}</select></label><label className="block text-sm">Work date and time<input required type="datetime-local" className={field} value={workDate} onChange={e=>setWorkDate(e.target.value)}/></label></>}
 <label className="block text-sm">{isTime?'Actual hours':'Refund amount (IDR)'}<input required type="number" min="0.01" max={isTime?24:undefined} step="0.01" className={field} value={hours} onChange={e=>setHours(e.target.value)}/></label>
 {isTime&&<label className="block text-sm">Eligible hours<input required type="number" min="0.01" max={24} step="0.01" className={field} value={eligible} onChange={e=>setEligible(e.target.value)}/></label>}
 <label className="block text-sm">{isTime?'Evidence notes':'Refund reason'}<textarea required={!isTime} minLength={isTime?undefined:4} maxLength={isTime?4000:2000} className={field} value={reason} onChange={e=>setReason(e.target.value)}/></label>
 <button disabled={busy||!target} className={action} type="submit">Submit request</button>
 </form>}
 {message&&<p role={failed?'alert':'status'} className={failed?'text-red-700 text-sm':'text-emerald-700 text-sm'}>{message}</p>}
 {canApprove&&<div className="rounded border p-3 text-sm"><strong>Approval worklist: {actionable.length} awaiting your decision</strong><label className="block mt-2"><input type="checkbox" checked={onlyPending} onChange={e=>setOnlyPending(e.target.checked)}/> Show actionable records only</label></div>}
 <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr><th>Record</th><th>Amount / hours</th><th>Status</th><th>Decision</th></tr></thead><tbody>{(onlyPending?actionable:rows).map(r=><tr className="border-t" key={String(r.id)}><td className="py-2">{String(r.refundNumber??r.activityType??r.id)}</td><td>{String(r.refundAmount??r.eligibleHours??'')}</td><td>{String(r.status)}</td><td>{canApprove&&r.status===(isTime?'submitted':'requested')&&r[isTime?'submittedBy':'requestedBy']!==session.sub&&Boolean(r[isTime?'submittedBy':'requestedBy'])&&<div className="flex gap-2"><button type="button" disabled={busy} className={action} onClick={()=>{if(!window.confirm(isTime?'Approve this timesheet?':'Approve and record this internal refund?'))return;void execute(isTime?{action:'approve_timesheet',timesheetId:r.id}:{action:'process_refund',refundId:r.id});}}>{isTime?'Approve':'Approve & record refund'}</button><button type="button" disabled={busy} className="rounded border px-3 py-2 text-xs" onClick={()=>{if(!window.confirm('Reject this request?'))return;void execute(isTime?{action:'reject_timesheet',timesheetId:r.id}:{action:'reject_refund',refundId:r.id});}}>Reject</button></div>}</td></tr>)}</tbody></table>{!rows.length&&<p className="py-3 text-sm text-slate-500">No records available.</p>}</div>
 {!isTime&&<p className="text-xs text-slate-500">Refund processing records an internal accounting transaction; it does not transfer funds via an external payment provider.</p>}
 </section>;
}
