'use client';
import { useState } from 'react';
type RecordRow = Record<string, unknown>;
export function AdmissionOperations({ applications, programs, cohorts, permissions, role, tenantId, userId, onChanged }: { applications: RecordRow[]; programs: RecordRow[]; cohorts: RecordRow[]; permissions: string[]; role: string; tenantId: string; userId: string; onChanged: () => Promise<void> }) {
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const own = applications.filter(a => a.tenantId === tenantId);
  const can = (p: string) => role === 'super_admin' || permissions.includes(p);
  async function submit(body: unknown) {
    setBusy(true); setMessage('');
    try {
      const res = await fetch('/api/v1/admissions', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error?.message ?? 'Operation failed');
      setMessage('Operation recorded.'); await onChanged();
    } catch(e) { setMessage(e instanceof Error ? e.message : 'Operation failed'); }
    finally { setBusy(false); }
  }
  const style='block w-full rounded border border-slate-300 p-2';
  return <section className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
    <h3 className="font-bold text-[#2B124C]">M08–M09 · Application, Review & Enrollment</h3>
    {message && <p role="status" className="text-sm">{message}</p>}
    {can('admission:view') && ['super_admin','academy_director','national_academic_manager','admission_officer','academic_administrator','partner_administrator'].includes(role) && <form className="grid gap-3 md:grid-cols-2" onSubmit={ev=>{ev.preventDefault();const d=new FormData(ev.currentTarget);void submit({action:'apply',applicantName:d.get('name'),applicantEmail:d.get('email'),applicantPhone:d.get('phone'),programCode:d.get('program')});}}>
      <label>Name<input name="name" className={style} required minLength={2} maxLength={200}/></label>
      <label>Email<input name="email" className={style} type="email" required maxLength={180}/></label>
      <label>Phone<input name="phone" className={style} required minLength={6} maxLength={50}/></label>
      <label>Program<select name="program" className={style} required><option value="">Select program</option>{programs.filter(p=>p.status==='published').map(p=><option key={String(p.id)} value={String(p.code)}>{String(p.name)}</option>)}</select></label>
      <button disabled={busy} className="rounded bg-[#7047EB] text-white p-2">Submit application</button>
    </form>}
    {can('admission:approve') && <form className="grid gap-3 md:grid-cols-2 border-t pt-4" onSubmit={ev=>{ev.preventDefault();const d=new FormData(ev.currentTarget);const score=d.get('score');void submit({action:'review',admissionId:d.get('application'),decision:d.get('decision'),documentsVerified:d.get('verified')==='on',placementTestScore:score===''?undefined:Number(score),reviewReason:d.get('reason')});}}>
      <label>Submitted application<select name="application" className={style} required><option value="">Select application</option>{own.filter(a=>a.status==='submitted' && (a.metadata as RecordRow | undefined)?.makerUserId!==userId).map(a=><option key={String(a.id)} value={String(a.id)}>{String(a.applicationNumber)}</option>)}</select></label>
      <label>Decision<select name="decision" className={style}><option value="approve">Approve</option><option value="reject">Reject</option></select></label>
      <label>Placement score<input name="score" type="number" min="0" max="100" step="0.01" className={style}/></label>
      <label className="flex items-center gap-2"><input name="verified" type="checkbox"/> Documents verified</label>
      <label>Review reason<input name="reason" required minLength={4} maxLength={1000} className={style}/></label>
      <button disabled={busy} className="rounded bg-[#7047EB] text-white p-2">Record review decision</button>
    </form>}
    {can('enrollment:create') && <form className="grid gap-3 md:grid-cols-2 border-t pt-4" onSubmit={ev=>{ev.preventDefault();const d=new FormData(ev.currentTarget);void submit({action:'convert_to_enrollment',admissionId:d.get('application'),cohortId:d.get('cohort')});}}>
      <label>Approved application<select name="application" required className={style}><option value="">Select application</option>{own.filter(a=>a.status==='approved').map(a=><option key={String(a.id)} value={String(a.id)}>{String(a.applicationNumber)} · {String(a.programCode)}</option>)}</select></label>
      <label>Open cohort<select name="cohort" required className={style}><option value="">Select cohort</option>{cohorts.filter(c=>c.tenantId===tenantId && c.status==='open').map(c=><option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
      <button disabled={busy} className="rounded bg-[#7047EB] text-white p-2">Create enrollment & tuition invoice</button>
    </form>}
  </section>;
}
