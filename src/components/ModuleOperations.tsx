'use client';
import { useEffect, useState } from 'react';

type Campaign = { id: string; code: string; name: string; channel: string; budgetAmount: string; spentAmount: string; status: string; isMaker?:boolean; approvalStatus?:string; metrics?: {leadCount:number;convertedCount:number;conversionRatePct:string|null;costPerLead:string|null;costPerConversion:string|null} };
type Lesson = { contentType: string; id: string; moduleCode: string; title: string; contentBody: string | null; locked: boolean; progressPct: number };
type Result = { id: string; score: string; passed: boolean; feedback: string | null };

export function CampaignOperations({ canCreate,canReview }: { canCreate: boolean;canReview:boolean }) {
  const [rows, setRows] = useState<Campaign[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/campaigns', { signal: controller.signal, cache: 'no-store' }).then(async r => {
      const body = await r.json();
      if (!r.ok) throw new Error(body.error?.message ?? 'Unable to load campaigns');
      setRows(body.data);
    }).catch(e => { if (!controller.signal.aborted) setError(String(e.message)); });
    return () => controller.abort();
  }, [revision]);
  async function mutate(method: string, body: unknown) {
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/v1/campaigns', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await r.json();
      if (!r.ok) throw new Error(json.error?.message ?? 'Action failed');
      setRevision(v => v + 1);
    } catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); }
    finally { setBusy(false); }
  }
  return <section id="campaign-management" className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
    <h3 className="font-bold text-[#2B124C]">M06 · Marketing Campaigns</h3>
    {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
    {canCreate && <form className="grid gap-3 md:grid-cols-2" onSubmit={e => {
      e.preventDefault(); const form = new FormData(e.currentTarget);
      void mutate('POST', { code: form.get('code'), name: form.get('name'), channel: form.get('channel'), budgetAmount: Number(form.get('budget')) });
    }}>
      <label className="text-sm">Campaign code<input name="code" required minLength={3} maxLength={64} className="block w-full border rounded p-2" /></label>
      <label className="text-sm">Campaign name<input name="name" required minLength={3} maxLength={200} className="block w-full border rounded p-2" /></label>
      <label className="text-sm">Channel<select name="channel" className="block w-full border rounded p-2">{['digital','campus_roadshow','corporate_event','referral','organic'].map(v => <option key={v}>{v}</option>)}</select></label>
      <label className="text-sm">Proposed budget (IDR)<input type="number" name="budget" min="0" max="1000000000000" step="0.01" required className="block w-full border rounded p-2" /></label>
      <button disabled={busy} className="rounded bg-[#7047EB] text-white p-2">Create campaign draft</button>
    </form>}
    <p className="text-xs text-slate-600">Attribution is based on linked CRM leads and recorded spend. Revenue ROI is not calculated without verified finance linkage.</p>
    <button type="button" onClick={() => { setError(''); setRevision(v => v + 1); }} className="text-sm underline">Refresh campaigns</button>
    {rows.length === 0 && <p className="text-sm text-slate-500">No campaigns in current tenant.</p>}
    <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr>{['Code','Name','Channel','Budget','Spent','Status','Leads','Converted','Conversion %','Cost/lead','Cost/conversion','Action'].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={r.id} className="border-t">{[r.code,r.name,r.channel,r.budgetAmount,r.spentAmount,r.status,r.metrics?.leadCount??'—',r.metrics?.convertedCount??'—',r.metrics?.conversionRatePct??'—',r.metrics?.costPerLead??'—',r.metrics?.costPerConversion??'—'].map((v,i) => <td key={i} className="p-2">{v}</td>)}
        <td className="p-2">{canCreate&&r.isMaker&&r.status==='draft'&&<div className="flex flex-col gap-2"><button disabled={busy} type="button" className="underline" onClick={()=>void mutate('PATCH',{id:r.id,action:'submit'})}>Submit budget</button><button disabled={busy} type="button" className="underline" onClick={()=>void mutate('PATCH',{id:r.id,action:'archive'})}>Archive draft</button></div>}{canReview&&!r.isMaker&&r.approvalStatus==='pending'&&<div className="flex flex-col gap-2"><button disabled={busy} type="button" className="underline" onClick={()=>void mutate('PATCH',{id:r.id,action:'approve'})}>Approve budget & activate</button><button disabled={busy} type="button" className="underline" onClick={()=>{const reason=window.prompt('Rejection reason (at least 5 characters)');if(reason)void mutate('PATCH',{id:r.id,action:'reject',reason});}}>Reject</button></div>}</td></tr>)}</tbody></table></div>
  </section>;
}

export function LearnerOperations() {
  const [revision,setRevision]=useState(0);
  const [busy,setBusy]=useState(false);
  async function progress(moduleId:string,progressPct:number) {
    setBusy(true);setError('');
    try {const res=await fetch('/api/v1/learning',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({moduleId,progressPct})});const data=await res.json();if(!res.ok) throw new Error(data.error?.message??'Progress rejected');setRevision(v=>v+1);}
    catch(e){setError(e instanceof Error?e.message:'Progress failed');}finally{setBusy(false);}
  }
  const [modules,setModules] = useState<Lesson[]>([]);
  const [results,setResults] = useState<Result[]>([]);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/learning', { signal: controller.signal, cache: 'no-store' }).then(async r => {
      const body = await r.json();
      if (!r.ok) throw new Error(body.error?.message ?? 'Unable to load lessons');
      setModules(body.data.modules); setResults(body.data.results);
    }).catch(e => { if (!controller.signal.aborted) setError(String(e.message)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);
  return <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
    <h3 id="learning-modules" className="font-bold text-[#2B124C]">M19 · My Learning</h3>
    {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
    {loading ? <p>Loading lessons…</p> : !modules.length && <p className="text-sm">No accessible lessons for your paid enrollments.</p>}
    {modules.map(m => <details key={m.id} className="border rounded p-3"><summary className="cursor-pointer font-medium">{m.moduleCode} · {m.title} · {m.locked ? 'Locked' : m.progressPct+'%'}</summary>
      <p className="whitespace-pre-wrap mt-2 text-sm">{m.locked ? 'Complete the prerequisite first.' : m.contentBody ?? 'No lesson text available.'}</p>{!m.locked && ['lesson','reading','video'].includes(m.contentType) && m.progressPct<100 && <div className="flex gap-3 mt-2"><button disabled={busy} type="button" className="underline" onClick={()=>void progress(m.id,Math.max(50,m.progressPct))}>Mark in progress</button><button disabled={busy} type="button" className="underline" onClick={()=>void progress(m.id,100)}>Mark complete</button></div>}</details>)}
    <h3 id="assessment-results" className="font-bold text-[#2B124C]">M22 · My Assessment Results</h3>
    {!results.length && <p className="text-sm">No results recorded.</p>}
    {results.map(r => <div key={r.id} className="border rounded p-3 text-sm">Score: {r.score} · {r.passed ? 'Passed' : 'Not passed'}{r.feedback && <p>{r.feedback}</p>}</div>)}
  </section>;
}
