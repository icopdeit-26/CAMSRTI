'use client';
import { useState, useEffect } from 'react';

export function ContentDraftStudio({ programs }: { programs: Array<{ id: string; name: string }> }) {
  const [programId, setProgramId] = useState('');
  const [title, setTitle] = useState('');
  const [contentType, setContentType] = useState('lesson');
  const [contentBody, setContentBody] = useState('');
  const [drafts, setDrafts] = useState<Array<{id:string; title:string; contentType:string;programId:string;publishedAt?:string|null}>>([]);
  const [cohorts,setCohorts] = useState<Array<{id:string;name:string;programId:string}>>([]);
  const [selected,setSelected] = useState<Record<string,string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    fetch('/api/v1/learning/drafts').then(async r => {
      const j = await r.json();
      if (active && r.ok) { setDrafts(j.data.drafts); setCohorts(j.data.availableCohorts); }
      else if (active) setMessage('Draft access unavailable.');
    }).catch(() => { if (active) setMessage('Unable to load drafts.'); });
    return () => { active = false; };
  }, []);
  return <section className="bg-white rounded-xl border p-5 space-y-3">
    <h3 className="font-bold">Learning Content Draft Studio</h3>
    <p className="text-sm">Drafts require an independent publisher and are released to one matching open cohort.</p>
    <form className="grid gap-2" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setMessage('');
      try {
        const res = await fetch('/api/v1/learning/drafts', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({programId,title,contentType,contentBody}) });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error?.message ?? 'Save failed.');
        setDrafts(old => [json.data, ...old]); setTitle(''); setContentBody(''); setMessage('Draft saved.');
      } catch (err) { setMessage(err instanceof Error ? err.message : 'Save failed.'); } finally { setBusy(false); }
    }}>
      <label>Program<select required value={programId} onChange={e=>setProgramId(e.target.value)} className="block border rounded p-2 w-full"><option value="">Select program</option>{programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Title<input required maxLength={220} value={title} onChange={e=>setTitle(e.target.value)} className="block border rounded p-2 w-full"/></label>
      <label>Type<select value={contentType} onChange={e=>setContentType(e.target.value)} className="block border rounded p-2 w-full"><option value="lesson">Lesson</option><option value="reading">Reading</option><option value="video">Video notes</option></select></label>
      <label>Content<textarea required maxLength={50000} value={contentBody} onChange={e=>setContentBody(e.target.value)} className="block border rounded p-2 w-full" rows={6}/></label>
      <button disabled={busy} className="bg-[#2B124C] text-white rounded p-2">{busy?'Saving...':'Save draft'}</button>
    </form>
    <p role="status">{message}</p>
    <ul>{drafts.map(d=><li key={d.id} className="border-b py-2 space-y-2"><p>{d.title} · {d.contentType}</p>{d.publishedAt ? <p>Published</p> : <><select aria-label="Release cohort" value={selected[d.id]??''} onChange={e=>setSelected(old=>({...old,[d.id]:e.target.value}))}><option value="">Select cohort</option>{cohorts.filter(c=>c.programId===d.programId).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><button type="button" disabled={busy||!selected[d.id]} onClick={async()=>{setBusy(true);try{const r=await fetch('/api/v1/learning/drafts',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({draftId:d.id,cohortId:selected[d.id],estimatedMinutes:60})});const j=await r.json();if(!r.ok)throw new Error(j.error?.message??'Release failed');setDrafts(old=>old.map(x=>x.id===d.id?{...x,publishedAt:new Date().toISOString()}:x));setMessage('Released to cohort.');}catch(e){setMessage(e instanceof Error?e.message:'Release failed');}finally{setBusy(false);}}}>Approve &amp; publish</button></>}</li>)}</ul>
  </section>;
}
